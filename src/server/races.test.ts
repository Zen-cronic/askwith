import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Files } from "./files.ts";

// Runs the real routes on the in-memory store, with Sign-Speak replaced by a stand-in. Any file action or call can be held back or made to fail.
type Action = { name: string; path: string; data: string };
const control = vi.hoisted(() => ({ before: null as null | ((action: { name: string; path: string; data: string }) => Promise<void> | void) }));

vi.mock("./files.ts", async (original) => {
  const real = await original<typeof import("./files.ts")>();
  const watch = async (name: string, path: string, data: unknown = "") => control.before?.({ name, path, data: String(data) });
  return {
    ...real,
    memoryFiles: (): Files => {
      const files = real.memoryFiles();
      return {
        read: async (path, fresh) => (await watch("read", path), files.read(path, fresh)),
        write: async (path, data) => (await watch("write", path, data), files.write(path, data)),
        create: async (path, data) => (await watch("create", path, data), files.create(path, data)),
        remove: async (paths) => { for (const path of paths) { await watch("remove", path); await files.remove([path]); } },
        list: async (folder) => (await watch("list", folder), files.list(folder)),
      };
    },
  };
});

const readings = await import("../app/api/readings/route.ts");
const requests = await import("../app/api/requests/route.ts");
const worker = await import("../app/api/worker/route.ts");
const plan = await import("../app/api/worker/plan/route.ts");
const followUp = await import("../app/api/worker/follow-up/route.ts");
const stop = await import("../app/api/worker/stop/route.ts");
const decision = await import("../app/api/worker/decision/route.ts");
const signed = await import("../app/api/worker/signed-reply/route.ts");
const signedVideo = await import("../app/api/worker/signed-reply/video/route.ts");
const manager = await import("../app/api/manager/route.ts");
const reply = await import("../app/api/manager/reply/route.ts");
const booking = await import("../app/api/manager/booking/route.ts");

const files = () => (globalThis as { stillAskingFiles?: Map<string, Buffer> }).stillAskingFiles;
const holding = (words: string) => [...files()!].filter(([, data]) => data.toString("latin1").includes(words)).map(([path]) => path);
const requestFiles = () => [...files()!.keys()].filter((path) => path.startsWith("requests/"));

function gate() {
  let open!: () => void;
  const wait = new Promise<void>((done) => (open = done));
  let reached!: () => void;
  const arrived = new Promise<void>((done) => (reached = done));
  return { open, arrived, hold: () => (reached(), wait) };
}
// Holds back the first write that matches.
function holdWrite(match: (action: Action) => boolean) {
  const g = gate();
  let used = false;
  control.before = (action) => {
    if (used || !["write", "create"].includes(action.name) || !match(action)) return;
    used = true;
    return g.hold();
  };
  return g;
}

// The stand-in for Sign-Speak
let calls: string[] = [];
let uploads: Set<string>;
let readBack: string;
let onCall: null | ((call: string) => Promise<void> | void) = null;
const count = (call: string) => calls.filter((c) => c === call).length;

function signSpeak() {
  let n = 0;
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
  return async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    if (url === "https://clips.example/one") return new Response("a signed clip");
    const path = url.replace("https://api.sign-speak.com/v1", "");
    const id = path.split("/").at(-1)!;
    const call = `${init.method ?? "GET"} ${path.replace(/\/(file|job)-\d+$/, "")}`;
    calls.push(call);
    await onCall?.(call);
    if (call === "POST /files") { const file = `file-${++n}`; uploads.add(file); return json({ id: file, status: "processing" }, 201); }
    if (call === "GET /files") return uploads.has(id) ? json({ id, status: "ready", duration_sec: 5 }) : json({}, 404);
    if (call === "DELETE /files") return uploads.delete(id) ? json({ deleted: true }) : json({}, 404);
    if (init.method === "POST") return json({ id: `job-${++n}`, status: "queued" }, 202);
    if (path.startsWith("/sign/generations")) return json({ status: "completed", output: { url: "https://clips.example/one" } });
    return json({ status: "completed", text: readBack, segments: [] });
  };
}

