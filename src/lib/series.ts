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

const medicalPlace = "medical|doctors?|doctor's|physicians?|hospitals?|clinics?|clinical|dentists?|dental";
const blocked = [
  /\b(chemo(therapy)?|radiotherapy|radiation therapy|dialysis|physio(therapy|therapist)?|physical therapy|psychotherapy|mri|ct scan|x-?rays?|ultrasound|mammogram|colonoscopy|biopsy|blood test|prenatal|antenatal|midwife|check-?ups?|surgery|surgeons?|surgical|psychiatr\w*|oncolog\w*|cardiolog\w*|optometrist|eye exam|diagnos[ie]s|discharge|test results|urgent care|health (appointment|visit|check))\b/,
  new RegExp(`\\b(${medicalPlace})\\b.{0,40}\\b(appointment|visit|exam|consultation)\\b|\\b(appointment|visit|exam|consultation)\\b.{0,40}\\b(${medicalPlace})\\b`),
  /\b(legal|lawyers?|attorneys?|courtrooms?|courthouse|lawsuits?|deposition|parole|probation|(immigration|custody|asylum|eviction|deportation) (hearing|interview))\b/,
  /(?<!\b(tennis|basketball|squash|badminton|volleyball|food) )\bcourt\b/,
  /\b(police|arrest(ed)?|jail|prison)\b/,
  /\b(emergency|emergencies|911|999|ambulance|paramedics?)\b/,
];
// A person's own care stays blocked when it also says "team" or "staff".
const ownCare = /\b(my|our (son|daughter|child|baby)'s) ((?!(and|or|our|the|team|staff)\b)[\w-]+ ){0,2}(medications?|medicines?|meds|prescriptions?|treatments?|symptoms|diagnosis|therapy|therapist|condition|illness|pregnancy|care (team|plan)|medical (team|care|history|records?)|doctors?)\b|(?<!\bwater )\btreatment plan(s|ning)?\b/;
// "The medical team treating me". On its own "treating me" can be about anything, so it also needs a medical word.
const caresForMe = /\b(treat(s|ed|ing)?|car(es?|ed|ing) for|look(s|ed|ing)? after|operat(es?|ed|ing) on|examin(es?|ed|ing)) (me|my (son|daughter|child|baby|wife|husband|partner|mother|father|mom|dad))\b/;
const medicalWord = new RegExp(`\\b(${medicalPlace}|nurses?|patients?|medications?|medicines?|prescriptions?|symptoms)\\b`);
const atMedicalPlace = new RegExp(`\\b(${medicalPlace})\\b`);
const staffMeeting = /\b(staff|team|crew|employees?|department|all[- ]hands|stand-?up|shift)\b/;

// Medical, legal, police and emergency settings need a person, not this tool. People who work at a hospital have
// ordinary work meetings, so pass the name, place and words together.
export function isBlockedSetting(text: string): boolean {
  const words = text.replace(/[\u2018\u2019]/g, "'").toLowerCase();
  return blocked.some((setting) => setting.test(words)) || ownCare.test(words) || (caresForMe.test(words) && medicalWord.test(words)) || (atMedicalPlace.test(words) && !staffMeeting.test(words));
}
