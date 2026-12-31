import { dayAt } from "@/lib/dates";
import { followUpText, nextFollowUp } from "@/lib/follow-up";
import { countsOf, statusOf, wentAheadWithout } from "@/lib/record";
import type { Meeting, RecordEvent } from "@/lib/types";
import { signedView } from "./clips";
import { Problem, switches } from "./http";
import { store, type Loaded, type StoredRequest } from "./store";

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
    signedReplies: Object.fromEntries(all.signed.map((job) => [job.id.split("/").at(-1), signedView(job)])),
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

// Adds to the record, then gives back the newest state. It is read again only when something else arrived at the same time.
export async function add(all: Loaded, ...more: RecordEvent[]): Promise<Loaded> {
  if (all.version >= mostEntries) throw new Problem(429, "record_full", "This request has reached its limit of entries.");
  const version = await store().append(all.saved.id, all.version, more);
  if (version === all.version + 1) return { ...all, version, events: [...all.events, ...more] };
  const now = await store().load(all.saved.id);
  if (!now) throw new Problem(404, "no_such_link", "This link doesn't work. It may have been deleted.");
  return now;
}
