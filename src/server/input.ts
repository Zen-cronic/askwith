import { isDay } from "../lib/dates.ts";
import { listMeetings } from "../lib/series.ts";
import type { Meeting, Series } from "../lib/types.ts";
import { Problem } from "./http.ts";
import type { Line } from "./store.ts";

const bad = (message: string) => new Problem(400, "check_input", message);

// Plain text of a sensible length, without control characters.
export function text(value: unknown, name: string, most: number): string {
  if (typeof value !== "string") throw bad(`${name} is missing.`);
  const clean = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "").trim();
  if (!clean) throw bad(`${name} is empty.`);
  if ([...clean].length > most) throw bad(`${name} is longer than ${most} characters.`);
  return clean;
}

export function mustBeTrue(value: unknown, message: string) {
  if (value !== true && value !== "true") throw bad(message);
}

export function yesOrNo(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw bad(`${name} must be yes or no.`);
  return value;
}

export function seriesOf(value: unknown): { series: Series; meetings: Meeting[] } {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  if (!Array.isArray(v.weekdays) || v.weekdays.length > 7) throw bad("Pick at least one day of the week.");
  const series: Series = {
    name: text(v.name, "The meeting name", 120),
    place: text(v.place, "The place", 120),
    weekdays: v.weekdays as number[],
    startTime: String(v.startTime),
    endTime: String(v.endTime),
    firstDate: String(v.firstDate),
    lastDate: String(v.lastDate),
  };
  try {
    return { series, meetings: listMeetings(series) };
  } catch (error) {
    throw bad((error as Error).message);
  }
}

export function linesOf(value: unknown): Line[] {
  if (!Array.isArray(value) || !value.length || value.length > 40) throw bad("The request needs between 1 and 40 lines.");
  let last = 0;
  const lines = value.map((v: Record<string, unknown> | null) => {
    const start = Number(v?.start ?? 0);
    const end = Number(v?.end ?? 0);
    if (!(start >= last && end >= start && end <= 120)) throw bad("The caption times are not in order.");
    last = start;
    return { start, end, text: text(v?.text, "A line", 500) };
  });
  if (lines.reduce((sum, l) => sum + l.text.length, 0) > 2000) throw bad("The request is longer than 2000 characters.");
  return lines;
}

// The meetings a message is about. With none given, uses the ones passed as a default.
export function meetingIds(value: unknown, meetings: Meeting[], otherwise?: Meeting[]): string[] {
  if (value === undefined && otherwise) {
    if (!otherwise.length) throw bad("There is no meeting left to answer about.");
    return otherwise.map((m) => m.id);
  }
  if (!Array.isArray(value) || !value.length || value.length > meetings.length) throw bad("Pick at least one meeting.");
  const known = new Set(meetings.map((m) => m.id));
  if (value.some((id) => !known.has(id))) throw bad("One of the meetings is not in this request.");
  return [...new Set(value as string[])];
}

export function day(value: unknown, name: string): string {
  if (!isDay(value)) throw bad(`${name} is not a date on the calendar.`);
  return value;
}
