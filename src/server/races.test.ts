import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Files } from "./files.ts";

// Runs the real routes on the in-memory store, with Sign-Speak replaced by a stand-in. Any file action or call can be held back or made to fail.
type Action = { name: string; path: string; data: string };
const control = vi.hoisted(() => ({
  before: null as null | ((action: { name: string; path: string; data: string }) => Promise<void> | void),
  days: new Map<string, number | undefined>(), // how long each written file is kept
}));

vi.mock("./files.ts", async (original) => {
  const real = await original<typeof import("./files.ts")>();
  const watch = async (name: string, path: string, data: unknown = "") => control.before?.({ name, path, data: String(data) });
  return {
    ...real,
    memoryFiles: (): Files => {
      const files = real.memoryFiles();
      return {
        read: async (path, fresh) => (await watch("read", path), files.read(path, fresh)),
        write: async (path, data, days) => (control.days.set(path, days), await watch("write", path, data), files.write(path, data, days)),
        create: async (path, data, days) => (control.days.set(path, days), await watch("create", path, data), files.create(path, data, days)),
        swap: async (path, from, to, days) => (control.days.set(path, days), await watch("swap", path, to), files.swap(path, from, to, days)),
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
const cancel = await import("../app/api/manager/cancel/route.ts");
const promise = await import("../app/api/manager/promise/route.ts");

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
    if (used || !["write", "create", "swap"].includes(action.name) || !match(action)) return;
    used = true;
    return g.hold();
  };
  return g;
}

// The stand-in for Sign-Speak
let calls: string[] = [];
let uploads: Set<string>;
let readBack: string;
let fileStatus: string;
let refusals: Record<string, number[]>; // answers to give first, by call
let onCall: null | ((call: string) => Promise<void> | void) = null;
const count = (call: string) => calls.filter((c) => c === call).length;

function signSpeak() {
  let n = 0;
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
  return async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    if (url === "https://clips.example/one") return (await onCall?.("GET clip"), new Response("a signed clip"));
    const path = url.replace("https://api.sign-speak.com/v1", "");
    const id = path.split("/").at(-1)!;
    const call = `${init.method ?? "GET"} ${path.replace(/\/(file|job)-\d+$/, "")}`;
    calls.push(call);
    await onCall?.(call);
    if (refusals[call]?.length) return json({}, refusals[call].shift()!);
    if (call === "POST /files") { const file = `file-${++n}`; uploads.add(file); return json({ id: file, status: "processing" }, 201); }
    if (call === "GET /files") return uploads.has(id) ? json({ id, status: fileStatus, duration_sec: 5 }) : json({}, 404);
    if (call === "DELETE /files") return uploads.delete(id) ? json({ deleted: true }) : json({}, 404);
    if (init.method === "POST") return json({ id: `job-${++n}`, status: "queued" }, 202);
    if (path.startsWith("/sign/generations")) return json({ status: "completed", output: { url: "https://clips.example/one" } });
    return json({ status: "completed", text: readBack, segments: [] });
  };
}

type Route = (request: Request) => Promise<Response>;
type Options = { method?: string; query?: string; ip?: string; bodyWaits?: Promise<void> };
async function call(route: Route, token?: string, json?: object, { method = json ? "POST" : "GET", query = "", ip = "1.1.1.1", bodyWaits }: Options = {}) {
  const body = json && JSON.stringify(json);
  const headers: Record<string, string> = { host: "app.example", origin: "https://app.example", "x-real-ip": ip };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body) Object.assign(headers, { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) });
  const slow = bodyWaits && new ReadableStream({ async pull(to) { await bodyWaits; to.enqueue(new TextEncoder().encode(body)); to.close(); } });
  const init = { method, headers, body: slow ?? body, ...(slow && { duplex: "half" }) };
  const response = await route(new Request(`https://app.example/api${query}`, init));
  const text = await response.text();
  return { status: response.status, body: (text.startsWith("{") ? JSON.parse(text) : text) as any };
}

