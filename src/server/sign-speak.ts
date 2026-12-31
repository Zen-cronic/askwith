import type { Line } from "./store.ts";

export type Clip = { bytes: Buffer; type: "video/mp4" | "video/webm" };

// The only file that talks to Sign-Speak. It runs on the server and never logs the key, a link, a video or any words.
const base = "https://api.sign-speak.com/v1";

export class SignSpeakError extends Error {
  constructor(readonly step: string, readonly status: number) {
    super(`Sign-Speak ${step} failed (${status || "no answer"})`);
  }
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Runs right before every attempt that sends someone's words or video, and throws when they were deleted.
export type Check = () => Promise<void>;

// One retry when Sign-Speak is busy or had a fault. Creating calls carry a key, so a retry can't run or bill twice.
async function call(step: string, path: string, init: RequestInit = {}, { seconds = 12, check }: { seconds?: number; check?: Check } = {}): Promise<Response> {
  const key = process.env.SIGN_SPEAK_API_KEY;
  if (!key) throw new SignSpeakError(step, 401);
  for (let attempt = 0; ; attempt++) {
    await check?.();
    let response: Response | undefined;
    try {
      response = await fetch(base + path, {
        ...init,
        cache: "no-store",
        headers: { ...init.headers, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(seconds * 1000),
      });
    } catch {
      // No answer in time. Handled below.
    }
    if (response?.ok) return response;
    const status = response?.status ?? 0;
    // An upload that got no answer may have arrived, so it isn't sent twice.
    const again = status === 429 || status >= 500 || (status === 0 && step !== "upload");
    if (attempt === 1 || !again) throw new SignSpeakError(step, status);
    const after = Number(response?.headers.get("retry-after"));
    await wait(Math.min(after > 0 ? after * 1000 : 1000, 4000));
  }
}

const post = (body: object, key: string): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", "Idempotency-Key": key },
  body: JSON.stringify(body),
});

const pathId = (id: string) => encodeURIComponent(id);

export async function upload(video: Clip, check: Check): Promise<string> {
  const form = new FormData();
  form.append("purpose", "input"); // must come before the file
  form.append("file", new Blob([new Uint8Array(video.bytes)], { type: video.type }), video.type === "video/webm" ? "clip.webm" : "clip.mp4");
  const file = await (await call("upload", "/files", { method: "POST", body: form }, { seconds: 20, check })).json();
  return file.id;
}

export async function fileState(id: string): Promise<{ state: "processing" | "ready" | "rejected"; seconds?: number }> {
  const file = await (await call("file check", `/files/${pathId(id)}`)).json();
  return { state: file.status, seconds: file.duration_sec ?? undefined };
}

// No hint is sent, so the reading stays independent of the dates and times that were typed.
export async function startReading(fileId: string, key: string, check: Check): Promise<string> {
  const job = await (await call("reading", "/sign/translations", post({ model: "iris.5.gaze", input: { file_id: fileId }, response_format: "json" }, key), { check })).json();
  return job.id;
}

type Progress<T> = { state: "working" } | { state: "failed" } | ({ state: "completed" } & T);
const progress = (status: string) => (status === "completed" ? "completed" : status === "failed" || status === "canceled" ? "failed" : "working");

export async function readingState(id: string): Promise<Progress<{ text: string; lines: Line[] }>> {
  const job = await (await call("reading check", `/sign/translations/${pathId(id)}`)).json();
  const state = progress(job.status);
  if (state !== "completed") return { state };
  const segments: Line[] = Array.isArray(job.segments) ? job.segments : [];
  const lines = segments.map(({ start, end, text }) => ({ start: Number(start), end: Number(end), text: String(text) })).filter((l) => l.text.trim());
  const text = String(job.text ?? "");
  return { state, text, lines: lines.length || !text ? lines : [{ start: 0, end: 60, text }] };
}

export async function startSigning(text: string, key: string, check: Check): Promise<string> {
  const job = await (await call("signing", "/sign/generations", post({ model: "slg.3.md", input: { text }, avatar: "v2-subject-2" }, key), { check })).json();
  return job.id;
}

export async function signingState(id: string): Promise<Progress<{ url: string }>> {
  const job = await (await call("signing check", `/sign/generations/${pathId(id)}`)).json();
  const state = progress(job.status);
  return state === "completed" ? { state, url: String(job.output?.url ?? "") } : { state };
}

// The finished clip sits behind a short-lived link. The key is not sent there.
export async function download(url: string): Promise<Clip> {
  const most = 25 * 1024 * 1024;
  try {
    if (new URL(url).protocol !== "https:") throw new Error();
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!response.ok || Number(response.headers.get("content-length")) > most) throw new Error();
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > most || !bytes.length) throw new Error();
    return { bytes, type: "video/mp4" };
  } catch {
    throw new SignSpeakError("download", 0);
  }
}

// True when the file is gone at Sign-Speak, also when it was gone already.
export async function deleteFile(id: string): Promise<boolean> {
  try {
    await call("delete", `/files/${pathId(id)}`, { method: "DELETE" });
    return true;
  } catch (error) {
    return error instanceof SignSpeakError && error.status === 404;
  }
}
