import { randomUUID } from "node:crypto";
import { dayAt } from "../lib/dates.ts";
import { followUpText, nextFollowUp } from "../lib/follow-up.ts";
import { countsOf, hasStopped, statusOf, wentAheadWithout } from "../lib/record.ts";
import type { Meeting, RecordEvent } from "../lib/types.ts";
import { signedView } from "./clips.ts";
import { gone, Problem, stillThere, switches } from "./http.ts";
import { store, type Entry, type Loaded, type StoredRequest } from "./store.ts";

export const sampleVideo = "/samples/request.mp4";
export const todayFor = (saved: StoredRequest) => dayAt(new Date().toISOString(), saved.timeZone);

const board = (saved: StoredRequest, events: RecordEvent[]) =>
  saved.meetings.map((m) => ({ ...m, status: statusOf(m.id, events), wentAheadWithout: wentAheadWithout(m, events, todayFor(saved)) }));

// Meetings still ahead that have no interpreter and that the worker still wants one for.
export const openMeetings = (saved: StoredRequest, events: RecordEvent[]): Meeting[] =>
  saved.meetings.filter((m) => m.date >= todayFor(saved) && !["booked", "agreed_other", "stopped"].includes(statusOf(m.id, events)));

// Follow-ups that are due go together in one message. Later ones are grouped by their date.
export function followUps({ saved, events, plan: approved }: Loaded) {
  if (!approved) return [];
  const today = todayFor(saved);
  const plan = { ...approved, timeZone: saved.timeZone };
  const groups = new Map<string, Meeting[]>();
  for (const m of saved.meetings) {
    const next = nextFollowUp(m, events, today, plan);
    if (!next) continue;
    const due = next.due < today ? today : next.due;
    groups.set(due, [...(groups.get(due) ?? []), m]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([due, meetings]) => ({
    due,
    ready: due <= today,
    meetingIds: meetings.map((m) => m.id),
    text: followUpText(meetings, events, plan),
  }));
}

export function workerView(all: Loaded) {
  const { saved, events } = all;
  return {
    version: all.version,
    setting: saved.setting,
    series: saved.series,
    timeZone: saved.timeZone,
    today: todayFor(saved),
    meetings: board(saved, events),
    counts: countsOf(saved.meetings, events),
    request: { lines: saved.lines, video: saved.video === "sample" ? sampleVideo : null, videoShared: saved.video !== "none" },
    plan: all.plan ?? null,
    followUps: followUps(all),
    signedReplies: Object.fromEntries(all.signed.map((job) => [job.id.split("/").at(-2), signedView(job)])), // the newest try comes last
    events,
  };
}

// Names each field the manager may see. Anything new stays hidden until it is added here.
export function managerView({ saved, events, version }: Loaded) {
  const shown = events.map((e) => ({
    id: e.id,
    at: e.at,
    type: e.type,
    by: e.by,
    meetingIds: e.meetingIds,
    ...("text" in e && { text: e.text }),
    ...("provider" in e && { provider: e.provider }),
    ...("answerBy" in e && { answerBy: e.answerBy }),
    ...("accept" in e && { accept: e.accept }),
  }));
  const { booked, without } = countsOf(saved.meetings, events);
  const shared = saved.video !== "none";
  return {
    version,
    setting: saved.setting,
    series: saved.series,
    timeZone: saved.timeZone,
    today: todayFor(saved),
    meetings: board(saved, events),
    counts: { booked, without },
    request: {
      text: saved.lines.map((l) => l.text).join(" "),
      video: saved.video === "sample" ? sampleVideo : shared ? "/api/manager/video" : null,
      captions: shared && switches().captions ? saved.lines : [],
    },
    events: shown,
  };
}

const mostEntries = 400;

// The one way to change a request. "decide" checks the current state and says what to add, or throws a Problem.
// If anything arrived in between, it decides again on the new state. So a check still holds at the moment of writing.
export async function change(id: string, all: Loaded, decide: (all: Loaded) => Entry | null): Promise<Loaded> {
  for (let tries = 0; tries < 20; tries++) {
    let entry: Entry | null = null;
    let problem: unknown;
    try {
      entry = decide(all);
    } catch (error) {
      problem = error;
    }
    if (!entry) {
      await stillThere(id); // a refusal can carry the view, so it isn't given out after a deletion either
      if (problem) throw problem;
      return all;
    }
    if (all.version >= mostEntries) throw new Problem(429, "record_full", "This request has reached its limit of entries.");
    const result = await store().append(all.saved, all.version + 1, entry);
    if (result === "gone") throw gone();
    if (result === "saved") return { ...all, version: all.version + 1, events: [...all.events, ...(entry.events ?? [])], plan: entry.plan ?? all.plan };
    const now = await store().load(id);
    if (!now) throw gone();
    all = now;
  }
  throw new Problem(409, "busy", "Many changes arrived at once. Please try again.");
}

// The worker stopped asking about these, so nothing but a booking or its cancellation is recorded for them.
export function refuseStopped({ events }: Loaded, ids: string[]) {
  if (ids.some((id) => hasStopped(id, events))) throw new Problem(409, "stopped", "The person who asked has stopped asking about this meeting.");
}

export const stamp = (meetingIds: string[]) => ({ id: randomUUID(), at: new Date().toISOString(), meetingIds });
