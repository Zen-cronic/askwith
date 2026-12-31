import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { FollowUpPlan } from "@/lib/follow-up";
import type { Meeting, RecordEvent, Series, Setting } from "@/lib/types";
import { blobFiles, diskFiles, memoryFiles, type Files } from "./files";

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
  state: "making" | "uploaded" | "reading" | "done" | "held" | "failed";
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

// Everything about one request. "version" is how many entries were added after the first.
export type Loaded = { saved: StoredRequest; events: RecordEvent[]; version: number; plan?: FollowUpPlan; signed: Job[] };

export interface Store {
  createRequest(request: StoredRequest): Promise<void>;
  requestIdFor(managerHash: string): Promise<string | null>;
  getRequest(id: string): Promise<StoredRequest | null>;
  load(id: string): Promise<Loaded | null>;
  // False when nothing was added since that version. Costs no listing.
  hasNews(id: string, version: number): Promise<boolean>;
  // Gives back the new version. A jump of more than one means something else arrived at the same time.
  append(id: string, version: number, events: RecordEvent[]): Promise<number>;
  savePlan(id: string, plan: FollowUpPlan): Promise<void>;
  putVideo(folder: string, bytes: Buffer): Promise<void>;
  getVideo(folder: string): Promise<Buffer | null>;
  deleteVideo(folder: string): Promise<void>;
  putJob(job: Job): Promise<void>;
  getJob(id: string): Promise<Job | null>;
  deleteJob(id: string): Promise<void>;
  listReadings(): Promise<Job[]>;
  deleteAll(id: string): Promise<void>;
  // Counts one use today. Says whether it is within the limit for this visitor and for everyone.
  countUse(what: string, visitor: string, limits: { visitor: number; everyone: number }): Promise<"ok" | "visitor" | "everyone">;
}

export const requestFolder = (id: string) => `requests/${id}`;
export const readingFolder = (tokenHash: string) => `readings/${tokenHash}`;
export const signedFolder = (id: string, replyId: string) => `requests/${id}/signed/${replyId}`;

const eventName = (n: number) => String(n).padStart(4, "0");

function storeOn(files: Files): Store {
  const json = async <T>(path: string, fresh = true): Promise<T | null> => {
    const data = await files.read(path, fresh);
    return data && (JSON.parse(data.toString("utf8")) as T);
  };
  const full = new Set<string>();

  return {
    async createRequest(request) {
      await files.write(`requests/${request.id}/request`, JSON.stringify(request));
      await files.write(`links/${request.managerHash}`, JSON.stringify(request.id));
    },
    requestIdFor: (hash) => json<string>(`links/${hash}`),
    getRequest: (id) => json<StoredRequest>(`requests/${id}/request`),
    async load(id) {
      const folder = `requests/${id}`;
      const paths = await files.list(folder);
      if (!paths.includes(`${folder}/request`)) return null;
      const [saved, plan, added, signed] = await Promise.all([
        json<StoredRequest>(`${folder}/request`, false),
        paths.includes(`${folder}/plan`) ? json<FollowUpPlan>(`${folder}/plan`) : null,
        // Entries never change once written, so a cached copy is right.
        Promise.all(paths.filter((p) => p.startsWith(`${folder}/events/`)).map((p) => json<RecordEvent[]>(p, false))),
        Promise.all(paths.filter((p) => p.startsWith(`${folder}/signed/`) && p.endsWith("/job")).map((p) => json<Job>(p))),
      ]);
      if (!saved) return null;
      return { saved, plan: plan ?? undefined, version: added.length, events: [saved.first, ...added.flatMap((e) => e ?? [])], signed: signed.filter((j) => j !== null) };
    },
    async hasNews(id, version) {
      const [next, request] = await Promise.all([files.read(`requests/${id}/events/${eventName(version + 1)}`, true), files.read(`requests/${id}/request`, true)]);
      return next !== null || request === null;
    },
    // Entries are numbered files that are never overwritten. When two arrive together, one takes the next number.
    async append(id, version, events) {
      const data = JSON.stringify(events);
      for (let n = version + 1; n < version + 30; n++) {
        const path = `requests/${id}/events/${eventName(n)}`;
        const mine = (await files.create(path, data)) || (await files.read(path, true))?.toString("utf8") === data;
        if (!mine) continue;
        // If the worker deleted everything a moment ago, leave nothing behind.
        if (!(await files.read(`requests/${id}/request`, true))) await files.remove([path]);
        return n;
      }
      throw new Error("Could not add to the record.");
    },
    savePlan: (id, plan) => files.write(`requests/${id}/plan`, JSON.stringify(plan)),
    putVideo: (folder, bytes) => files.write(`${folder}/clip`, bytes),
    getVideo: (folder) => files.read(`${folder}/clip`, true),
    deleteVideo: (folder) => files.remove([`${folder}/clip`]),
    putJob: (job) => files.write(`${job.id}/job`, JSON.stringify(job)),
    getJob: (id) => json<Job>(`${id}/job`),
    deleteJob: (id) => files.remove([`${id}/job`]),
    async listReadings() {
      const paths = (await files.list("readings")).filter((p) => p.endsWith("/job"));
      return (await Promise.all(paths.map((p) => json<Job>(p)))).filter((j) => j !== null);
    },
    async deleteAll(id) {
      const request = await json<StoredRequest>(`requests/${id}/request`);
      if (request) await files.remove([`requests/${id}/request`, `links/${request.managerHash}`]); // both links stop first
      await files.remove(await files.list(`requests/${id}`));
    },
    async countUse(what, visitor, limits) {
      const at = new Date().toISOString();
      const folder = `uses/${at.slice(0, 10)}/${what}`;
      if (full.has(folder)) return "everyone";
      if (full.has(`${folder}/${visitor}`)) return "visitor";
      // Written first and counted after, so many runs started at once can't all slip under the limit.
      const mine = `${folder}/${at.replace(/\W/g, "")}-${visitor}-${randomUUID().slice(0, 8)}`;
      await files.write(mine, "1");
      const all = await files.list(folder);
      const before = all.slice(0, all.indexOf(mine));
      const over = before.length >= limits.everyone ? "everyone" : before.filter((p) => p.includes(`-${visitor}-`)).length >= limits.visitor ? "visitor" : null;
      if (!over) return "ok";
      full.add(over === "everyone" ? folder : `${folder}/${visitor}`);
      await files.remove([mine]);
      return over;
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
