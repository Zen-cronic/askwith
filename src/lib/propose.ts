import { addDays, isDay, months, weekdayOf, weekdays } from "./dates.ts";
import { factsIn, list } from "./facts.ts";

type Proposal = { weekdays: number[]; firstDate: string; lastDate: string; label: string };

const day = "(?:(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|satur)days?|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\\b";
const month = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";

// Days said together: "Tuesday and Thursday", "Mondays, Wednesdays and Fridays", "every Tuesday and every Thursday".
const dayList = new RegExp(`\\b${day}(?:\\.?(?:,| and\\b|, and\\b| &) (?:(?:every|each|on) )?${day})*`, "gi");

// The one list of days that repeats: after "every" or "each", in the plural, right beside the month,
// or after "on" in the same sentence as the month. "Please reply on Friday" is not a meeting day.
function repeatingDays(text: string): string[] {
  const lists = [...text.matchAll(dayList)];
  if (lists.length !== 1) return []; // none, or a day somewhere else, such as "reply by Friday"
  const [found] = lists;
  const days = found[0].match(new RegExp(`\\b${day}`, "gi")) ?? [];
  const before = text.slice(0, found.index);
  const after = text.slice(found.index + found[0].length);
  const repeats =
    /\b(?:every|each) $/i.test(before) ||
    (/\bon $/i.test(before) && new RegExp(`\\b${month}\\b`, "i").test(before.split(/[.!?] /).at(-1) + after.split(/[.!?] /)[0])) ||
    days.every((d) => /days$/i.test(d)) ||
    new RegExp(`^[.,]? (?:in )?${month}\\b`, "i").test(after) ||
    new RegExp(`\\b${month}[.,:]? $`, "i").test(before);
  return repeats ? days : [];
}

// Words that make even repeating days less than all month.
const notAllMonth = new RegExp(
  [
    // Only some of them
    "\\b(?:every other|alternat(?:e|es|ing)|bi-?weekly|fortnight(?:ly)?|weeks|week of|last|once|twice|thrice|times|(?:one|1) time)\\b",
    `\\b(?:some|few|several|most|many|certain|only|of|a|any|this|next|\\d+|one|two|three|four|five) ${day}`,
    `\\b(?:by|before|after|between|until|till|since|from|starting) ${day}`,
    // Part of the month
    "\\b(?:early|late|mid|middle|end|half|rest)\\b",
    `\\b(?:until|till|through|thru|by|before|after|since|from|starting|beginning) (?:in )?${month}\\b`,
    // An exception
    "\\b(?:except(?:ing)?|exclud(?:e|es|ing)|skip(?:s|ping)?|but|unless|apart from|other than|instead)\\b",
    // A day number with no month beside it, such as "Tuesday the 5"
    `\\b(?:the|${day}),? (?:the )?\\d{1,2}\\b(?! ?(?::|[ap]\\.? ?m\\b|o'?clock|to\\b|[-\u2013]))`,
    "\\bnext year\\b",
  ].join("|"),
  "i",
);

// The meeting days a signed request names, such as "every Tuesday and Thursday in January". It is only an offer:
// nothing counts until the worker chooses it. A wrong offer is worse than none, so anything unclear gives null.
// Times are never offered.
export function proposeDays(signed: string, today: string): Proposal | null {
  const text = signed.replace(/\s+/g, " ").trim();
  if (!isDay(today) || notAllMonth.test(text)) return null;
  const facts = factsIn(text);
  if (facts.some((f) => f.type === "date" || f.type === "negation")) return null;
  const said = facts.flatMap((f) => (f.type === "weekday" ? [f.weekday] : []));
  if (said.length !== repeatingDays(text).length) return null;
  const picked = [...new Set(said)].sort();
  const named = [...new Set(facts.flatMap((f) => (f.type === "month" ? [f.month] : [])))];
  if (!picked.length || named.length !== 1) return null;
  // "It may move" could be the month, so it doesn't go with a different one.
  if ([3, 5].some((m) => m !== named[0] && new RegExp(`\\b${months[m - 1]}\\b`, "i").test(text))) return null;
  // In small letters, "may" and "march" are probably verbs.
  if ([3, 5].includes(named[0]) && !/\b(?:M(?:ay|AY)|M(?:arch|ARCH)|[Mm]ar|MAR)\b/.test(text)) return null;

  const [thisYear, thisMonth] = today.split("-").map(Number);
  const year = named[0] < thisMonth ? thisYear + 1 : thisYear;
  // "The 5th" or "the first Tuesday" is one day, and another year is another January.
  if (facts.some((f) => f.type === "number" && f.key.endsWith("th"))) return null;
  if (text.match(/\b\d{4}\b/g)?.some((n) => Number(n) !== year)) return null;

  const firstOf = (m: number) => `${m > 12 ? year + 1 : year}-${String(m > 12 ? 1 : m).padStart(2, "0")}-01`;
  const firstDate = today > firstOf(named[0]) ? today : firstOf(named[0]);
  const lastDate = addDays(firstOf(named[0] + 1), -1);
  let at = firstDate;
  while (at <= lastDate && !picked.includes(weekdayOf(at))) at = addDays(at, 1);
  if (at > lastDate) return null;
  return { weekdays: picked, firstDate, lastDate, label: `${list(picked.map((d) => `${weekdays[d]}s`))} in ${months[named[0] - 1]}` };
}