type Route = (request: Request) => Promise<Response>;
async function call(route: Route, token?: string, json?: object, { method = json ? "POST" : "GET", query = "", ip = "1.1.1.1" } = {}) {
  const body = json && JSON.stringify(json);
  const headers: Record<string, string> = { host: "app.example", origin: "https://app.example", "x-real-ip": ip };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body) Object.assign(headers, { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) });
  const response = await route(new Request(`https://app.example/api${query}`, { method, headers, body }));
  const text = await response.text();
  return { status: response.status, body: (text.startsWith("{") ? JSON.parse(text) : text) as any };
}

const series = { name: "Weekly team meeting", place: "Room 4", weekdays: [2, 4], startTime: "09:00", endTime: "09:30", firstDate: "2027-01-05", lastDate: "2027-01-28" };
const request = { adult: true, agree: true, approved: true, setting: "work", timeZone: "America/Toronto", series, lines: [{ start: 0, end: 4, text: "Please book an interpreter." }] };
const make = async () => (await call(requests.POST, undefined, request)).body as { worker: string; manager: string };
const say = async (token: string, text: string, meetingIds?: string[]) => {
  const { body } = await call(reply.POST, token, { text, meetingIds });
  return body.view.events.filter((e: { type: string }) => e.type === "reply").at(-1).id as string;
};
const remove = (token: string) => call(worker.DELETE, token, undefined, { method: "DELETE" });
const sign = (token: string, id: string) => call(signed.POST, token, undefined, { method: "POST", query: `?reply=${id}` });
const check = (token: string, id: string) => call(signed.GET, token, undefined, { query: `?reply=${id}` });
const finish = async (token: string, id: string) => {
  let last = await check(token, id);
  for (let i = 0; i < 6 && ["making", "checking"].includes(last.body.state); i++) last = await check(token, id);
  return last;
};
const postClip = async (ip: string) => {
  const form = new FormData();
  form.append("adult", "true");
  form.append("agree", "true");
  form.append("clip", new Blob([Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(40)])], { type: "video/mp4" }), "clip.mp4");
  const draft = new Request("https://app.example/api", { method: "POST", body: form });
  const bytes = Buffer.from(await draft.arrayBuffer());
  const headers = { host: "app.example", origin: "https://app.example", "x-real-ip": ip, "content-type": draft.headers.get("content-type")!, "content-length": String(bytes.length) };
  return readings.POST(new Request("https://app.example/api", { method: "POST", headers, body: bytes }));
};
const sendClip = async (ip: string) => (await postClip(ip)).status;

