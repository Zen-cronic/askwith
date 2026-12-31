import { isDay, months, weekdays } from "./dates.ts";
import { listMeetings } from "./series.ts";
import type { Series } from "./types.ts";

export type Fact =
  | { type: "date"; key: string; label: string; month: number; day: number; year?: number }
  | { type: "month"; key: string; label: string; month: number }
  | { type: "weekday"; key: string; label: string; weekday: number }
  | { type: "time"; key: string; label: string; minutes: number; exact: boolean } // exact is false for "at 9", which could be morning or evening
  | { type: "day" | "number" | "negation"; key: string; label: string };
type Found = Fact & { at: number };

const units = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const firsts = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

// Same words in one form: straight quotes, small letters, digits for number words.
function plain(text: string): string {
  let t = text.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/\bSat\b/g, "Saturday").replace(/\bSun\b/g, "Sunday").toLowerCase();
  t = t.replace(/\bno[- ]one\b/g, "nobody");
  t = t.replace(new RegExp(`\\b(${tens.slice(2).join("|")})(?:[- ](${units.slice(1, 10).join("|")}|${firsts.slice(1, 10).join("|")}))?\\b`, "g"), (_m, ten: string, unit?: string) => {
    const base = tens.indexOf(ten) * 10;
    if (!unit) return String(base);
    return units.includes(unit) ? String(base + units.indexOf(unit)) : ordinal(base + firsts.indexOf(unit));
  });
  t = t.replace(new RegExp(`\\b(${units.join("|")})\\b`, "g"), (w) => String(units.indexOf(w)));
  t = t.replace(new RegExp(`\\b(${firsts.slice(1).join("|")})\\b`, "g"), (w) => ordinal(firsts.indexOf(w)));
  t = t.replace(/\bthirtieth\b/g, "30th").replace(/\bhundred\b/g, "100").replace(/\bthousand\b/g, "1000");
  t = t.replace(/\bhalf past (\d{1,2})\b/g, "$1:30").replace(/\b(?:a )?quarter past (\d{1,2})\b/g, "$1:15");
  return t.replace(/\b(?:a )?quarter to (\d{1,2})\b/g, (_m, h: string) => `${Number(h) === 1 ? 12 : Number(h) - 1}:45`);
}

const month = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?";
const monthNumber = (word: string) => months.findIndex((m) => m.toLowerCase().startsWith(word.slice(0, 3))) + 1;
const half = "([ap])\\.?\\s?m\\b\\.?";
// What may come after "at 9" for the 9 to be a time and not a count.
const afterHour = "(?=\\s*(?:$|[.,;!?)\\u0000]|(?:on|for|in|to|and|or|every|each|until|till|with|this|next|sharp|today|tomorrow|but|because|so|if|we|i|the|please|when|as|is|are|will|at|by|instead)\\b))";

