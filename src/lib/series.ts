import { addDays, isDay, isTime, weekdayOf } from "./dates.ts";
import type { Meeting, Series } from "./types.ts";

export const mostMeetings = 60;

// Turns "every Tuesday from January 5 to January 26" into dated meetings, first and last day included.
export function listMeetings(series: Series): Meeting[] {
  const { firstDate, lastDate, startTime, endTime } = series;
  if (!isDay(firstDate)) throw new Error("Pick a first date that is on the calendar.");
  if (!isDay(lastDate)) throw new Error("Pick a last date that is on the calendar.");
  if (lastDate < firstDate) throw new Error("The last date is before the first date.");
  if (!isTime(startTime) || !isTime(endTime)) throw new Error("Pick a start time and an end time.");
  if (endTime <= startTime) throw new Error("The end time must be after the start time.");
  if (!series.weekdays.length) throw new Error("Pick at least one day of the week.");
  if (series.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new Error("One of the days of the week is not a real day.");

  const picked = new Set(series.weekdays);
  const list: Meeting[] = [];
  for (let day = firstDate; day <= lastDate; day = addDays(day, 1)) {
    if (!picked.has(weekdayOf(day))) continue;
    if (list.length === mostMeetings) throw new Error(`That is more than ${mostMeetings} meetings. Pick an earlier last date.`);
    list.push({ id: `m-${day}`, date: day, startTime, endTime });
  }
  if (!list.length) throw new Error("None of the days you picked fall between those dates.");
  return list;
}

const blocked = [
  /\b(medical|doctors?|physicians?|hospitals?|clinics?|clinical|surgery|surgeons?|surgical|dentists?|dental|psychiatr\w*|diagnos[ie]s|urgent care|health (appointment|visit|check))\b/,
  /\b(legal|lawyers?|attorneys?|courtrooms?|courthouse|lawsuits?|deposition|parole|probation|(immigration|custody|asylum|eviction|deportation) (hearing|interview))\b/,
  /(?<!\b(tennis|basketball|squash|badminton|volleyball|food) )\bcourt\b/,
  /\b(police|arrest(ed)?|jail|prison)\b/,
  /\b(emergency|emergencies|911|999|ambulance|paramedics?)\b/,
];

// Medical, legal, police and emergency settings need a person, not this tool.
export const isBlockedSetting = (text: string) => blocked.some((words) => words.test(text.toLowerCase()));