beforeEach(() => {
  vi.stubEnv("STORE", "memory");
  vi.stubEnv("SIGN_SPEAK_API_KEY", "not-a-real-key");
  vi.stubEnv("SIGNSPEAK_VISITOR_DAILY", "50");
  vi.stubEnv("SIGNSPEAK_DAILY", "50");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-04T15:00:00Z") });
  files()?.clear();
  control.before = null;
  onCall = null;
  calls = [];
  uploads = new Set();
  readBack = "Checking with HR.";
  vi.stubGlobal("fetch", signSpeak());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("R12 nothing is saved after a request is deleted", () => {
  it("a signed reply that starts late leaves nothing behind", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    const g = gate();
    onCall = (c) => (c === "POST /sign/generations" ? g.hold() : undefined);
    const late = sign(w, id);
    await g.arrived;
    expect((await remove(w)).status).toBe(200);
    g.open();
    expect((await late).status).toBe(404);
    expect(holding("Checking with HR")).toEqual([]);
    expect(requestFiles().length).toBeLessThanOrEqual(1);
  });

  it("a read-back that starts late deletes its own upload and clip", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    await sign(w, id);
    const g = gate();
    onCall = (c) => (c === "POST /files" ? g.hold() : undefined);
    const late = check(w, id);
    await g.arrived;
    expect((await remove(w)).status).toBe(200);
    g.open();
    expect((await late).body.state).not.toBe("ready");
    expect(uploads.size).toBe(0);
    expect(holding("a signed clip")).toEqual([]);
    expect(holding("Checking with HR")).toEqual([]);
  });

  it.each([
    ["plan", (w: string, _m: string) => call(plan.POST, w, { words: "LATE WORDS" })],
    ["reply", (_w: string, m: string) => call(reply.POST, m, { text: "LATE WORDS" })],
    ["booking", (_w: string, m: string) => call(booking.POST, m, { meetingIds: ["m-2027-01-05"], provider: "LATE WORDS", humanInterpreter: true })],
    ["follow-up", (w: string, _m: string) => call(followUp.POST, w, { text: "LATE WORDS" })],
  ])("a %s that is written late leaves nothing behind", async (_what, write) => {
    const { worker: w, manager: m } = await make();
    await say(m, "Let me look into it.");
    const g = holdWrite((a) => a.data.includes("LATE WORDS"));
    const late = write(w, m);
    await g.arrived;
    expect((await remove(w)).status).toBe(200);
    g.open();
    expect((await late).status).toBe(404);
    expect(holding("LATE WORDS")).toEqual([]);
  });

  it("a reading that is dropped while it is being checked does not come back", async () => {
    readBack = "SIGNED WORDS";
    const { reading } = await (await postClip("8.8.8.8")).json();
    const g = gate();
    onCall = (c) => (c === "GET /sign/translations" ? g.hold() : undefined);
    const late = call(readings.GET, reading);
    await g.arrived;
    expect((await call(readings.DELETE, reading, undefined, { method: "DELETE" })).body).toEqual({ deleted: true, deletedAtSignSpeak: true });
    g.open();
    expect((await late).body).toMatchObject({ state: "failed", lines: [] });
    expect(holding("SIGNED WORDS")).toEqual([]);
    expect(holding("ftypisom")).toEqual([]);
    expect(uploads.size).toBe(0);
  });

  it("an entry can't slip into a number that the deletion freed", async () => {
    const { worker: w, manager: m } = await make();
    const g = holdWrite((a) => a.data.includes("LATE WORDS"));
    const late = call(reply.POST, m, { text: "LATE WORDS" });
    await g.arrived;
    await say(m, "One.");
    await say(m, "Two.");
    await remove(w);
    g.open();
    expect((await late).status).toBe(404);
    expect(holding("LATE WORDS")).toEqual([]);
  });
});

describe("R12 an interrupted deletion", () => {
  it.each([1, 2, 3])("can be tried again and finishes, with both links stopped, when removal %i fails", async (nth) => {
    const { worker: w, manager: m } = await make();
    await say(m, "PRIVATE WORDS one");
    await say(m, "PRIVATE WORDS two");
    let removals = 0;
    control.before = (a) => { if (a.name === "remove" && ++removals === nth) throw new Error("storage is away"); };
    expect((await remove(w)).status).toBe(500);
    control.before = null;
    expect((await call(worker.GET, w)).status).toBe(404);
    expect((await call(manager.GET, m)).status).toBe(404);
    expect((await call(manager.GET, m, undefined, { query: "?since=2" })).status).toBe(404);
    expect((await call(reply.POST, m, { text: "hello" })).status).toBe(404);
    expect((await remove(w)).status).toBe(200);
    expect(holding("PRIVATE WORDS")).toEqual([]);
    expect(requestFiles().length).toBeLessThanOrEqual(1);
  });

  it("still deletes the upload at Sign-Speak on the second try", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    await sign(w, id);
    await check(w, id); // uploaded, being read
    expect(uploads.size).toBe(1);
    control.before = (a) => { if (a.name === "remove") throw new Error("storage is away"); };
    expect((await remove(w)).status).toBe(500);
    control.before = null;
    expect((await remove(w)).status).toBe(200);
    expect(uploads.size).toBe(0);
  });
});