const series = { name: "Weekly team meeting", place: "Room 4", weekdays: [2, 4], startTime: "09:00", endTime: "09:30", firstDate: "2027-01-05", lastDate: "2027-01-28" };
const request = { adult: true, agree: true, approved: true, setting: "work", timeZone: "America/Toronto", series, lines: [{ start: 0, end: 4, text: "Please book an interpreter." }] };
const newId = () => crypto.randomUUID();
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
  fileStatus = "ready";
  refusals = {};
  control.days.clear();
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
    ["follow-up", (w: string, _m: string) => call(followUp.POST, w, { submission: newId(), text: "LATE WORDS" })],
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

  const shown = async (w: string) => {
    const [next] = (await call(worker.GET, w)).body.followUps;
    return { submission: newId(), planned: true, text: next.text, meetingIds: next.meetingIds };
  };

  it("records a message once when the same one is sent again, together or later", async () => {
    const { worker: w } = await due();
    for (const body of [await shown(w), { submission: newId(), text: "Any news?" }]) {
      const before = (await followUps(w)).length;
      const both = await Promise.all([call(followUp.POST, w, body), call(followUp.POST, w, body)]);
      expect(both.map((r) => r.status)).toEqual([200, 200]);
      await call(followUp.POST, w, { submission: newId(), text: "Something in between." });
      expect((await call(followUp.POST, w, body)).status).toBe(200);
      expect(await followUps(w)).toHaveLength(before + 2);
    }
  });

  it("records the same words again when they are a new message on another day", async () => {
    const { worker: w } = await due();
    expect((await call(followUp.POST, w, { submission: newId(), text: "Any news?" })).status).toBe(200);
    vi.setSystemTime(new Date("2027-01-08T15:00:00Z"));
    expect((await call(followUp.POST, w, { submission: newId(), text: "Any news?" })).status).toBe(200);
    expect(await followUps(w)).toHaveLength(2);
  });

  it("needs a submission id", async () => {
    const { worker: w } = await due();
    expect((await call(followUp.POST, w, { text: "Any news?" })).status).toBe(400);
  });

  it("records a planned follow-up only as the worker saw it, and shows the new one otherwise", async () => {
    const { worker: w, manager: m } = await due();
    const seen = await shown(w);
    expect(seen.meetingIds).toContain("m-2027-01-12");
    await call(booking.POST, m, { meetingIds: ["m-2027-01-12"], provider: "Example Agency", humanInterpreter: true });
    const { status, body } = await call(followUp.POST, w, seen);
    expect([status, body.error.code]).toEqual([409, "follow_up_changed"]);
    expect(body.view.followUps[0].meetingIds).not.toContain("m-2027-01-12");
    expect(await followUps(w)).toHaveLength(0);
    const again = await shown(w);
    expect((await call(followUp.POST, w, again)).status).toBe(200);
    expect(await followUps(w)).toMatchObject([{ text: again.text, meetingIds: again.meetingIds, planned: true }]);
  });

  it.each([
    ["planned", null],
    ["own words", { text: "Any news?" }],
    ["own words for one meeting", { text: "Any news?", meetingIds: ["m-2027-01-12"] }],
  ])("records nothing after a stop (%s)", async (_what, words) => {
    const { worker: w } = await due();
    const body = words ? { submission: newId(), ...words } : await shown(w);
    const g = holdWrite((a) => a.data.includes('"follow_up"'));
    const late = call(followUp.POST, w, body);
    await g.arrived;
    expect((await call(stop.POST, w, {})).status).toBe(200);
    g.open();
    expect((await late).status).toBe(409);
    expect(await followUps(w)).toHaveLength(0);
    expect((await call(followUp.POST, w, body)).status).toBe(409);
  });

  it("records only a booking from the manager about a meeting the worker stopped", async () => {
    const { worker: w, manager: m } = await due();
    const meetingIds = ["m-2027-01-12"];
    await call(stop.POST, w, { meetingIds });
    expect((await call(reply.POST, m, { text: "Hello.", meetingIds })).status).toBe(409);
    expect((await call(promise.POST, m, { answerBy: "2027-01-08", meetingIds })).status).toBe(409);
    expect((await call(reply.POST, m, { text: "Hello." })).status).toBe(200);
    expect((await call(booking.POST, m, { meetingIds, provider: "Example Agency", humanInterpreter: true })).status).toBe(200);
    const { meetings } = (await call(worker.GET, w)).body;
    expect(meetings.find((x: { id: string }) => x.id === meetingIds[0]).status).toBe("booked");
    // Booked now, and still closed to anything but the booking and its cancellation
    expect((await call(reply.POST, m, { text: "Hello.", meetingIds })).status).toBe(409);
    expect((await call(promise.POST, m, { answerBy: "2027-01-08", meetingIds })).status).toBe(409);
    expect((await call(reply.POST, m, { text: "Hello." })).status).toBe(200);
    const cancelled = await call(cancel.POST, m, { meetingIds, text: "They are ill." });
    expect([cancelled.status, cancelled.body.meetings.find((x: { id: string }) => x.id === meetingIds[0]).status]).toEqual([200, "stopped"]);
    const about = cancelled.body.events.filter((e: { meetingIds: string[] }) => e.meetingIds.includes(meetingIds[0])).map((e: { type: string }) => e.type);
    expect(about).toEqual(["request", "stopped", "booking", "booking_cancelled"]);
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
  beforeEach(() => void vi.setSystemTime(new Date("2027-01-07T15:00:00Z"))); // their own day, because a full day is remembered
  it("hold when the first count is written last", async () => {
    vi.stubEnv("SIGNSPEAK_VISITOR_DAILY", "1");
    vi.stubEnv("SIGNSPEAK_DAILY", "1");
    const g = holdWrite((a) => a.path.startsWith("uses/"));
    const first = sendClip("2.2.2.2");
    await g.arrived;
    vi.setSystemTime(new Date("2027-01-07T15:00:05Z"));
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

describe("R7 nothing goes to Sign-Speak for a deleted request", () => {
  it("a signed reply whose request is deleted while it is being counted", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    const g = holdWrite((a) => a.path.startsWith("uses/"));
    const late = sign(w, id);
    await g.arrived;
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(true);
    g.open();
    expect((await late).status).toBe(404);
    expect(count("POST /sign/generations")).toBe(0);
    expect(holding("Checking with HR")).toEqual([]);
  });

  it("a read-back whose request is deleted while the clip is being made", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    await sign(w, id);
    const g = gate();
    onCall = (c) => (c === "GET /sign/generations" ? g.hold() : undefined);
    const late = check(w, id);
    await g.arrived;
    await remove(w);
    g.open();
    expect((await late).status).toBe(404);
    expect(count("POST /files")).toBe(0);
    expect(holding("a signed clip")).toEqual([]);
  });

  it("a read-back whose request is deleted while the finished clip is downloaded", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    await sign(w, id);
    const g = gate();
    onCall = (c) => (c === "GET clip" ? g.hold() : undefined);
    const late = check(w, id);
    await g.arrived;
    await remove(w);
    g.open();
    expect((await late).status).toBe(404);
    expect(count("POST /files")).toBe(0);
  });

  it("a signed reply that starts while the deletion is halfway", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    const counting = holdWrite((a) => a.path.startsWith("uses/"));
    const late = sign(w, id);
    await counting.arrived;
    const halfway = gate();
    control.before = (a) => (a.name === "list" && a.path.startsWith("requests/") ? halfway.hold() : undefined);
    const removal = remove(w); // both links are stopped, and the files are still there
    await halfway.arrived;
    counting.open();
    expect((await late).status).toBe(404);
    halfway.open();
    expect((await removal).status).toBe(200);
    expect(count("POST /sign/generations")).toBe(0);
    expect(requestFiles().length).toBeLessThanOrEqual(1);
  });

  it("a reading of an upload whose request is deleted while the file is being prepared", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    fileStatus = "processing";
    await sign(w, id);
    await check(w, id);
    fileStatus = "ready";
    const g = gate();
    onCall = (c) => (c === "GET /files" ? g.hold() : undefined);
    const late = check(w, id);
    await g.arrived;
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(true);
    g.open();
    expect((await late).status).toBe(404);
    expect(count("POST /sign/translations")).toBe(0);
    expect(uploads.size).toBe(0);
  }, 15_000);
});

