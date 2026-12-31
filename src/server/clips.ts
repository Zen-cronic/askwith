import { randomUUID } from "node:crypto";
import { factsMatch } from "../lib/facts.ts";
import { isBlockedSetting } from "../lib/series.ts";
import { Problem } from "./http.ts";
import * as signSpeak from "./sign-speak.ts";
import { signedFolder, store, type Job } from "./store.ts";

export const mostBytes = 4 * 1024 * 1024;
export const mostSeconds = 60;
export const mostSigned = 240;
export const tooBig = "The clip is larger than 4 MB. Record a shorter one, or a smaller picture.";
export const tooLong = `The clip is longer than ${mostSeconds} seconds. Record a shorter one.`;
const hour = 60 * 60 * 1000;

// Looks at the first bytes, not at the name or the type the browser claims.
export function videoType(bytes: Buffer): signSpeak.Clip["type"] | null {
  if (bytes.length > 12 && bytes.toString("latin1", 4, 8) === "ftyp" && bytes.toString("latin1", 8, 12) !== "qt  ") return "video/mp4";
  if (bytes.length > 64 && bytes.readUInt32BE(0) === 0x1a45dfa3 && bytes.subarray(0, 64).includes("webm")) return "video/webm";
  return null;
}

// Deletes an upload at Sign-Speak. If that fails now, it is written down and tried again later.
export async function forgetUpload(fileId: string | undefined): Promise<boolean> {
  if (!fileId) return true;
  if (await signSpeak.deleteFile(fileId)) return true;
  await store().putJob({ id: `readings/cleanup-${randomUUID()}`, kind: "cleanup", type: "video/mp4", createdAt: new Date().toISOString(), state: "failed", key: "", fileId });
  return false;
}

// Removes a reading. The mark stops a check that is still running from putting the words back.
export async function dropJob(job: Job): Promise<boolean> {
  if (job.kind === "reading") await store().claim(`${job.id}/dropped`);
  const gone = await forgetUpload(job.fileId);
  await store().deleteVideo(job.id);
  await store().deleteJob(job.id);
  return gone;
}

const stillWanted = async (job: Job) =>
  job.kind === "signed" ? (await store().getRequest(job.id.split("/")[1])) !== null : !(await store().isClaimed(`${job.id}/dropped`));

// Saves a job, then checks that nobody deleted what it belongs to. If they did, clears the job, its clip and its upload.
async function keep(job: Job): Promise<Job> {
  await store().putJob(job);
  return clearIfUnwanted(job);
}
async function clearIfUnwanted(job: Job): Promise<Job> {
  if (await stillWanted(job)) return job;
  await dropJob(job);
  return { ...job, state: "failed", fileId: undefined, lines: undefined, message: "This was deleted." };
}