describe("R8 a decision answers one offer", () => {
  const ids = ["m-2027-01-05"];
  it("is refused when a newer offer arrived, and shows it", async () => {
    const { worker: w, manager: m } = await make();
    const captions = await say(m, "We can turn on captions instead.", ids);
    const g = holdWrite((a) => a.data.includes('"decision"'));
    const late = call(decision.POST, w, { meetingIds: ids, accept: true, text: "Captions are fine.", reply: captions });
    await g.arrived;
    const notes = await say(m, "Someone can send you notes afterwards.", ids);
    g.open();
    const { status, body } = await late;
    expect(status).toBe(409);
    expect(body.error.code).toBe("newer_offer");
    expect(body.view.meetings[0].status).toBe("your_decision");
    expect(body.view.events.some((e: { id: string }) => e.id === notes)).toBe(true);
    expect((await call(decision.POST, w, { meetingIds: ids, accept: true, text: "Notes are fine.", reply: notes })).body.meetings[0].status).toBe("agreed_other");
  });

  it("needs to say which offer it answers", async () => {
    const { worker: w, manager: m } = await make();
    await say(m, "We can turn on captions instead.", ids);
    expect((await call(decision.POST, w, { meetingIds: ids, accept: true, text: "Fine." })).status).toBe(400);
  });
});

describe("R9 follow-ups", () => {
  const followUps = async (w: string) => (await call(worker.GET, w)).body.events.filter((e: { type: string }) => e.type === "follow_up");
  const due = async () => {
    const links = await make();
    await call(plan.POST, links.worker, { afterWeekdays: 2 });
    vi.setSystemTime(new Date("2027-01-06T15:00:00Z"));
    return links;
  };

  it("records a due follow-up once when it is sent twice at the same time", async () => {
    const { worker: w } = await due();
    const both = await Promise.all([call(followUp.POST, w, {}), call(followUp.POST, w, {})]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await followUps(w)).toHaveLength(1);
  });

  it.each([
    ["planned", {}],
    ["own words", { text: "Any news?" }],
    ["own words for one meeting", { text: "Any news?", meetingIds: ["m-2027-01-12"] }],
  ])("records nothing after a stop (%s)", async (_what, body) => {
    const { worker: w } = await due();
    const g = holdWrite((a) => a.data.includes('"follow_up"'));
    const late = call(followUp.POST, w, body);
    await g.arrived;
    expect((await call(stop.POST, w, {})).status).toBe(200);
    g.open();
    expect((await late).status).toBe(409);
    expect(await followUps(w)).toHaveLength(0);
    expect((await call(followUp.POST, w, body)).status).toBe(409);
  });

  it("records nothing from the manager about a meeting the worker stopped", async () => {
    const { worker: w, manager: m } = await due();
    await call(stop.POST, w, { meetingIds: ["m-2027-01-12"] });
    expect((await call(booking.POST, m, { meetingIds: ["m-2027-01-12"], provider: "Example Agency", humanInterpreter: true })).status).toBe(409);
    expect((await call(reply.POST, m, { text: "Hello.", meetingIds: ["m-2027-01-12"] })).status).toBe(409);
    expect((await call(reply.POST, m, { text: "Hello." })).status).toBe(200);
  });

  it("a change to the plan is news for an open page", async () => {
    const { worker: w } = await make();
    const { version } = (await call(worker.GET, w)).body;
    await call(plan.POST, w, { afterWeekdays: 3 });
    const now = await call(worker.GET, w, undefined, { query: `?since=${version}` });
    expect(now.body.plan).toMatchObject({ afterWeekdays: 3 });
    expect((await call(worker.GET, w, undefined, { query: `?since=${now.body.version}` })).body).toEqual({ unchanged: true });
  });
});

describe("R6 a date in the reply", () => {
  it.each(["I'll tell you by January 8.", "I will answer by January 8."])("is suggested for the picker and promises nothing yet: %j", async (text) => {
    const { manager: m } = await make();
    const { body } = await call(reply.POST, m, { text });
    expect(body).toMatchObject({ kind: "checking", suggestedDate: "2027-01-08" });
    expect(body.view.events.some((e: { type: string }) => e.type === "promise")).toBe(false);
  });
});

