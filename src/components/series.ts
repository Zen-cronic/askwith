import clips from "@/data/sample-clips.json";
import { listMeetings, factsMatch } from "./demo-engine";
import type { Line, Slot } from "./api";
import type { MeetingStatus, RecordEvent, Series, Setting } from "@/lib/types";

export const sampleSeries: Series = {
  name: "Team meetings",
  place: "Online",
  weekdays: [2, 4],
  firstDate: "2027-01-01",
  lastDate: "2027-01-31",
  startTime: "09:00",
  endTime: "09:30",
};

const checked = clips.map((clip) => ({
  text: clip.text,
  id: clip.id,
  readBack: clip.readBack.text,
  video: clip.video,
  shown: clip.shown && factsMatch(clip.text, clip.readBack.text).ok,
}));
export const sample = checked.find((c) => c.id === "request")!;
// The words the worker approved, at the times IRIS 5 returned.
const { segments } = clips.find((c) => c.id === "request")!.readBack;
export const sampleLines: Line[] = sample.text
  .split(/(?<=\.) /)
  .map((text, i) => ({ start: segments![i].start, end: segments![i].end, text }));
export const heldBooking = checked.find((c) => c.id === "reply-booked")!;
export const roles = {
  work: { person: "worker", recipient: "manager", name: "Work meeting", example: "Team meetings" },
  school: {
    person: "parent",
    recipient: "teacher",
    name: "School meeting",
    example: "Parent and teacher meetings",
  },
  public: {
    person: "attendee",
    recipient: "organizer",
    name: "Public meeting",
    example: "Community meetings",
  },
};

export function replyClip(text: string) {
  const normalize = (value: string) =>
    value.toLowerCase().replaceAll("’", "'").replace("we'll", "we will").trim().replace(/[.!]$/, "");
  return checked.find((c) => c.id.startsWith("reply-") && normalize(c.text) === normalize(text));
}
export const sampleReply = "We'll see what we can do";

export const labels: Record<MeetingStatus, string> = {
  asked: "Still asking",
  still_asking: "Still asking",
  booked: "Interpreter booked",
  your_decision: "Worker to decide",
  agreed_other: "Offer accepted",
  stopped: "Follow-ups stopped",
};

// Meetings still ahead with nobody booked, that the worker still wants an interpreter for.
export const isOpen = (m: Slot) =>
  !m.wentAheadWithout && ["asked", "still_asking", "your_decision"].includes(m.status);

export function dayLabel(day: string, short = false) {
  return new Date(day + "T12:00:00").toLocaleDateString(
    "en-US",
    short ? { month: "short", day: "numeric" } : { weekday: "long", month: "long", day: "numeric" },
  );
}

export function formatTime(time: string) {
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "am" : "pm"}`;
}

export function stamp(at: string, timeZone: string) {
  return new Date(at)
    .toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    })
    .replace("AM", "am")
    .replace("PM", "pm");
}

// The sample always starts before its first meeting, whenever it is opened.
export const sampleDay = "2026-12-31";

export function today(timeZone = "America/Toronto") {
  return new Date().toLocaleDateString("en-CA", { timeZone });
}

type WithoutMetadata<E> = E extends RecordEvent ? Omit<E, "id" | "at" | "meetingIds"> : never;
export type Entry = WithoutMetadata<RecordEvent>;
export function eventFor(ids: string[], entry: Entry): RecordEvent {
  return { ...entry, at: new Date().toISOString(), meetingIds: ids, id: crypto.randomUUID() };
}

export type Request = { lines: Line[]; share: boolean; series: Series; setting: Setting };
export const initialRequest: Request = {
  lines: sampleLines,
  share: true,
  series: sampleSeries,
  setting: "work",
};

export function firstEvent(request: Request): RecordEvent {
  return eventFor(
    listMeetings(request.series).map((m) => m.id),
    { type: "request", by: "worker", text: request.lines.map((l) => l.text).join(" "), signed: true },
  );
}

export function eventText(event: RecordEvent) {
  switch (event.type) {
    case "booking":
      return `Human ASL interpreter confirmed. Provider: ${event.provider}`;
    case "promise":
      return `I’ll answer by ${dayLabel(event.answerBy)}.`;
    case "stopped":
      return "Stop asking.";
    default:
      return event.text;
  }
}
