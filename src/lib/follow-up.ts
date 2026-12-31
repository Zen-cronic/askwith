import { addDays, addWeekdays, dayAt, dayInWords, monthAndDay } from "./dates.ts";
import { isAsk, statusOf } from "./record.ts";
import type { Meeting, RecordEvent } from "./types.ts";

export type FollowUpPlan = {
  timeZone?: string; // where the meetings are, so "January 4" is the right day for the people there
  afterWeekdays?: number; // how long to wait when no date was promised
  words?: string; // the worker's own opening words
};

const about = (meetings: Meeting[], events: RecordEvent[]) => events.filter((e) => meetings.some((m) => e.meetingIds.includes(m.id)));

// One message can cover several meetings. The date and the count come from the record.
export function followUpText(meetings: Meeting[], events: RecordEvent[], plan: FollowUpPlan = {}): string {
  const asks = about(meetings, events).filter(isAsk);
  const first = asks.find((e) => e.type === "request") ?? asks[0];
  const sorted = [...meetings].sort((a, b) => a.date.localeCompare(b.date));
  const times = asks.length === 1 ? "once" : `${asks.length} times`;
  const where =
    sorted.length === 1
      ? `the meeting on ${dayInWords(sorted[0].date)}`
      : `${sorted.length} meetings, from ${dayInWords(sorted[0].date)} to ${dayInWords(sorted.at(-1)!.date)}`;
  return [
    plan.words?.trim() || "I am asking again about an ASL interpreter.",
    `This is about ${where}.`,
    `I first asked on ${monthAndDay(dayAt(first.at, plan.timeZone))}. I have asked ${times} so far.`,
    "No interpreter is confirmed yet. Is one booked?",
  ].join(" ");
}

// When to ask again about one meeting, and the words. Null when there is nothing to ask.
export function nextFollowUp(meeting: Meeting, events: RecordEvent[], today: string, plan: FollowUpPlan = {}): { due: string; text: string } | null {
  const mine = about([meeting], events);
  const last = mine.filter(isAsk).at(-1);
  if (!last || meeting.date < today) return null;
  const status = statusOf(meeting.id, events);
  if (status !== "asked" && status !== "still_asking") return null;

  const asked = dayAt(last.at, plan.timeZone);
  const promise = mine.filter((e) => e.type === "promise").at(-1);
  const due = promise && promise.answerBy >= asked ? addDays(promise.answerBy, 1) : addWeekdays(asked, plan.afterWeekdays ?? 2);
  if (due > meeting.date) return null;
  return { due, text: followUpText([meeting], events, plan) };
}