describe("R17 daily limits", () => {
  it("hold when the first count is written last", async () => {
    vi.stubEnv("SIGNSPEAK_VISITOR_DAILY", "1");
    vi.stubEnv("SIGNSPEAK_DAILY", "1");
    const g = holdWrite((a) => a.path.startsWith("uses/"));
    const first = sendClip("2.2.2.2");
    await g.arrived;
    vi.setSystemTime(new Date("2027-01-04T15:00:05Z"));
    const second = await sendClip("2.2.2.2");
    g.open();
    expect([await first, second].filter((s) => s === 202).length).toBeLessThanOrEqual(1);
    expect(count("POST /files")).toBeLessThanOrEqual(1);
  });

  it("let exactly the limit through for one visitor and for everyone", async () => {
    vi.stubEnv("SIGNSPEAK_VISITOR_DAILY", "2");
    vi.stubEnv("SIGNSPEAK_DAILY", "3");
    const one = await Promise.all([1, 2, 3, 4, 5].map(() => sendClip("3.3.3.3")));
    expect(one.filter((s) => s === 202)).toHaveLength(2);
    const others = await Promise.all([4, 5, 6, 7].map((n) => sendClip(`${n}.0.0.1`)));
    expect(others.filter((s) => s === 202)).toHaveLength(1);
    expect(count("POST /files")).toBe(3);
  });
});

describe("R7 one signed version", () => {
  it("two tabs share one generation and one read-back", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    const started = await Promise.all([sign(w, id), sign(w, id)]);
    expect(started.every((r) => r.body.state === "making")).toBe(true);
    expect(count("POST /sign/generations")).toBe(1);
    await Promise.all([check(w, id), check(w, id), check(w, id)]);
    expect((await finish(w, id)).body.state).toBe("ready");
    expect(count("POST /files")).toBe(1);
    expect(count("POST /sign/translations")).toBe(1);
    expect(uploads.size).toBe(0);
  });

  it.each(["", "  ", "."])("an empty read-back holds the clip back: %j", async (text) => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    readBack = text;
    await sign(w, id);
    expect((await finish(w, id)).body.state).toBe("held");
    expect((await call(signedVideo.GET, w, undefined, { query: `?reply=${id}` })).status).toBe(404);
  });

  it("can be tried again after it failed", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    onCall = (c) => { if (c === "POST /sign/generations") throw new Error("no answer"); };
    expect((await sign(w, id)).status).toBe(502);
    onCall = null;
    expect((await sign(w, id)).body.state).toBe("making");
    expect((await finish(w, id)).body.state).toBe("ready");
  });
});

describe("R13 settings", () => {
  const at = (name: string, place: string, text: string) => call(requests.POST, undefined, { ...request, series: { ...series, name, place }, lines: [{ start: 0, end: 4, text }] });
  it("stops for a medical appointment named only in the words", async () => {
    const { status, body } = await at("Tuesday session", "Room 4", "Please book an interpreter for our chemotherapy appointment.");
    expect([status, body.error.code]).toEqual([422, "blocked_setting"]);
  });
  it("lets people who work at a hospital ask for their staff meeting", async () => {
    expect((await at("Weekly staff meeting", "City Hospital", "Please book an interpreter.")).status).toBe(201);
    expect((await at("Weekly check-in", "City Hospital", "Please book an interpreter.")).status).toBe(422);
  });
});

describe("R3 meetings that have passed", () => {
  it("refuses a request whose last meeting is over, even when the range is not", async () => {
    vi.setSystemTime(new Date("2026-12-30T15:00:00Z"));
    const over = { ...series, weekdays: [2], firstDate: "2026-12-29", lastDate: "2027-01-01" };
    expect((await call(requests.POST, undefined, { ...request, series: over })).status).toBe(400);
  });
});