describe("R7 a second try after a deletion", () => {
  // Sign-Speak is busy at first. The request is deleted before the client tries again.
  const busy = (what: string, from: (w: string) => Promise<unknown>) => {
    refusals[what] = [429];
    let first = true;
    return async (w: string) => {
      const g = gate();
      onCall = (c) => { if (c === what && first) { first = false; return g.hold(); } };
      const late = from(w);
      await g.arrived;
      await remove(w);
      g.open();
      await late;
      expect(count(what)).toBe(1);
    };
  };
  const started = async () => {
    const { worker: w, manager: m } = await make();
    return { w, id: await say(m, "Checking with HR.") };
  };
  it("a signed reply isn't sent again", async () => {
    const { w, id } = await started();
    await busy("POST /sign/generations", () => sign(w, id))(w);
  });
  it("a clip isn't sent again", async () => {
    const { w, id } = await started();
    await sign(w, id);
    await busy("POST /files", () => check(w, id))(w);
    expect(uploads.size).toBe(0);
  });
  it("a reading isn't asked for again", async () => {
    const { w, id } = await started();
    await sign(w, id);
    await busy("POST /sign/translations", () => check(w, id))(w);
  });
});

describe("R12 the worker's own recordings", () => {
  const refuseDeletes = () => void (refusals["DELETE /files"] = Array(50).fill(403));
  const recorded = async () => {
    const { reading } = await (await postClip("8.8.8.8")).json();
    expect((await call(readings.GET, reading)).body.state).toBe("done");
    return reading as string;
  };
  it("a deletion says so when the original upload couldn't be deleted, and when it could", async () => {
    refuseDeletes();
    const approve = async () => (await call(requests.POST, await recorded(), request)).body as { worker: string };
    const [a, b] = [await approve(), await approve()];
    expect(uploads.size).toBe(2);
    expect((await remove(a.worker)).body.deletedAtSignSpeak).toBe(false);
    refusals = {};
    expect((await remove(b.worker)).body.deletedAtSignSpeak).toBe(true);
    expect(uploads.size).toBe(1); // the one the first deletion said was left. It is tidied later
  });
  it("the same for a signed answer to an offer", async () => {
    const { worker: w, manager: m } = await make();
    const offer = await say(m, "We can turn on captions instead.", ["m-2027-01-05"]);
    refuseDeletes();
    const reading = await recorded();
    expect((await call(decision.POST, w, { meetingIds: ["m-2027-01-05"], accept: true, text: "Fine.", reply: offer, reading })).status).toBe(200);
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(false);
  });
});

