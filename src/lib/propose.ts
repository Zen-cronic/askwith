import { addDays, isDay, months, weekdayOf, weekdays } from "./dates.ts";
import { factsIn, list } from "./facts.ts";

type Proposal = { weekdays: number[]; firstDate: string; lastDate: string; label: string };

const day = "(?:sun|mon|tue|tues|wed|wednes|thu|thur|thurs|fri|sat|satur)(?:days?)?";
const month = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";

// Anything that makes it less, or more, than "these weekdays, all month".
const notSimple = new RegExp(
  [
    // A range or a choice of days
    `\\b${day}\\s*(?:[-\u2013\u2014]|to|through|thru|until|till|or)\\s*${day}\\b`,
    `\\bbetween\\s+${day}\\s+and\\s+${day}\\b`,
    // Part of a pattern
    "\\b(?:every other|alternat(?:e|es|ing)|bi-?weekly|fortnight(?:ly)?|once a month|twice a month|weeks|week of|last)\\b",
    // Part of a month
    "\\b(?:early|late|mid|middle|end|half|rest)\\b",
    `\\b(?:until|till|through|thru|by|before|after|since|from|starting|beginning)\\s+(?:in\\s+)?${month}\\b`,
    // An exception
    "\\b(?:except(?:ing)?|exclud(?:e|es|ing)|skip(?:s|ping)?|but|unless|apart from|other than|instead)\\b",
    // A day number with no month beside it, such as "Tuesday the 5"
    `\\b(?:the|${day}),?\\s+(?:the\\s+)?\\d{1,2}\\b(?!\\s*(?::|[ap]\\.?\\s?m\\b|o'?clock|to\\b|[-\u2013]))`,
    "\\bnext year\\b",
  ].join("|"),
  "i",
);

// The meeting days a signed request names, such as "every Tuesday and Thursday in January". It is only an offer:
// nothing counts until the worker chooses it. A wrong offer is worse than none, so anything unclear gives null.
// Times are never offered.
export function proposeDays(text: string, today: string): Proposal | null {
  if (!isDay(today) || notSimple.test(text)) return null;
  const facts = factsIn(text);
  if (facts.some((f) => f.type === "date" || f.type === "negation")) return null;
  const picked = [...new Set(facts.flatMap((f) => (f.type === "weekday" ? [f.weekday] : [])))].sort();
  const named = [...new Set(facts.flatMap((f) => (f.type === "month" ? [f.month] : [])))];
  if (!picked.length || named.length !== 1) return null;
  // "It may move" could be the month, so it doesn't go with a different one.
  if ([3, 5].some((m) => m !== named[0] && new RegExp(`\\b${months[m - 1]}\\b`, "i").test(text))) return null;
  // In small letters, "may" and "march" are probably verbs.
  if ([3, 5].includes(named[0]) && !/\b(?:M(?:ay|AY)|M(?:arch|ARCH)|[Mm]ar|MAR)\b/.test(text)) return null;

  const [thisYear, thisMonth] = today.split("-").map(Number);
  const year = named[0] < thisMonth ? thisYear + 1 : thisYear;
  // "The 5th" or "the first Tuesday" is one day, and another year is another January.
  const unclear = (n: string) => n.endsWith("th") || (/^(?:19|20)\d\d$/.test(n) && Number(n) !== year);
  if (facts.some((f) => f.type === "number" && unclear(f.key))) return null;

  const firstOf = (m: number) => `${m > 12 ? year + 1 : year}-${String(m > 12 ? 1 : m).padStart(2, "0")}-01`;
  const firstDate = today > firstOf(named[0]) ? today : firstOf(named[0]);
  const lastDate = addDays(firstOf(named[0] + 1), -1);
  let at = firstDate;
  while (at <= lastDate && !picked.includes(weekdayOf(at))) at = addDays(at, 1);
  if (at > lastDate) return null;
  return { weekdays: picked, firstDate, lastDate, label: `${list(picked.map((d) => `${weekdays[d]}s`))} in ${months[named[0] - 1]}` };
}
