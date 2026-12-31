import { randomUUID } from "node:crypto";
import { join } from "node:path";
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
};

// What one change adds to a request.
export type Entry = { events?: RecordEvent[]; plan?: FollowUpPlan };

// Everything about one request. "version" is the number of its newest entry.
export type Loaded = { saved: StoredRequest; events: RecordEvent[]; version: number; plan?: FollowUpPlan; signed: Job[] };

export interface Store {
  createRequest(request: StoredRequest): Promise<void>;
  requestIdFor(managerHash: string): Promise<string | null>;
  // Null once the request is deleted, always read past any cache.
  getRequest(id: string): Promise<StoredRequest | null>;
  load(id: string): Promise<Loaded | null>;
  // False when nothing was added since that version. Costs no listing.
  hasNews(id: string, version: number): Promise<boolean>;
  // Adds an entry under this number. "taken" means something else arrived since the caller last looked.
  append(id: string, number: number, entry: Entry): Promise<"saved" | "taken" | "gone">;
  putVideo(folder: string, bytes: Buffer): Promise<void>;
  getVideo(folder: string): Promise<Buffer | null>;
  deleteVideo(folder: string): Promise<void>;
  // Only the first caller gets true.
  createJob(job: Job): Promise<boolean>;
  putJob(job: Job): Promise<void>;
  getJob(id: string): Promise<Job | null>;
  deleteJob(id: string): Promise<void>;
  // A named step of a job that only one server may do. Also says when it was taken.
  claim(path: string): Promise<{ mine: boolean; at: number }>;
  isClaimed(path: string): Promise<boolean>;
  release(path: string): Promise<void>;
  listReadings(): Promise<Job[]>;
  // Stops both links first, then removes everything. Can be called again to finish. False when there never was such a request.
  deleteAll(id: string, finish: (jobs: Job[]) => Promise<void>): Promise<boolean>;
  // Counts one use today. Says whether it is within the limit for this visitor and for everyone.
  countUse(what: string, visitor: string, limits: { visitor: number; everyone: number }): Promise<"ok" | "visitor" | "everyone">;
}

export const requestFolder = (id: string) => `requests/${id}`;
export const readingFolder = (tokenHash: string) => `readings/${tokenHash}`;
export const signedFolder = (id: string, replyId: string, attempt: number) => `requests/${id}/signed/${replyId}/${attempt}`;

const entryPath = (id: string, n: number) => `requests/${id}/entries/${String(n).padStart(4, "0")}`;

// A deletion writes this over the request, in one step. From then on both links are dead and nothing can be added.
type Deleted = { deleted: true; managerHash: string };

function storeOn(files: Files): Store {
  const json = async <T>(path: string, fresh = true): Promise<T | null> => {
    const data = await files.read(path, fresh);
    return data && (JSON.parse(data.toString("utf8")) as T);
  };
  const full = new Set<string>();
  const getRequest = async (id: string) => {
    const found = await json<StoredRequest | Deleted>(`requests/${id}/request`);
    return found && !("deleted" in found) ? found : null;
  };
  // Takes the first free number up to the limit. Each number can be taken once, so the limit holds in any order.
  const takeNumber = async (name: string, taken: string[], limit: number) => {
    for (let n = 1; n <= limit; n++) {
      const path = `${name}-${n}`;
      if (!taken.includes(path) && (await files.create(path, randomUUID()))) return path;
    }
    return null;
  };

  return {
    async createRequest(request) {
      await files.write(`requests/${request.id}/request`, JSON.stringify(request));
      await files.write(`links/${request.managerHash}`, JSON.stringify(request.id));
    },
    requestIdFor: (hash) => json<string>(`links/${hash}`),
    getRequest,
    async load(id) {
      const folder = `requests/${id}`;
      const paths = await files.list(folder);
      const numbered = paths.filter((p) => p.startsWith(`${folder}/entries/`));
      const [saved, entries, signed] = await Promise.all([
        getRequest(id),
        // Entries never change once written, so a cached copy is right.
        Promise.all(numbered.map((p) => json<Entry>(p, false))),
        Promise.all(paths.filter((p) => p.startsWith(`${folder}/signed/`) && p.endsWith("/job")).map((p) => json<Job>(p))),
      ]);
      if (!saved) return null;
      return {
        saved,
        version: Number(numbered.at(-1)?.split("/").at(-1) ?? 0),
        events: [saved.first, ...entries.flatMap((e) => e?.events ?? [])],
        plan: entries.findLast((e) => e?.plan)?.plan,
        signed: signed.filter((j) => j !== null),
      };
    },
    async hasNews(id, version) {
      const [next, request] = await Promise.all([files.read(entryPath(id, version + 1), true), getRequest(id)]);
      return next !== null || request === null;
    },
    // Entries are numbered files that are never overwritten. Getting the next number proves nothing changed since the caller looked.
    async append(id, number, entry) {
      const path = entryPath(id, number);
      if (!(await files.create(path, JSON.stringify(entry)))) return "taken";
      // A deletion marks the request before it looks for files, and we look for the mark after writing. So one of the two removes this file.
      if (await getRequest(id)) return "saved";
      await files.remove([path]);
      return "gone";
    },
    putVideo: (folder, bytes) => files.write(`${folder}/clip`, bytes),
    getVideo: (folder) => files.read(`${folder}/clip`, true),
    deleteVideo: (folder) => files.remove([`${folder}/clip`]),
    createJob: (job) => files.create(`${job.id}/job`, JSON.stringify(job)),
    putJob: (job) => files.write(`${job.id}/job`, JSON.stringify(job)),
    getJob: (id) => json<Job>(`${id}/job`),
    deleteJob: (id) => files.remove([`${id}/job`]),
    async claim(path) {
      const now = Date.now();
      if (await files.create(path, `${now} ${randomUUID()}`)) return { mine: true, at: now };
      return { mine: false, at: parseInt((await files.read(path, true))?.toString("utf8") ?? "") || now };
    },
    isClaimed: async (path) => (await files.read(path, true)) !== null,
    release: (path) => files.remove([path]),
    async listReadings() {
      const paths = (await files.list("readings")).filter((p) => p.endsWith("/job"));
      return (await Promise.all(paths.map((p) => json<Job>(p)))).filter((j) => j !== null);
    },
    async deleteAll(id, finish) {
      const mark = `requests/${id}/request`;
      const found = await json<StoredRequest | Deleted>(mark);
      if (!found) return false;
      if (!("deleted" in found)) await files.write(mark, JSON.stringify({ deleted: true, managerHash: found.managerHash } satisfies Deleted));
      await files.remove([`links/${found.managerHash}`]);
      const paths = (await files.list(`requests/${id}`)).filter((p) => p !== mark);
      const jobs = await Promise.all(paths.filter((p) => p.endsWith("/job")).map((p) => json<Job>(p)));
      await finish(jobs.filter((j) => j !== null));
      await files.remove(paths);
      return true;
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