describe("R12 every upload is remembered or deleted", () => {
  const making = async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    await sign(w, id);
    return { w, id };
  };
  const noClips = (a: Action) => { if (a.path.endsWith("/clip") && a.name === "write") throw new Error("storage is away"); };

  it("when the clip can't be saved", async () => {
    const { w, id } = await making();
    control.before = noClips;
    expect((await check(w, id)).status).toBe(500);
    control.before = null;
    expect(uploads.size).toBe(0);
    expect((await finish(w, id)).body.state).toBe("ready");
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(true);
  });

  it.each(["nothing can be written", "only the clip fails"])("when it can't be deleted at Sign-Speak either, and %s", async (what) => {
    const { w, id } = await making();
    onCall = (c) => { if (c === "DELETE /files") throw new Error("no answer"); };
    control.before = (a) => {
      if (what === "only the clip fails") return noClips(a);
      if (count("POST /files") && ["write", "create", "swap"].includes(a.name)) throw new Error("storage is away");
    };
    expect((await check(w, id)).status).toBe(500);
    control.before = null;
    expect(uploads.size).toBe(1);
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(false);
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(false); // asking again doesn't make it true
  }, 20_000);

  it("when the reading that was sent can't be saved", async () => {
    control.before = (a) => { if (a.data.includes('"fileId"')) throw new Error("storage is away"); };
    expect(await sendClip("8.8.8.8")).toBe(500);
    expect(uploads.size).toBe(0);
  });

  it("when the request is deleted while the upload is under way", async () => {
    const { w, id } = await making();
    const g = gate();
    onCall = (c) => (c === "POST /files" ? g.hold() : undefined);
    const late = check(w, id);
    await g.arrived;
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(false); // it can't be known yet
    g.open();
    expect((await late).status).toBe(404);
    expect(uploads.size).toBe(0);
  });

  it("when a finished clip's upload can't be deleted at first", async () => {
    const { w, id } = await making();
    onCall = (c) => { if (c === "DELETE /files") throw new Error("no answer"); };
    expect((await finish(w, id)).body.state).toBe("ready");
    expect((await remove(w)).body.deletedAtSignSpeak).toBe(false);
  }, 20_000);
});

