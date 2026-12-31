import { randomUUID } from "node:crypto";
import { factsMatch } from "../lib/facts.ts";
import { isBlockedSetting } from "../lib/series.ts";
import { Problem } from "./http.ts";
import * as signSpeak from "./sign-speak.ts";
import { lastDayOf, requestFolder, signedFolder, store, type Job, type StoredRequest } from "./store.ts";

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
  await store().createJob({ id: `readings/cleanup-${randomUUID()}`, kind: "cleanup", type: "video/mp4", createdAt: new Date().toISOString(), state: "failed", key: "", fileId });
  return false;
}

// Removes a job, its clip and its upload. Stopping it first keeps a check that is still running from putting anything back.
// False when an upload may still be at Sign-Speak.
export async function dropJob(job: Job): Promise<boolean> {
  const last = (await store().stopJob(job.id)) ?? job;
  const gone = await forgetUpload(last.fileId);
  await store().deleteVideo(job.id);
  await store().deleteJob(job.id);
  return gone && !last.maybeLeft;
}

// A recording the worker used for this request, whose upload couldn't be deleted yet. The request remembers it, so deleting
// the request tries again and only says "deleted at Sign-Speak" when it is gone.
export async function rememberUpload(request: StoredRequest, reading: Job): Promise<Job | null> {
  if (!reading.fileId && !reading.maybeLeft) return null;
  const id = `${requestFolder(request.id)}/uploads/${reading.id.split("/").at(-1)}`;
  const job: Job = { id, kind: "cleanup", type: reading.type, createdAt: reading.createdAt, state: "failed", key: "", fileId: reading.fileId, maybeLeft: reading.maybeLeft, until: lastDayOf(request) };
  await store().createJob(job); // false when it is there already
  return job;
}

// Another check was faster, or the request or reading was deleted. Nothing is saved, and the current state counts.
class Overtaken extends Error {}
const deleted = (job: Job): Job => ({ id: job.id, kind: job.kind, type: job.type, createdAt: job.createdAt, key: "", state: "failed", message: "This was deleted." });
const now = async (job: Job) => (await store().getJob(job.id)) ?? deleted(job);

// Every change to a job goes through one of these two. Both replace only the exact state the change was decided on.
async function note(from: Job, step: Partial<Job>): Promise<Job> {
  const job = await store().moveJob(from, { ...from, ...step });
  if (!job) throw new Overtaken();
  return job;
}
const save = async (from: Job, to: Job): Promise<Job> => (await store().moveJob(from, to)) ?? now(from);

const stillWanted = async (job: Job) => (job.kind === "signed" ? store().getRequest(job.id.split("/")[1]) : store().getJob(job.id)).then((found) => found !== null);

// The one way anything is sent to Sign-Speak. The caller has just noted the step on the job, so a deletion can see it.
// The last thing before each attempt is a look at whether the request or reading was deleted.
const send = <T>(noted: Job, run: (check: signSpeak.Check) => Promise<T>): Promise<T> =>
  run(async () => {
    if (await stillWanted(noted)) return;
    await dropJob(noted);
    throw new Overtaken();
  });

// Uploads a clip and keeps our own copy. Whatever fails after that, the upload is saved in the job or deleted again.
async function uploadClip(from: Job, step: Partial<Job>, clipOf: () => Promise<signSpeak.Clip>): Promise<Job> {
  const sending = await note(from, { ...step, maybeLeft: true });
  let sent = false;
  let fileId: string | undefined;
  try {
    const clip = await clipOf();
    fileId = await send(sending, (check) => signSpeak.upload(clip, async () => { await check(); sent = true; }));
    await store().putVideo(from.id, clip.bytes, from.until);
    return await note(sending, { state: "uploaded", fileId, jobId: undefined, key: randomUUID(), since: undefined, maybeLeft: from.maybeLeft });
  } catch (error) {
    const current = await store().getJob(from.id).catch(() => null);
    if (fileId && current?.fileId === fileId) return current; // it was saved, only the answer was lost
    const refused = error instanceof signSpeak.SignSpeakError && error.status >= 400 && error.status < 500;
    const gone = fileId ? await forgetUpload(fileId).catch(() => false) : !sent || refused;
    // If even this can't be saved, the note from before stays, and a deletion says it isn't sure.
    await store().moveJob(sending, { ...sending, since: undefined, maybeLeft: from.maybeLeft || !gone }).catch(() => null);
    if (error instanceof Overtaken && fileId && !(await stillWanted(from))) await store().deleteVideo(from.id);
    throw error;
  }
}

