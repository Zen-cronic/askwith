import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { addDays } from "../lib/dates.ts";
import type { FollowUpPlan } from "../lib/follow-up.ts";
import type { Meeting, RecordEvent, Series, Setting } from "../lib/types.ts";
import { blobFiles, diskFiles, memoryFiles, type Files } from "./files.ts";

export type Line = { start: number; end: number; text: string };

export type StoredRequest = {
  id: string; // the hash of the worker's token, never the token
  managerHash: string;
  setting: Setting;
  series: Series;
  meetings: Meeting[];
  timeZone: string;
  lines: Line[]; // the English the worker approved, never the raw reading
  video: "none" | "sample" | "video/mp4" | "video/webm"; // a type means the worker shared a clip
  first: RecordEvent;
};

// Work at Sign-Speak that is not finished. A "cleanup" job is an upload we still have to delete there.
export type Job = {
  id: string; // its folder in the store
  kind: "reading" | "signed" | "cleanup";
  createdAt: string;
  state: "starting" | "making" | "uploaded" | "reading" | "done" | "held" | "failed";
  key: string; // the Idempotency-Key for this attempt
  type: "video/mp4" | "video/webm";
  fileId?: string;
  jobId?: string;
  text?: string;
  lines?: Line[];
  missing?: string[];
  added?: string[];
  message?: string;
  until?: string; // the last day to keep it, for a job that belongs to a request
  counted?: boolean; // it is within today's limit, so it may start
  since?: string; // when a server began the read-back
  tries?: number; // read-backs begun so far
  maybeLeft?: boolean; // an upload may be at Sign-Speak whose id was never saved
  dropped?: boolean; // deleted, and about to be removed
  turn?: string; // new on every change, so no two states are ever the same
};

// What one change adds to a request.
export type Entry = { events?: RecordEvent[]; plan?: FollowUpPlan };

// Everything about one request. "version" is the number of its newest entry.
export type Loaded = { saved: StoredRequest; events: RecordEvent[]; version: number; plan?: FollowUpPlan; signed: Job[] };

export interface Store {
  createRequest(request: StoredRequest): Promise<void>;
  requestIdFor(managerHash: string): Promise<string | null>;
  // Null once the request is deleted or past its last day, always read past any cache.
  getRequest(id: string): Promise<StoredRequest | null>;
  load(id: string): Promise<Loaded | null>;
  // False when nothing was added since that version. Costs no listing.
  hasNews(id: string, version: number): Promise<boolean>;
  // Adds an entry under this number. "taken" means something else arrived since the caller last looked.
  append(request: StoredRequest, number: number, entry: Entry): Promise<"saved" | "taken" | "gone">;
  putVideo(folder: string, bytes: Buffer, until?: string): Promise<void>;
  getVideo(folder: string): Promise<Buffer | null>;
  deleteVideo(folder: string): Promise<void>;
  // Only the first caller gets true.
  createJob(job: Job): Promise<boolean>;
  // Replaces a job only if nobody changed or dropped it since "from" was read. Gives back what was saved, or null.
  moveJob(from: Job, to: Job): Promise<Job | null>;
  // Null once it is dropped.
  getJob(id: string): Promise<Job | null>;
  // Stops a job for good, so no later step can be saved, and gives back its last state.
  stopJob(id: string): Promise<Job | null>;
  deleteJob(id: string): Promise<void>;
  listReadings(): Promise<Job[]>;
  // Stops both links first, then removes everything. Can be called again to finish. "finish" says whether every upload is gone,
  // and so does the result, also when asked again. Null when there never was such a request.
  deleteAll(id: string, finish: (jobs: Job[]) => Promise<boolean>): Promise<{ allGone: boolean } | null>;
  // Counts one use today. Says whether it is within the limit for this visitor and for everyone.
  countUse(what: string, visitor: string, limits: { visitor: number; everyone: number }): Promise<"ok" | "visitor" | "everyone">;
}

export const requestFolder = (id: string) => `requests/${id}`;
export const readingFolder = (tokenHash: string) => `readings/${tokenHash}`;
export const signedFolder = (id: string, replyId: string, attempt: number) => `requests/${id}/signed/${replyId}/${attempt}`;

