import { randomUUID } from "node:crypto";
import { factsMatch } from "@/lib/facts";
import { isBlockedSetting } from "@/lib/series";
import { Problem } from "./http";
import * as signSpeak from "./sign-speak";
import { store, type Job } from "./store";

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

export async function dropJob(job: Job): Promise<boolean> {
  const gone = await forgetUpload(job.fileId);
  await store().deleteVideo(job.id);
  await store().deleteJob(job.id);
  return gone;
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

export async function startSigned(id: string, text: string): Promise<Job> {
  const job: Job = { id, kind: "signed", type: "video/mp4", createdAt: new Date().toISOString(), state: "making", key: randomUUID(), text };
  job.jobId = await signSpeak.startSigning(text, job.key);
  await store().putJob(job);
  return job;
}

// Moves a job one step on, so no request waits long. The page asks again every few seconds.
export async function advance(job: Job): Promise<Job> {
  const next = await step(job);
  if (next === job) return job;
  // Another tab may have moved it on, or the worker may have deleted it, while we waited.
  const now = await store().getJob(job.id);
  if (!now || now.state !== job.state) {
    if (next.fileId !== job.fileId && next.fileId !== now?.fileId) await forgetUpload(next.fileId);
    if (!now) await store().deleteVideo(job.id);
    return now ?? { ...job, state: "failed", message: "This was deleted." };
  }
  await store().putJob(next);
  return next;
}

async function step(job: Job): Promise<Job> {
  if (job.state === "making") {
    const signing = await signSpeak.signingState(job.jobId!);
    if (signing.state === "failed") return fail(job, "The signed version could not be made. The written reply is still here.");
    if (signing.state === "working") return job;
    // The finished clip can't be read back from its own file, so it is downloaded and uploaded again.
    const clip = await signSpeak.download(signing.url);
    const next = await uploadAndRead(job, clip);
    if (next.state !== "failed") await store().putVideo(job.id, clip.bytes);
    return next;
  }
  if (job.state === "uploaded") return readWhenReady(job);
  if (job.state === "reading") {
    const reading = await signSpeak.readingState(job.jobId!);
    if (reading.state === "working") return job;
    if (reading.state === "failed" || (job.kind === "reading" && !reading.text.trim())) return fail(job, "No signing could be read in this clip. Try again, or type instead.");
    await forgetUpload(job.fileId); // read, so the upload is no longer needed
    if (job.kind === "reading") return { ...job, state: "done", fileId: undefined, lines: reading.lines };
    const check = factsMatch(job.text!, reading.text);
    if (!check.ok) await store().deleteVideo(job.id);
    return { ...job, state: check.ok ? "done" : "held", fileId: undefined, missing: check.missing, added: check.added };
  }
  return job;
}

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
  return { state: job.state === "making" ? "making" : "checking" };
}

export const blockedMessage = "Still Asking is not for medical, legal, police or emergency settings. Please contact a person there and ask for an interpreter.";
export function refuseBlocked(...texts: string[]) {
  if (texts.some(isBlockedSetting)) throw new Problem(422, "blocked_setting", blockedMessage);
}
