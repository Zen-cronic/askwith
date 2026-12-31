import { randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { BlobPreconditionFailedError, del, get, list, put } from "@vercel/blob";

export const mostDays = 730; // the longest a file can be kept in Vercel Blob

// The few file actions the store needs, so the same rules run on Vercel Blob, on disk and in memory.
export type Files = {
  // "fresh" skips any cache. Files that are written once don't need it.
  read(path: string, fresh?: boolean): Promise<Buffer | null>;
  // "days" is how long the store keeps the file. 14 when it isn't given.
  write(path: string, data: Buffer | string, days?: number): Promise<void>;
  // Writes only if nothing has this name yet. False when the name is taken.
  create(path: string, data: string, days?: number): Promise<boolean>;
  // Replaces the file only if it still holds "from". False when it changed or is gone.
  swap(path: string, from: string, to: string, days?: number): Promise<boolean>;
  remove(paths: string[]): Promise<void>;
  // Every path under a folder, in name order.
  list(folder: string): Promise<string[]>;
};

const oneDay = 86_400_000;
// Like Vercel Blob: a file is kept for at least its number of days, and goes at the midnight (UTC) after that.
const endOf = (days = 14) => (Math.floor(Date.now() / oneDay) + days + 1) * oneDay;

// Clears old files before the first use on each day. Everything ends at midnight, so nothing old is ever read.
function daily(clear: () => Promise<void> | void) {
  let day = -1;
  let cleared: Promise<void> = Promise.resolve();
  return () => {
    const today = Math.floor(Date.now() / oneDay);
    if (today === day) return cleared;
    day = today;
    return (cleared = (async () => clear())().catch((error) => { day = -1; throw error; }));
  };
}

export function memoryFiles(): Files {
  const shared = globalThis as { stillAskingFiles?: Map<string, Buffer>; stillAskingEnds?: Map<string, number> };
  const files = (shared.stillAskingFiles ??= new Map());
  const ends = (shared.stillAskingEnds ??= new Map());
  const ready = daily(() => { for (const [path, end] of ends) if (end <= Date.now()) { files.delete(path); ends.delete(path); } });
  const set = (path: string, data: Buffer | string, days?: number) => !!files.set(path, Buffer.from(data)) && !!ends.set(path, endOf(days));
  return {
    read: async (path) => (await ready(), files.get(path) ?? null),
    write: async (path, data, days) => (await ready(), void set(path, data, days)),
    create: async (path, data, days) => (await ready(), !files.has(path) && set(path, data, days)),
    swap: async (path, from, to, days) => (await ready(), files.get(path)?.toString("utf8") === from && set(path, to, days)),
    remove: async (paths) => { for (const path of paths) { files.delete(path); ends.delete(path); } },
    list: async (folder) => (await ready(), [...files.keys()].filter((path) => path.startsWith(`${folder}/`)).sort()),
  };
}

export function diskFiles(root: string): Files {
  const isError = (error: unknown, code: string) => (error as NodeJS.ErrnoException).code === code;
  const under = async (folder: string) => {
    const found = await readdir(join(root, folder), { recursive: true, withFileTypes: true }).catch((e) => { if (isError(e, "ENOENT")) return []; throw e; });
    return found.filter((f) => f.isFile() && !f.name.startsWith(".")).map((f) => join(f.parentPath, f.name));
  };
  // The date of a file on disk is 15 days before it ends, so a file from before this rule also gets its 14 days.
  const lead = 15 * oneDay;
  const ready = daily(async () => {
    // Only in the store's own folders, whatever else is there
    for (const path of (await Promise.all(["requests", "links", "readings", "uses"].map(under))).flat()) {
      const found = await stat(path).catch((e) => { if (isError(e, "ENOENT")) return null; throw e; });
      if (found && found.mtimeMs + lead <= Date.now()) await rm(path, { force: true });
    }
  });
  // Each file is written beside its final place first, so nobody reads half of one.
  const draft = async (path: string, data: Buffer | string, days?: number) => {
    await ready();
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(join(root, ".gitignore"), "*\n"); // the folder ignores itself, so nothing in it can be committed
    const name = `${target}.${randomUUID()}.tmp`;
    await writeFile(name, data, { mode: 0o600 });
    const date = new Date(endOf(days) - lead);
    await utimes(name, date, date);
    return { name, target };
  };
  let turn: Promise<unknown> = Promise.resolve(); // one swap at a time. Only this one process uses the folder
  return {
    read: async (path) => (await ready(), readFile(join(root, path)).catch((e) => { if (isError(e, "ENOENT")) return null; throw e; })),
    write: async (path, data, days) => {
      const { name, target } = await draft(path, data, days);
      await rename(name, target);
    },
    create: async (path, data, days) => {
      const { name, target } = await draft(path, data, days);
      try {
        await link(name, target);
        return true;
      } catch (error) {
        if (isError(error, "EEXIST")) return false;
        throw error;
      } finally {
        await rm(name, { force: true });
      }
    },
    swap(path, from, to, days) {
      const mine = turn.then(async () => {
        if ((await this.read(path))?.toString("utf8") !== from) return false;
        await this.write(path, to, days);
        return true;
      });
      turn = mine.catch(() => {});
      return mine;
    },
    remove: async (paths) => void (await Promise.all(paths.map((path) => rm(join(root, path), { force: true })))),
    list: async (folder) => (await ready(), (await under(folder)).filter((path) => !path.endsWith(".tmp")).map((path) => path.slice(root.length + 1)).sort()),
  };
}

// A private store. The web address of a file never leaves the server, and the store removes every file after its number of days.
export function blobFiles(root: string): Files {
  const at = (path: string) => `${root}/${path}`;
  const options = (days = 14) => ({ access: "private", ttlDays: Math.min(mostDays, Math.max(1, days)), contentType: "application/octet-stream", cacheControlMaxAge: 60, abortSignal: AbortSignal.timeout(15_000) }) as const;
  return {
    async read(path, fresh = false) {
      const found = await get(at(path), { access: "private", useCache: !fresh, abortSignal: AbortSignal.timeout(15_000) });
      return found?.statusCode === 200 ? Buffer.from(await new Response(found.stream).arrayBuffer()) : null;
    },
    write: async (path, data, days) => void (await put(at(path), data, { ...options(days), allowOverwrite: true })),
    async create(path, data, days) {
      try {
        await put(at(path), data, options(days));
        return true;
      } catch (error) {
        if (!(error instanceof Error && /already exists/.test(error.message))) throw error;
        // A write that was sent again after a lost answer finds its own file. What we write is never the same twice.
        return (await this.read(path, true))?.toString("utf8") === data;
      }
    },
    async swap(path, from, to, days) {
      const found = await get(at(path), { access: "private", useCache: false, abortSignal: AbortSignal.timeout(15_000) });
      if (found?.statusCode !== 200 || (await new Response(found.stream).text()) !== from) return false;
      try {
        await put(at(path), to, { ...options(days), allowOverwrite: true, ifMatch: found.blob.etag });
        return true;
      } catch (error) {
        if (!(error instanceof BlobPreconditionFailedError || (error instanceof Error && /does not exist/.test(error.message)))) throw error;
        return (await this.read(path, true))?.toString("utf8") === to; // as in create, a repeated write finds its own file
      }
    },
    remove: async (paths) => void (paths.length && (await del(paths.map(at)))),
    async list(folder) {
      const found: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await list({ prefix: at(`${folder}/`), cursor, abortSignal: AbortSignal.timeout(15_000) });
        found.push(...page.blobs.map((b) => b.pathname.slice(root.length + 1)));
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return found.sort();
    },
  };
}