// Our copy of a request is kept until 14 days after its last meeting. Days are counted in UTC, and the store keeps a file at least that long.
export const lastDayOf = (request: Pick<StoredRequest, "meetings">) => addDays(request.meetings.at(-1)!.date, 14);
export const daysUntil = (day: string) => Math.max(1, Math.round((Date.parse(day) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000));
const daysFor = (until?: string) => (until ? daysUntil(until) : 14);

const entryPath = (id: string, n: number) => `requests/${id}/entries/${String(n).padStart(4, "0")}`;

// A deletion writes this over the request, in one step. From then on both links are dead and nothing can be added.
type Deleted = { deleted: true; managerHash: string; uploadsLeft?: true };

function storeOn(files: Files): Store {
  const json = async <T>(path: string, fresh = true): Promise<T | null> => {
    const data = await files.read(path, fresh);
    return data && (JSON.parse(data.toString("utf8")) as T);
  };
  const full = new Set<string>();
  const getRequest = async (id: string) => {
    const found = await json<StoredRequest | Deleted>(`requests/${id}/request`);
    // The files are removed after the last day. A store that is late with that doesn't bring the request back.
    return found && !("deleted" in found) && new Date().toISOString().slice(0, 10) <= lastDayOf(found) ? found : null;
  };
  // Takes the first free number up to the limit. Each number can be taken once, so the limit holds in any order.
  const takeNumber = async (name: string, taken: string[], limit: number) => {
    for (let n = 1; n <= limit; n++) {
      const path = `${name}-${n}`;
      if (!taken.includes(path) && (await files.create(path, randomUUID()))) return path;
    }
    return null;
  };

  const moveJob = async (from: Job, to: Job) => {
    const next = { ...to, turn: randomUUID() };
    return (await files.swap(`${from.id}/job`, JSON.stringify(from), JSON.stringify(next), daysFor(next.until))) ? next : null;
  };
  const stopJob = async (id: string) => {
    for (let tries = 0; tries < 10; tries++) {
      const job = await json<Job>(`${id}/job`);
      if (!job || job.dropped) return job;
      const stopped = await moveJob(job, { ...job, dropped: true });
      if (stopped) return stopped;
    }
    throw new Error("A job kept changing.");
  };

  return {
    async createRequest(request) {
      const days = daysFor(lastDayOf(request));
      await files.write(`requests/${request.id}/request`, JSON.stringify(request), days);
      await files.write(`links/${request.managerHash}`, JSON.stringify(request.id), days);
    },
    requestIdFor: (hash) => json<string>(`links/${hash}`),
    getRequest,
    async load(id) {
      const folder = `requests/${id}`;
      const paths = await files.list(folder);
      const numbered = paths.filter((p) => p.startsWith(`${folder}/entries/`));
      const [entries, signed] = await Promise.all([
        // Entries never change once written, so a cached copy is right.
        Promise.all(numbered.map((p) => json<Entry>(p, false))),
        Promise.all(paths.filter((p) => p.startsWith(`${folder}/signed/`) && p.endsWith("/job")).map((p) => json<Job>(p))),
      ]);
      const saved = await getRequest(id); // last, so nothing read before a deletion is given out after it
      if (!saved) return null;
      return {
        saved,
        version: Number(numbered.at(-1)?.split("/").at(-1) ?? 0),
        events: [saved.first, ...entries.flatMap((e) => e?.events ?? [])],
        plan: entries.findLast((e) => e?.plan)?.plan,
        signed: signed.filter((j) => j !== null && !j.dropped) as Job[],
      };
    },
    async hasNews(id, version) {
      const [next, request] = await Promise.all([files.read(entryPath(id, version + 1), true), getRequest(id)]);
      return next !== null || request === null;
    },
    // Entries are numbered files that are never overwritten. Getting the next number proves nothing changed since the caller looked.
    async append(request, number, entry) {
      const path = entryPath(request.id, number);
      if (!(await files.create(path, JSON.stringify(entry), daysFor(lastDayOf(request))))) return "taken";
      // A deletion marks the request before it looks for files, and we look for the mark after writing. So one of the two removes this file.
      if (await getRequest(request.id)) return "saved";
      await files.remove([path]);
      return "gone";
    },
    putVideo: (folder, bytes, until) => files.write(`${folder}/clip`, bytes, daysFor(until)),
    getVideo: (folder) => files.read(`${folder}/clip`, true),
    deleteVideo: (folder) => files.remove([`${folder}/clip`]),
    createJob: (job) => files.create(`${job.id}/job`, JSON.stringify(job), daysFor(job.until)),
    moveJob,
    getJob: async (id) => {
      const job = await json<Job>(`${id}/job`);
      return job?.dropped ? null : job;
    },
    stopJob,
    deleteJob: (id) => files.remove([`${id}/job`]),
    async listReadings() {
      const paths = (await files.list("readings")).filter((p) => p.endsWith("/job"));
      return (await Promise.all(paths.map((p) => json<Job>(p)))).filter((j) => j !== null);
    },
    async deleteAll(id, finish) {
      const mark = `requests/${id}/request`;
      const found = await json<StoredRequest | Deleted>(mark);
      if (!found) return null;
      const marker: Deleted = "deleted" in found ? found : { deleted: true, managerHash: found.managerHash };
      if (marker !== found) await files.write(mark, JSON.stringify(marker));
      await files.remove([`links/${found.managerHash}`]);
      const paths = (await files.list(`requests/${id}`)).filter((p) => p !== mark);
      // Stopping each job gives its last state. A step that is still running can't save anything after that, and clears up what it made.
      const jobs = await Promise.all(paths.filter((p) => p.endsWith("/job")).map((p) => stopJob(p.slice(0, -"/job".length))));
      const allGone = await finish(jobs.filter((j) => j !== null));
      if (!allGone) await files.write(mark, JSON.stringify({ ...marker, uploadsLeft: true } satisfies Deleted));
      await files.remove(paths);
      return { allGone: allGone && !marker.uploadsLeft };
    },
    async countUse(what, visitor, limits) {
      const folder = `uses/${new Date().toISOString().slice(0, 10)}/${what}`;
      const [everyone, one] = [`${folder}/all`, `${folder}/${visitor}`];
      if (full.has(everyone)) return "everyone";
      if (full.has(one)) return "visitor";
      const taken = await files.list(folder);
      const mine = await takeNumber(one, taken, limits.visitor);
      if (!mine) {
        full.add(one);
        return "visitor";
      }
      if (await takeNumber(everyone, taken, limits.everyone)) return "ok";
      full.add(everyone);
      await files.remove([mine]);
      return "everyone";
    },
  };
}

let chosen: Store | undefined;

// Vercel Blob when it is connected. Otherwise a folder on this computer, or memory when STORE is "memory".
export function store(): Store {
  if (chosen) return chosen;
  const folder = process.env.STORE_FOLDER;
  if (process.env.STORE === "memory") return (chosen = storeOn(memoryFiles()));
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return (chosen = storeOn(blobFiles(folder || "app")));
  if (process.env.VERCEL) throw new Error("No Blob store is connected.");
  return (chosen = storeOn(diskFiles(join(process.cwd(), folder || ".data"))));
}
