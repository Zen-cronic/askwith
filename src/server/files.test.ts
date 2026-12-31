import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({ put: vi.fn(), get: vi.fn() }));
vi.mock("@vercel/blob", async (original) => ({ ...(await original<object>()), ...blob }));
const { BlobPreconditionFailedError } = await import("@vercel/blob");
const { blobFiles, diskFiles, memoryFiles } = await import("./files.ts");

const folder = await mkdtemp(join(tmpdir(), "still-asking-"));
afterAll(() => rm(folder, { recursive: true, force: true }));

describe.each([["memory", memoryFiles()], ["disk", diskFiles(folder)]])("replacing a file only if it is unchanged, in %s", (_name, files) => {
  it("lets one of several win, and none after a change or a removal", async () => {
    await files.write("a/job", "one");
    const won = await Promise.all([1, 2, 3, 4].map((n) => files.swap("a/job", "one", `two ${n}`)));
    expect(won.filter(Boolean)).toHaveLength(1);
    expect(await files.swap("a/job", "one", "late")).toBe(false);
    await files.remove(["a/job"]);
    expect(await files.swap("a/job", "two 1", "late")).toBe(false);
    expect(await files.read("a/job")).toBeNull();
  });
});

describe.each([["memory", memoryFiles()], ["disk", diskFiles(folder)]])("how long a file is kept, in %s", (_name, files) => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-04T15:00:00Z") }));
  afterEach(() => void vi.useRealTimers());
  it("removes it after its days, also when nobody asks for it", async () => {
    await files.write("readings/keep/two", "x", 2);
    await files.create("readings/keep/default", "x");
    await files.write("readings/keep/long", "x", 1);
    await files.swap("readings/keep/long", "x", "y", 38);
    const on = async (day: string) => (vi.setSystemTime(new Date(day)), files.list("readings/keep"));
    expect(await on("2027-01-06T23:59:00Z")).toEqual(["readings/keep/default", "readings/keep/long", "readings/keep/two"]);
    expect(await on("2027-01-07T00:00:00Z")).toEqual(["readings/keep/default", "readings/keep/long"]);
    expect(await files.read("readings/keep/two")).toBeNull();
    expect(await on("2027-01-19T00:00:00Z")).toEqual(["readings/keep/long"]);
    expect(await on("2027-02-11T23:59:00Z")).toEqual(["readings/keep/long"]);
    expect(await on("2027-02-12T00:00:00Z")).toEqual([]);
  });
});

it("the disk store never clears files that aren't its own", async () => {
  const other = join(folder, "notes.txt");
  await writeFile(other, "mine");
  await utimes(other, new Date(0), new Date(0));
  await diskFiles(folder).write("readings/x/job", "x");
  expect(await readFile(other, "utf8")).toBe("mine");
});

describe("Vercel Blob", () => {
  const files = blobFiles("app");
  const holds = (text: string) => blob.get.mockImplementation(async () => ({ statusCode: 200, stream: new Response(text).body, blob: { etag: '"tag"' } }));
  beforeEach(() => { blob.put.mockReset(); blob.get.mockReset(); });

  it.each([[undefined, 14], [38, 38], [0, 1], [900, 730]])("keeps a private file for %s days as %i", async (days, ttlDays) => {
    await files.write("x", "data", days);
    await files.create("x", "data", days);
    for (const [, , options] of blob.put.mock.calls) expect(options).toMatchObject({ access: "private", ttlDays });
  });

  it("replaces only the version it read", async () => {
    holds("one");
    expect(await files.swap("x", "one", "two", 38)).toBe(true);
    expect(blob.put.mock.calls[0][2]).toMatchObject({ ifMatch: '"tag"', ttlDays: 38 });
    expect(await files.swap("x", "older", "two")).toBe(false);
    expect(blob.put).toHaveBeenCalledTimes(1);
  });

  it.each([new BlobPreconditionFailedError(), new Error("Vercel Blob: The specified key does not exist.")])("gives way when something else was faster", async (error) => {
    holds("one");
    blob.put.mockRejectedValue(error);
    expect(await files.swap("x", "one", "two")).toBe(false);
  });

  it("does not hide other faults", async () => {
    holds("one");
    blob.put.mockRejectedValue(new Error("no answer"));
    await expect(files.swap("x", "one", "two")).rejects.toThrow("no answer");
  });
});
