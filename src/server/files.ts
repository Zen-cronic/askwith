import { randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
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

export function memoryFiles(): Files {
  const shared = globalThis as { stillAskingFiles?: Map<string, Buffer> };
  const files = (shared.stillAskingFiles ??= new Map());
  return {
    read: async (path) => files.get(path) ?? null,
    write: async (path, data) => void files.set(path, Buffer.from(data)),
    create: async (path, data) => !files.has(path) && !!files.set(path, Buffer.from(data)),
    swap: async (path, from, to) => files.get(path)?.toString("utf8") === from && !!files.set(path, Buffer.from(to)),
    remove: async (paths) => paths.forEach((path) => files.delete(path)),
    list: async (folder) => [...files.keys()].filter((path) => path.startsWith(`${folder}/`)).sort(),
  };
}

export function diskFiles(root: string): Files {
  const isError = (error: unknown, code: string) => (error as NodeJS.ErrnoException).code === code;
  // Each file is written beside its final place first, so nobody reads half of one.
  const draft = async (path: string, data: Buffer | string) => {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(join(root, ".gitignore"), "*\n"); // the folder ignores itself, so nothing in it can be committed
    const name = `${target}.${randomUUID()}.tmp`;
    await writeFile(name, data, { mode: 0o600 });
    return { name, target };
  };
  let turn: Promise<unknown> = Promise.resolve(); // one swap at a time. Only this one process uses the folder
  return {
    read: (path) => readFile(join(root, path)).catch((e) => { if (isError(e, "ENOENT")) return null; throw e; }),
    write: async (path, data) => {
      const { name, target } = await draft(path, data);
      await rename(name, target);
    },
    create: async (path, data) => {
      const { name, target } = await draft(path, data);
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
    swap(path, from, to) {
      const mine = turn.then(async () => {
        if ((await this.read(path))?.toString("utf8") !== from) return false;
        await this.write(path, to);
        return true;
      });
      turn = mine.catch(() => {});
      return mine;
    },
    remove: async (paths) => void (await Promise.all(paths.map((path) => rm(join(root, path), { force: true })))),
    list: async (folder) => {
      const found = await readdir(join(root, folder), { recursive: true, withFileTypes: true }).catch((e) => { if (isError(e, "ENOENT")) return []; throw e; });
      return found.filter((f) => f.isFile() && !f.name.endsWith(".tmp")).map((f) => join(f.parentPath, f.name).slice(root.length + 1)).sort();
    },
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