// Finds each date, day, time, number, "not" and "no", in the order they appear.
// "rest" is the text with every fact blanked out, so a full stop left in it really ends a sentence.
function scan(text: string): { facts: Found[]; rest: string } {
  let t = plain(text);
  const found: Found[] = [];
  const take = (pattern: string, make: (groups: string[]) => Fact | Fact[] | null) => {
    t = t.replace(new RegExp(pattern, "g"), (...args: unknown[]) => {
      const whole = args[0] as string;
      const at = args.find((a) => typeof a === "number") as number;
      const end = args.indexOf(at);
      const made = make(args.slice(0, end).map((a) => (typeof a === "string" ? a : "")));
      if (!made) return whole;
      for (const fact of [made].flat()) found.push({ ...fact, at });
      return "\u0000".repeat(whole.length);
    });
  };

  const date = (m: number, d: number, year?: string): Fact | null =>
    m < 1 || m > 12 || d < 1 || d > 31
      ? null
      : { type: "date", key: `${m}-${d}${year ? `-${Number(year)}` : ""}`, label: `${months[m - 1]} ${d}${year ? `, ${year}` : ""}`, month: m, day: d, year: year ? Number(year) : undefined };
  const time = (hour: string, minute = "", ap = ""): Fact | null => {
    let h = Number(hour);
    const min = Number(minute || 0);
    if (h > 23 || min > 59 || (ap && (h > 12 || h < 1))) return null;
    if (ap === "p" && h < 12) h += 12;
    if (ap === "a" && h === 12) h = 0;
    const shown = `${Number(hour)}${minute || !ap ? `:${String(min).padStart(2, "0")}` : ""}${ap ? ` ${ap}.m.` : ""}`;
    return { type: "time", key: String(h * 60 + min), label: shown, minutes: h * 60 + min, exact: !!ap || h > 12 || h === 0 };
  };
  const both = (a: Fact | null, b: Fact | null) => (a && b ? [a, b] : null);
  const negation = (word: string): Fact => ({ type: "negation", key: word, label: word });

  // "not" and "no"
  take("\\b(?:cannot|cant|dont|wont|isnt|arent|didnt|doesnt|hasnt|havent|wasnt|werent|couldnt|shouldnt|wouldnt)\\b|\\b[a-z]+n't\\b|\\bnot\\b", () => negation("not"));
  take("\\bnever\\b", () => negation("never"));
  take("\\b(?:no|none|nobody|nothing|neither|nor|without)\\b", () => negation("no"));

  // Dates and days
  take("\\b(\\d{4})-(\\d{2})-(\\d{2})\\b", ([, y, m, d]) => date(+m, +d, y));
  take("\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?\\b", ([, m, d, y]) => date(+m, +d, y));
  take(`\\b${month}\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])\\b(?:,?\\s+(20\\d{2})\\b)?`, ([, m, d, y]) => date(monthNumber(m), +d, y));
  take(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}(?:,?\\s+(20\\d{2})\\b)?`, ([, d, m, y]) => date(monthNumber(m), +d, y));
  const oneMonth = ([, m]: string[]): Fact => ({ type: "month", key: String(monthNumber(m)), label: months[monthNumber(m) - 1], month: monthNumber(m) });
  take("(?<=\\b(?:in|of|this|next|by|until|through|since|for|all|early|late|every)\\s)(may|march)\\b", oneMonth);
  take(`\\b(?!may\\b|march\\b)${month}`, oneMonth);
  take("\\b(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|satur)days?\\b|\\b(mon|tues?|wed|thu(?:rs?)?|fri)\\b", ([, a, b]) => {
    const weekday = weekdays.findIndex((w) => w.toLowerCase().startsWith((a || b).slice(0, 3)));
    return { type: "weekday", key: String(weekday), label: weekdays[weekday], weekday };
  });
  take("\\b(today|tonight|tomorrow|yesterday)\\b", ([, word]) => ({ type: "day", key: word, label: word }));

  // Times
  const clock = "(\\d{1,2})(?::([0-5]\\d))?";
  take(`\\b${clock}\\s*(?:-|\u2013|to|until|till|and)\\s*${clock}\\s*${half}`, ([, h1, m1, h2, m2, ap]) =>
    both(time(h1, m1, ap === "p" && Number(h1) % 12 > Number(h2) % 12 ? "a" : ap), time(h2, m2, ap)));
  take(`\\b(\\d{1,2})(?:[:.]([0-5]\\d))?\\s*${half}`, ([, h, m, ap]) => time(h, m, ap));
  take(`\\b${clock}(?:\\s*o'?clock)?\\s+(?:in the (morning|afternoon|evening)|at night)\\b`, ([, h, m, part]) => time(h, m, part === "morning" ? "a" : "p"));
  take("\\b(\\d{1,2}):([0-5]\\d)\\b", ([, h, m]) => time(h, m));
  take("\\b(\\d{1,2})\\s*o'?clock\\b", ([, h]) => time(h));
  take("(?<=\\bat )(\\d{1,2}) (15|30|45)\\b", ([, h, m]) => time(h, m));
  take(`(?<=\\b(?:from|between) )(\\d{1,2})\\s*(?:-|\u2013|to|until|till|and)\\s*(\\d{1,2})${afterHour}`, ([, a, b]) => both(time(a), time(b)));
  take(`(?<=\\bat )(\\d{1,2})${afterHour}`, ([, h]) => time(h));
  take("\\b(noon|midday|midnight)\\b", ([, word]) => time("12", "00", word === "midnight" ? "a" : "p"));
  take("(?<!\\bgood )\\b(morning|afternoon|evening|night)s?\\b", ([, word]) => ({ type: "day", key: word, label: word }));

  // Everything else that is a number
  take("(\\d+(?:[.,]\\d+)*)(st|nd|rd|th)?(%)?", ([, n, nth, percent]) => {
    const key = `${n.replace(/,(?=\d{3})/g, "")}${nth ? "th" : ""}${percent}`;
    return { type: "number", key, label: `${n}${nth}${percent}` };
  });

  return { facts: found.sort((a, b) => a.at - b.at), rest: t };
}
export const factsIn = (text: string): Fact[] => scan(text).facts;

// "Tuesday and Thursday", "Tuesday, January 5 at 9": nothing but joining words between them, so they are said together.
const together = /^\s*,?\s*(?:(?:and|or|at|on|in|the|for|from|to|through|until)\s+)*$/;

// Which days, dates or times each "not" or "no" belongs to: the nearest after it in the same part of the sentence, or
// else the nearest before it, or else in the same sentence. With some on both sides it could be either, so it is unclear.
function negationsIn(text: string): { nots: Fact[]; unclear: string[] } {
  const { facts, rest } = scan(text);
  const isWhen = (f: Fact) => ["weekday", "date", "month", "day", "time"].includes(f.type);
  const joined = facts.flatMap((f, i) => {
    const next = facts[i + 1];
    return next && isWhen(f) && isWhen(next) && together.test(rest.slice(f.at, next.at).replaceAll("\u0000", "")) ? [[f.at, next.at]] : [];
  });
  const ends = (pattern: RegExp) => [...rest.matchAll(pattern)].map((m) => m.index).filter((at) => !joined.some(([from, to]) => at > from && at < to));
  const part = (marks: number[], at: number) => marks.filter((m) => m < at).length;
  const [sentences, clauses] = [ends(/[.!?;\n]/g), ends(/[.!?;\n,]|\b(?:and|but|while|whereas|although|though)\b/g)];
  const unclear: string[] = [];
  const nots = facts.filter((f) => f.type === "negation").map((not): Fact => {
    const near = (marks: number[]) => facts.filter((f) => isWhen(f) && part(marks, f.at) === part(marks, not.at));
    const close = near(clauses).length ? near(clauses) : near(sentences);
    const [before, after] = [close.filter((f) => f.at < not.at), close.filter((f) => f.at > not.at)];
    if (before.length && after.length) unclear.push(`whether "${not.label}" goes with ${labels(before).join(", ")} or ${labels(after).join(", ")}`);
    // The nearest one, and those said together with it
    const to = after.length ? after.slice(0, 1) : before.slice(-1);
    for (let more = true; more; ) {
      const next = close.find((f) => !to.includes(f) && joined.some(([a, b]) => to.some((t) => (a === t.at && b === f.at) || (a === f.at && b === t.at))));
      if (next) to.push(next);
      more = !!next;
    }
    to.sort((a, b) => a.at - b.at);
    const key = to.map((f) => `${f.type} ${f.key}`).sort().join(", ");
    return { type: "negation", key: `${not.key} ${key}`, label: to.length ? `"${not.label}" with ${labels(to).join(", ")}` : `"${not.label}" on its own` };
  });
  return { nots, unclear };
}

// The same sentence, apart from capitals, punctuation and short forms like "isn't".
const wordsOf = (text: string) =>
  plain(text).replace(/\bcan't\b|\bcannot\b/g, "can not").replace(/\bwon't\b/g, "will not").replace(/n't\b/g, " not").replace(/[^a-z0-9:]+/g, " ").trim();

const same = (a: Fact, b?: Fact) => a.type === b?.type && a.key === b.key;

// What is in the first list and not in the second. Each fact is used up once, so losing one of two is noticed.
function without<T extends Fact>(list: T[], other: T[]): T[] {
  const left = [...other];
  return list.filter((fact) => {
    const i = left.findIndex((f) => same(f, fact));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
}

const labels = (facts: Fact[]) => facts.map((f) => f.label);

export const missingFacts = (source: string, readBack: string): string[] => labels(without(factsIn(source), factsIn(readBack)));

// Holds a signed clip back unless every date, day, time, number, "not" and "no" came back, and nothing else did.
export function factsMatch(source: string, readBack: string): { ok: boolean; missing: string[]; added: string[] } {
  const a = factsIn(source);
  const b = factsIn(readBack);
  const missing = labels(without(a, b));
  const added = labels(without(b, a));
  if (!missing.length && !added.length) {
    // "Tuesday at 9, Thursday at 10" must not pass as "Tuesday at 10, Thursday at 9".
    const several = a.some((x) => a.some((y) => x.type === y.type && x.key !== y.key));
    if (several && a.some((fact, i) => !same(fact, b[i]))) return { ok: false, missing: [`the order: ${labels(a).join(", ")}`], added: [] };
    // "Tuesday, not January 7" must not pass as "January 7, not Tuesday".
    const [said, read] = [negationsIn(source), negationsIn(readBack)];
    const moved = { missing: labels(without(said.nots, read.nots)), added: labels(without(read.nots, said.nots)) };
    // When it is unclear which day a "not" belongs to, only the same words will do.
    if (wordsOf(source) !== wordsOf(readBack)) {
      moved.missing.push(...said.unclear);
      moved.added.push(...read.unclear);
    }
    return { ok: !moved.missing.length && !moved.added.length, ...moved };
  }
  return { ok: false, missing, added };
}

export const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// Questions to ask when the signing names a day, date or time that differs from what was typed.
export function conflicts(text: string, series: Series): string[] {
  let days: string[];
  try {
    days = listMeetings(series).map((m) => m.date);
  } catch {
    return []; // the typed dates need fixing first, and their own check says so
  }
  const typedDays = list([...new Set(series.weekdays)].sort().map((d) => `${weekdays[d]}s`));
  const typedDates = `meetings from ${series.firstDate} to ${series.lastDate}`;
  const typedTimes = [minutes(series.startTime), minutes(series.endTime)];
  const questions = factsIn(text).flatMap((fact) => {
    const ask = (typed: string) => [`The signing says ${fact.label}. You typed ${typed}. Which is right?`];
    switch (fact.type) {
      case "weekday":
        return series.weekdays.includes(fact.weekday) ? [] : ask(typedDays);
      case "date":
        return days.some((d) => +d.slice(5, 7) === fact.month && +d.slice(8) === fact.day && (!fact.year || +d.slice(0, 4) === fact.year)) ? [] : ask(typedDates);
      case "month":
        return days.some((d) => +d.slice(5, 7) === fact.month) ? [] : ask(typedDates);
      case "time":
        return typedTimes.some((m) => m === fact.minutes || (!fact.exact && m === (fact.minutes + 720) % 1440)) ? [] : ask(`${series.startTime} to ${series.endTime}`);
      default:
        return [];
    }
  });
  return [...new Set(questions)];
}

// A date the manager wrote, to fill in the date picker for them. It only counts once they confirm it.
export function dateInReply(text: string, today: string): string | undefined {
  for (const fact of factsIn(text)) {
    if (fact.type !== "date") continue;
    const on = (year: number) => `${year}-${String(fact.month).padStart(2, "0")}-${String(fact.day).padStart(2, "0")}`;
    const year = Number(today.slice(0, 4));
    const day = fact.year ? on(fact.year) : on(year) >= today ? on(year) : on(year + 1);
    if (isDay(day) && day >= today) return day;
  }
}