describe("R12 a private view is never given out after a deletion", () => {
  const offer = async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "PRIVATE captions instead.", ["m-2027-01-05"]);
    await call(booking.POST, m, { meetingIds: ["m-2027-01-07"], provider: "Example Agency", humanInterpreter: true });
    return { w, m, id };
  };
  const sent = newId();
  it.each<[string, (o: Awaited<ReturnType<typeof offer>>, bodyWaits: Promise<void>) => ReturnType<typeof call>]>([
    ["a decision on an older offer", ({ w }, bodyWaits) => call(decision.POST, w, { meetingIds: ["m-2027-01-05"], accept: true, text: "Fine.", reply: newId() }, { bodyWaits })],
    ["a decision", ({ w, id }, bodyWaits) => call(decision.POST, w, { meetingIds: ["m-2027-01-05"], accept: true, text: "Fine.", reply: id }, { bodyWaits })],
    ["a follow-up sent again", ({ w }, bodyWaits) => call(followUp.POST, w, { submission: sent, text: "Any news?" }, { bodyWaits })],
    ["a planned follow-up", ({ w }, bodyWaits) => call(followUp.POST, w, { submission: newId(), planned: true, text: "Old.", meetingIds: ["m-2027-01-05"] }, { bodyWaits })],
    ["a plan", ({ w }, bodyWaits) => call(plan.POST, w, { afterWeekdays: 2 }, { bodyWaits })],
    ["a stop", ({ w }, bodyWaits) => call(stop.POST, w, {}, { bodyWaits })],
    ["a reply", ({ m }, bodyWaits) => call(reply.POST, m, { text: "Hello." }, { bodyWaits })],
    ["a booking", ({ m }, bodyWaits) => call(booking.POST, m, { meetingIds: ["m-2027-01-05"], provider: "Example", humanInterpreter: true }, { bodyWaits })],
    ["a cancellation", ({ m }, bodyWaits) => call(cancel.POST, m, { meetingIds: ["m-2027-01-07"], text: "Cancelled." }, { bodyWaits })],
    ["a promise", ({ m }, bodyWaits) => call(promise.POST, m, { meetingIds: ["m-2027-01-05"], answerBy: "2027-01-05" }, { bodyWaits })],
  ])("when the words of %s arrive late", async (_what, post) => {
    const links = await offer();
    await call(followUp.POST, links.w, { submission: sent, text: "Any news?" });
    const g = gate();
    const late = post(links, g.hold());
    await new Promise((done) => setTimeout(done, 20)); // the route has read what it reads before the words arrive
    expect((await remove(links.w)).status).toBe(200);
    g.open();
    const { status, body } = await late;
    expect(status).toBe(404);
    expect(JSON.stringify(body)).not.toContain("PRIVATE");
  });

  it("when a decision is refused just after the deletion", async () => {
    const { w } = await offer();
    const { reading } = await (await postClip("8.8.8.8")).json();
    await call(readings.GET, reading);
    const g = gate();
    control.before = (a) => (a.name === "read" && a.path.startsWith("readings/") ? g.hold() : undefined);
    const late = call(decision.POST, w, { meetingIds: ["m-2027-01-05"], accept: true, text: "Fine.", reply: newId(), reading });
    await g.arrived;
    control.before = null;
    await remove(w);
    g.open();
    const { status, body } = await late;
    expect(status).toBe(404);
    expect(JSON.stringify(body)).not.toContain("PRIVATE");
  });
});

describe("R12 a signed decision", () => {
  it("isn't answered with the view when the request is deleted while the reading is cleaned up", async () => {
    const { worker: w, manager: m } = await make();
    const offer = await say(m, "PRIVATE captions instead.", ["m-2027-01-05"]);
    const { reading } = await (await postClip("8.8.8.8")).json();
    await call(readings.GET, reading);
    const g = gate();
    control.before = (a) => (a.name === "remove" && a.path.startsWith("readings/") ? g.hold() : undefined);
    const late = call(decision.POST, w, { meetingIds: ["m-2027-01-05"], accept: true, text: "Fine.", reply: offer, reading });
    await g.arrived;
    control.before = null;
    await remove(w);
    g.open();
    const { status, body } = await late;
    expect(status).toBe(404);
    expect(JSON.stringify(body)).not.toContain("PRIVATE");
  });
});