// Clears readings nobody finished within an hour, and uploads that could not be deleted before.
export async function tidy() {
  const old = (await store().listReadings()).filter((job) => job.kind === "cleanup" || (job.kind === "reading" && Date.now() - Date.parse(job.createdAt) > hour));
  for (const job of old.slice(0, 3)) await dropJob(job);
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Uploads a clip and starts the reading as soon as it is ready. A slow one is picked up on the next check.
async function uploadAndRead(job: Job, clip: signSpeak.Clip): Promise<Job> {
  const fileId = await signSpeak.upload(clip);
  let next: Job = { ...job, state: "uploaded", fileId, jobId: undefined, key: randomUUID() };
  try {
    for (let i = 0; i < 4 && next.state === "uploaded"; i++) {
      await wait(1000);
      next = await readWhenReady(next);
    }
  } catch {
    // The upload is safe, and the next check tries again with the same key.
  }
  return next;
}

async function readWhenReady(job: Job): Promise<Job> {
  const file = await signSpeak.fileState(job.fileId!);
  if (file.state === "rejected") return fail(job, "Sign-Speak could not open this clip. Try again, or type instead.");
  if (file.state === "processing") return job;
  if (file.seconds && file.seconds > mostSeconds + 1) return fail(job, tooLong);
  return { ...job, state: "reading", jobId: await signSpeak.startReading(job.fileId!, job.key) };
}

async function fail(job: Job, message: string): Promise<Job> {
  await forgetUpload(job.fileId);
  await store().deleteVideo(job.id);
  return { ...job, state: "failed", fileId: undefined, message };
}

export async function startReading(id: string, clip: signSpeak.Clip): Promise<Job> {
  const job = await uploadAndRead({ id, kind: "reading", type: clip.type, createdAt: new Date().toISOString(), state: "uploaded", key: "" }, clip);
  await store().putJob(job);
  if (job.state !== "failed") await store().putVideo(id, clip.bytes);
  return job;
}

const gaveUp = 60_000; // longer than any request may run, so a step this old has stopped

// The job is created before anything is started, so two tabs share it. Its key makes a repeated start the same one at Sign-Speak.
export function newSigned(id: string, text: string): Job {
  return { id, kind: "signed", type: "video/mp4", createdAt: new Date().toISOString(), state: "starting", key: randomUUID(), text };
}

export async function beginSigning(job: Job): Promise<Job> {
  let jobId: string;
  try {
    jobId = await signSpeak.startSigning(job.text!, job.key);
  } catch (error) {
    await keep({ ...job, state: "failed", message: "The signed version could not be made. The written reply is still here." });
    throw error;
  }
  return keep({ ...job, state: "making", jobId });
}

// Finished clips are downloaded, uploaded again and read back by one server only.
async function claimReadBack(job: Job): Promise<string | "busy" | "spent"> {
  for (let n = 1; n <= 3; n++) {
    const path = `${job.id}/read-back-${n}`;
    const { mine, at } = await store().claim(path);
    if (mine) return path;
    if (Date.now() - at < gaveUp) return "busy";
  }
  return "spent";
}

// Moves a job one step on, so no request waits long. The page asks again every few seconds.
export async function advance(job: Job): Promise<Job> {
  if (job.state === "starting") return Date.now() - Date.parse(job.createdAt) > gaveUp ? beginSigning(job) : job;
  if (job.state === "making") {
    const signing = await signSpeak.signingState(job.jobId!);
    if (signing.state === "failed") return keep(await fail(job, "The signed version could not be made. The written reply is still here."));
    if (signing.state === "working") return job;
    const claim = await claimReadBack(job);
    if (claim === "busy") return job;
    if (claim === "spent") return keep(await fail(job, notChecked));
    let next: Job;
    try {
      // The finished clip can't be read back from its own file, so it is downloaded and uploaded again.
      const clip = await signSpeak.download(signing.url);
      next = await uploadAndRead(job, clip);
      if (next.state !== "failed") await store().putVideo(job.id, clip.bytes);
    } catch (error) {
      await store().release(claim);
      await clearIfUnwanted(job);
      throw error;
    }
    return keep(next);
  }
  if (job.state === "uploaded") {
    const next = await readWhenReady(job); // the same key, so two checks start one reading
    return next === job ? job : keep(next);
  }
  if (job.state === "reading") {
    const reading = await signSpeak.readingState(job.jobId!);
    if (reading.state === "working") return job;
    if (reading.state === "failed" && job.kind === "signed") return keep(await fail(job, notChecked));
    if (reading.state === "failed" || (job.kind === "reading" && !hasWords(reading.text))) return keep(await fail(job, "No signing could be read in this clip. Try again, or type instead."));
    await forgetUpload(job.fileId); // read, so the upload is no longer needed
    if (job.kind === "reading") return keep({ ...job, state: "done", fileId: undefined, lines: reading.lines });
    const check = factsMatch(job.text!, reading.text);
    // An empty read-back says nothing about the clip, so the clip stays hidden.
    const ok = check.ok && hasWords(reading.text);
    if (!ok) await store().deleteVideo(job.id);
    return keep({ ...job, state: ok ? "done" : "held", fileId: undefined, missing: check.missing, added: check.added });
  }
  return job;
}

const notChecked = "The signed version could not be checked, so it isn't shown. The written reply is still here.";
const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text);

// The newest try for one reply. A second or third exists only when the one before failed.
export async function signedJob(requestId: string, replyId: string): Promise<Job | null> {
  let last: Job | null = null;
  for (let n = 1; n <= mostTries; n++) {
    const job = await store().getJob(signedFolder(requestId, replyId, n));
    if (!job) break;
    last = job;
    if (job.state !== "failed") break;
  }
  return last;
}
export const mostTries = 3;

export function readingView(job: Job) {
  const text = job.lines?.map((l) => l.text).join(" ") ?? "";
  return {
    state: job.state === "done" ? "done" : job.state === "failed" ? "failed" : "working",
    lines: job.lines ?? [],
    message: job.message,
    ...(isBlockedSetting(text) && { blocked: true, message: blockedMessage }),
  };
}

export function signedView(job: Job) {
  if (job.state === "done") return { state: "ready", label: "Computer-made signing. It may be wrong." };
  if (job.state === "held") return { state: "held", message: "The read-back didn't match.", missing: job.missing, added: job.added };
  if (job.state === "failed") return { state: "failed", message: job.message };
  return { state: job.state === "starting" || job.state === "making" ? "making" : "checking" };
}

export const blockedMessage = "Still Asking is not for medical, legal, police or emergency settings. Please contact a person there and ask for an interpreter.";
export function refuseBlocked(...texts: string[]) {
  if (isBlockedSetting(texts.join(". "))) throw new Problem(422, "blocked_setting", blockedMessage);
}