// Clears readings nobody finished within an hour, and uploads that could not be deleted before.
export async function tidy() {
  const old = (await store().listReadings()).filter((job) => job.dropped || job.kind === "cleanup" || Date.now() - Date.parse(job.createdAt) > hour);
  for (const job of old.slice(0, 3)) await dropJob(job);
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Starts the reading as soon as the upload is ready. A slow one is picked up on the next check.
async function readSoon(job: Job): Promise<Job> {
  try {
    for (let i = 0; i < 4 && job.state === "uploaded"; i++) {
      await wait(1000);
      job = await readWhenReady(job);
    }
    return job;
  } catch {
    return now(job); // the upload is saved, and the next check tries again with the same key
  }
}

async function readWhenReady(job: Job): Promise<Job> {
  const file = await signSpeak.fileState(job.fileId!);
  if (file.state === "rejected") return fail(job, "Sign-Speak could not open this clip. Try again, or type instead.");
  if (file.state === "processing") return job;
  if (file.seconds && file.seconds > mostSeconds + 1) return fail(job, tooLong);
  const noted = await note(job, {});
  const jobId = await send(noted, (check) => signSpeak.startReading(job.fileId!, job.key, check)); // the same key, so two checks start one reading
  return save(noted, { ...noted, state: "reading", jobId });
}

// Keeps the id of an upload that could not be deleted, so a deletion of the request tries again.
const withoutUpload = async (job: Job): Promise<Job> => ({ ...job, fileId: (await forgetUpload(job.fileId)) ? undefined : job.fileId });

async function fail(job: Job, message: string): Promise<Job> {
  const saved = await save(job, { ...(await withoutUpload(job)), state: "failed", message });
  if (saved.state === "failed") await store().deleteVideo(job.id);
  return saved;
}

export async function startReading(id: string, clip: signSpeak.Clip): Promise<Job> {
  const job: Job = { id, kind: "reading", type: clip.type, createdAt: new Date().toISOString(), state: "starting", key: "" };
  await store().createJob(job);
  try {
    return await readSoon(await uploadClip(job, {}, async () => clip));
  } catch (error) {
    await dropJob(job).catch(() => {}); // nobody has the token for it yet. What can't be removed now is tidied later
    throw error;
  }
}

const gaveUp = 60_000; // longer than any request may run, so a step this old has stopped

// The job is created before anything is started, so two tabs share it. Its key makes a repeated start the same one at Sign-Speak.
export function newSigned(id: string, text: string, until: string): Job {
  return { id, kind: "signed", type: "video/mp4", createdAt: new Date().toISOString(), state: "starting", key: randomUUID(), text, until };
}

// Only for a job that was counted against today's limit.
async function begin(job: Job): Promise<Job> {
  const noted = await note(job, { counted: true, createdAt: new Date().toISOString() });
  let jobId: string;
  try {
    jobId = await send(noted, (check) => signSpeak.startSigning(job.text!, job.key, check));
  } catch (error) {
    if (!(error instanceof Overtaken)) await save(noted, { ...noted, state: "failed", message: notMade });
    throw error;
  }
  return save(noted, { ...noted, state: "making", jobId });
}
export const beginSigning = (job: Job) =>
  begin(job).catch((error) => { if (error instanceof Overtaken) return now(job); throw error; });

// Moves a job one step on, so no request waits long. The page asks again every few seconds.
export async function advance(job: Job): Promise<Job> {
  try {
    return await step(job);
  } catch (error) {
    const current = await now(job);
    if (error instanceof Overtaken || current.state !== job.state) return current; // another check got further
    throw error;
  }
}

async function step(job: Job): Promise<Job> {
  const running = (since: string) => Date.now() - Date.parse(since) < gaveUp;
  if (job.state === "starting") {
    if (job.kind === "reading" || running(job.createdAt)) return job;
    return job.counted ? begin(job) : fail(job, notMade); // without a count it never started, and it never will
  }
  if (job.state === "making") {
    // The finished clip is downloaded, uploaded again and read back by one server only.
    if (job.since && running(job.since)) return job;
    const signing = await signSpeak.signingState(job.jobId!);
    if (signing.state === "failed") return fail(job, notMade);
    if (signing.state === "working") return job;
    const tries = (job.tries ?? 0) + 1;
    if (tries > 3) return fail(job, notChecked);
    return readSoon(await uploadClip(job, { since: new Date().toISOString(), tries }, () => signSpeak.download(signing.url)));
  }
  if (job.state === "uploaded") return readWhenReady(job);
  if (job.state === "reading") {
    const reading = await signSpeak.readingState(job.jobId!);
    if (reading.state === "working") return job;
    if (reading.state === "failed" && job.kind === "signed") return fail(job, notChecked);
    if (reading.state === "failed" || (job.kind === "reading" && !hasWords(reading.text))) return fail(job, "No signing could be read in this clip. Try again, or type instead.");
    const read = await withoutUpload(job); // read, so the upload is no longer needed
    if (job.kind === "reading") return save(job, { ...read, state: "done", lines: reading.lines });
    const check = factsMatch(job.text!, reading.text);
    // An empty read-back says nothing about the clip, so the clip stays hidden.
    const ok = check.ok && hasWords(reading.text);
    const saved = await save(job, { ...read, state: ok ? "done" : "held", missing: check.missing, added: check.added });
    if (saved.state === "held") await store().deleteVideo(job.id);
    return saved;
  }
  return job;
}

const notMade = "The signed version could not be made. The written reply is still here.";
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