describe("R7 steps that finish out of order", () => {
  it("an older check can't undo a finished clip", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    fileStatus = "processing";
    await sign(w, id);
    await check(w, id);
    fileStatus = "ready";
    const g = gate();
    let held = false;
    onCall = (c) => { if (c === "POST /sign/translations" && !held) { held = true; return g.hold(); } };
    const older = check(w, id);
    await g.arrived;
    expect((await finish(w, id)).body.state).toBe("ready");
    g.open();
    expect((await older).body.state).toBe("ready");
    expect((await check(w, id)).body.state).toBe("ready");
    expect((await call(signedVideo.GET, w, undefined, { query: `?reply=${id}` })).status).toBe(200);
  }, 15_000);

  it("nothing starts later when the daily limit refused it", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    vi.setSystemTime(new Date("2027-01-05T15:00:00Z")); // its own day, because a full day is remembered
    vi.stubEnv("SIGNSPEAK_DAILY", "0");
    control.before = (a) => { if (a.name === "remove" && a.path.endsWith("/job")) throw new Error("storage is away"); };
    expect((await sign(w, id)).status).toBe(500);
    control.before = null;
    vi.setSystemTime(new Date("2027-01-05T15:01:01Z"));
    expect((await check(w, id)).body.state).toBe("failed");
    expect(count("POST /sign/generations")).toBe(0);
    expect((await sign(w, id)).status).toBe(429);
    expect(count("POST /sign/generations")).toBe(0);
  });

  it("a counted one that was interrupted starts once", async () => {
    const { worker: w, manager: m } = await make();
    const id = await say(m, "Checking with HR.");
    onCall = (c) => { if (c === "POST /sign/generations") control.before = (a) => { if (a.name === "swap") throw new Error("storage is away"); }; };
    expect((await sign(w, id)).status).toBe(500);
    onCall = control.before = null;
    vi.setSystemTime(new Date("2027-01-04T15:01:01Z"));
    await Promise.all([check(w, id), check(w, id)]);
    expect(count("POST /sign/generations")).toBe(2);
    expect((await finish(w, id)).body.state).toBe("ready");
  });
});

describe("R12 how long a request is kept", () => {
  it("every file of a request stays until 14 days after the last meeting", async () => {
    const { reading } = await (await postClip("8.8.8.8")).json();
    await call(readings.GET, reading);
    const { worker: w, manager: m } = (await call(requests.POST, reading, { ...request, shareVideo: true })).body;
    const id = await say(m, "Checking with HR.");
    await sign(w, id);
    expect((await finish(w, id)).body.state).toBe("ready");
    const kept = [...control.days].filter(([path]) => /^(requests|links)\//.test(path));
    expect(kept.length).toBeGreaterThanOrEqual(6);
    for (const [path, days] of kept) expect([path, days]).toEqual([path, 38]); // January 4 to February 11
  });

  it("an expired request isn't served, even when its files are still there", async () => {
    const { worker: w, manager: m } = await make();
    vi.setSystemTime(new Date("2027-02-11T20:00:00Z"));
    expect((await call(worker.GET, w)).status).toBe(200);
    const kept = new Map(files()!);
    vi.setSystemTime(new Date("2027-02-12T00:00:01Z"));
    expect((await call(worker.GET, w)).status).toBe(404);
    expect(requestFiles()).toEqual([]);
    for (const [path, data] of kept) files()!.set(path, data); // a store that removes them late
    for (const answer of [await call(worker.GET, w), await call(manager.GET, m), await call(manager.GET, m, undefined, { query: "?since=0" }), await call(reply.POST, m, { text: "Hello." })]) {
      expect(answer.status).toBe(404);
    }
  });

  it("refuses a last meeting too far ahead for that", async () => {
    const until = (lastDate: string) => call(requests.POST, undefined, { ...request, series: { ...series, weekdays: [2], firstDate: lastDate, lastDate } });
    expect((await until("2028-12-19")).status).toBe(201); // a Tuesday, 715 days ahead
    expect((await until("2028-12-26")).status).toBe(400);
  });
});

describe("R13 the words, the name and the place together", () => {
  const at = (name: string, place: string, text: string) => call(requests.POST, undefined, { ...request, series: { ...series, name, place }, lines: [{ start: 0, end: 4, text }] });
  it("stops for a person's own care, whichever part says so", async () => {
    expect((await at("Treatment planning", "City Hospital", "I need an interpreter to discuss my medication with my medical team.")).status).toBe(422);
    expect((await at("Weekly check-in", "City Hospital", "Please book an interpreter.")).status).toBe(422); // only the place says it
    expect((await at("My first appointment", "Room 4", "It is at the clinic on Main Street.")).status).toBe(422); // only both together
    expect((await at("Weekly staff meeting", "City Hospital", "Please book an interpreter for our team.")).status).toBe(201);
  });
});
