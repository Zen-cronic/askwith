import { randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { del, get, list, put } from "@vercel/blob";

// The few file actions the store needs, so the same rules run on Vercel Blob, on disk and in memory.
export type Files = {
  // "fresh" skips any cache. Files that are written once don't need it.
  read(path: string, fresh?: boolean): Promise<Buffer | null>;
  write(path: string, data: Buffer | string): Promise<void>;
  // Writes only if nothing has this name yet. False when the name is taken.
  create(path: string, data: string): Promise<boolean>;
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
    remove: async (paths) => void (await Promise.all(paths.map((path) => rm(join(root, path), { force: true })))),
    list: async (folder) => {
      const found = await readdir(join(root, folder), { recursive: true, withFileTypes: true }).catch((e) => { if (isError(e, "ENOENT")) return []; throw e; });
      return found.filter((f) => f.isFile() && !f.name.endsWith(".tmp")).map((f) => join(f.parentPath, f.name).slice(root.length + 1)).sort();
    },
  };
}

// A private store. The web address of a file never leaves the server, and every file is removed after 14 days.
export function blobFiles(root: string): Files {
  const at = (path: string) => `${root}/${path}`;
  const options = () => ({ access: "private", ttlDays: 14, contentType: "application/octet-stream", cacheControlMaxAge: 60, abortSignal: AbortSignal.timeout(15_000) }) as const;
  return {
    async read(path, fresh = false) {
      const found = await get(at(path), { access: "private", useCache: !fresh, abortSignal: AbortSignal.timeout(15_000) });
      return found?.statusCode === 200 ? Buffer.from(await new Response(found.stream).arrayBuffer()) : null;
    },
    write: async (path, data) => void (await put(at(path), data, { ...options(), allowOverwrite: true })),
    async create(path, data) {
      try {
        await put(at(path), data, options());
        return true;
      } catch (error) {
        if (!(error instanceof Error && /already exists/.test(error.message))) throw error;
        // A write that was sent again after a lost answer finds its own file. What we write is never the same twice.
        return (await this.read(path, true))?.toString("utf8") === data;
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
