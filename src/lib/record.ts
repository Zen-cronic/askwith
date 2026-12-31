import { dayAt, dayInWords } from "./dates.ts";
import type { Counts, Meeting, MeetingStatus, RecordEvent } from "./types.ts";

// Only a booking event, sent from the confirmation form, can make a meeting booked. Words never do.
export function statusOf(meetingId: string, events: RecordEvent[]): MeetingStatus {
  let status: Exclude<MeetingStatus, "booked" | "stopped"> = "asked";
  let booked = false;
  let stopped = false;
  for (const event of events) {
    if (!event.meetingIds.includes(meetingId)) continue;
    switch (event.type) {
      case "booking":
        if (event.humanInterpreter === true && event.provider.trim()) booked = true;
        break;
      case "booking_cancelled":
        if (booked) status = "still_asking";
        booked = false;
        break;
      case "stopped":
        stopped = true;
        break;
      case "decision":
        status = event.accept ? "agreed_other" : "still_asking";
        break;
      case "reply":
        if (event.reading.kind === "other_offer") status = "your_decision";
        else if (status === "asked") status = "still_asking";
        break;
      case "question":
      case "promise":
      case "follow_up":
        if (status === "asked") status = "still_asking";
        break;
    }
  }
  return booked ? "booked" : stopped ? "stopped" : status;
}

// Once the worker stops asking about a meeting it stays closed, also when an interpreter is booked for it later.
export const hasStopped = (meetingId: string, events: RecordEvent[]) => events.some((e) => e.type === "stopped" && e.meetingIds.includes(meetingId));

// The meeting date is over and nobody was booked. It still counts as without one.
export const wentAheadWithout = (meeting: Meeting, events: RecordEvent[], today: string) =>
  meeting.date < today && statusOf(meeting.id, events) !== "booked";

// One booking can cover several meetings only while every one of them is still ahead, without an interpreter, and wanted.
// One meeting on its own can always be booked, also when the worker stopped asking about it.
export function canBookTogether(ids: string[], meetings: Meeting[], events: RecordEvent[], today: string): boolean {
  if (ids.length === 1) return true;
  return ids.length > 0 && ids.every((id) => {
    const meeting = meetings.find((m) => m.id === id);
    return !!meeting && meeting.date >= today && ["asked", "still_asking", "your_decision"].includes(statusOf(id, events));
  });
}

export const isAsk = (event: RecordEvent) => event.type === "request" || event.type === "question" || event.type === "follow_up";

export function countsOf(meetings: Meeting[], events: RecordEvent[]): Counts {
  const ids = new Set(meetings.map((m) => m.id));
  const about = events.filter((e) => e.meetingIds.some((id) => ids.has(id)));
  const status = meetings.map((m) => statusOf(m.id, events));
  return {
    booked: status.filter((s) => s === "booked").length,
    without: status.filter((s) => s !== "booked").length, // also when the worker accepted something else
    timesAsked: about.filter(isAsk).length,
    messagesSaved: about.filter((e) => e.type === "question" || (e.type === "follow_up" && e.planned)).length,
  };
}

const writers = { worker: "Worker", manager: "Manager", app: "Still Asking (app)" };
const names: Record<RecordEvent["type"], string> = {
  request: "Request",
  reply: "Reply",
  question: "Question",
  booking: "Interpreter confirmed",
  booking_cancelled: "Booking cancelled",
  promise: "Date promised for an answer",
  decision: "Decision on the offer",
  follow_up: "Asked again",
  stopped: "Stopped asking",
};

function details(event: RecordEvent): string {
  switch (event.type) {
    case "request":
      return event.signed ? "Signed in ASL. The worker approved this English." : "Typed.";
    case "booking":
      return `A human ASL interpreter, provided by: ${event.provider}`;
    case "promise":
      return `Will answer by ${dayInWords(event.answerBy)} (${event.answerBy})`;
    case "decision":
      return `${event.accept ? "Accepted for these meetings" : "Turned down, keep asking"}. ${event.signed ? "Signed in ASL." : "Typed."}`;
    case "follow_up":
      return event.planned ? "From the plan the worker approved." : "Written by the worker.";
    default:
      return "";
  }
}

// Quotes every cell. A leading apostrophe stops a spreadsheet from running the text as a formula.
const cell = (text: string) => `"${(/^\s*[=+\-@＝＋－＠]|^[\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;

export function recordAsCsv(meetings: Meeting[], events: RecordEvent[], timeZone = "UTC"): string {
  const dates = new Map(meetings.map((m) => [m.id, m.date]));
  const time = (at: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
  const rows = events.map((event) => [
    `${dayAt(event.at, timeZone)} ${time(event.at)}`,
    writers[event.by],
    names[event.type],
    event.meetingIds.map((id) => dates.get(id) ?? "another meeting").join("; "),
    "text" in event ? event.text : "",
    details(event),
  ]);
  const heading = [`When (${timeZone})`, "Who wrote it", "What it is", "Meeting dates", "Exact words", "Details"];
  return [heading, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
