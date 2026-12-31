import { describe, expect, it } from "vitest";
import { conflicts, factsMatch, missingFacts } from "../src/lib/facts.ts";
import { series } from "./helpers.ts";

describe("R7 facts missing from the read-back", () => {
  it("R7: finds nothing when the read-back is the same", () => {
    const text = "The interpreter is not booked for January 5 at 9:00. We need two.";
    expect(missingFacts(text, text)).toEqual([]);
  });

  it.each([
    ["The meeting is at 9:00.", "The meeting is at 9 a.m."],
    ["The meeting is at 9 a.m.", "The meeting is at 9:00."],
    ["The meeting is at 9am.", "The meeting is at 9:00 AM."],
    ["The meeting is at 2:30 pm.", "The meeting is at 2:30 p.m."],
    ["It is booked for January 5.", "It is booked for Jan 5th."],
    ["It is booked for Jan 5th.", "It is booked for January 5."],
    ["We need two interpreters.", "We need 2 interpreters."],
    ["We need 2 interpreters.", "We need two interpreters."],
    ["It is NOT booked.", "it is not booked"],
  ])("R7: accepts equal forms: %j and %j", (source, readBack) => {
    expect(missingFacts(source, readBack)).toEqual([]);
  });

  it.each([
    ["The meeting is at 14:00.", "The meeting is at 2 p.m."],
    ["It is booked for January 5.", "It is booked for 5 January."],
    ["It is not booked.", "It isn't booked."],
    ["We can't do that day.", "We cannot do that day."],
  ])("R7 DERIVED: accepts equal forms: %j and %j", (source, readBack) => {
    expect(missingFacts(source, readBack)).toEqual([]);
  });

  it.each<[string, string, string, RegExp]>([
    ["a lost date", "It is booked for January 5.", "It is booked.", /jan/i],
    ["a changed day", "It is booked for January 5.", "It is booked for January 6.", /jan/i],
    ["a changed month", "It is booked for January 5.", "It is booked for June 5.", /jan/i],
    ["a lost time", "We meet at 9:00.", "We meet.", /9/],
    ["a changed time", "We meet at 9:00.", "We meet at 9:30.", /9/],
    ["morning turned into evening", "We meet at 9 a.m.", "We meet at 9 p.m.", /9/],
    ["a lost number", "We need two interpreters.", "We need interpreters.", /two|2/i],
    ["a changed number", "We need two interpreters.", "We need three interpreters.", /two|2/i],
    ["a lost not", "The interpreter is not booked.", "The interpreter is booked.", /not/i],
  ])("R7: reports %s", (_what, source, readBack, named) => {
    const missing = missingFacts(source, readBack);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toMatch(named);
  });

  it("R7: reports each lost fact", () => {
    const missing = missingFacts("It is not booked for January 5 at 9:00.", "It is booked.").join(" | ");
    expect(missing).toMatch(/not/i);
    expect(missing).toMatch(/jan/i);
    expect(missing).toMatch(/9/);
  });

  it("R7: a day number does not stand in for a lost time", () => {
    expect(missingFacts("We meet January 5 at 5:00.", "We meet January 5.")).toHaveLength(1);
  });

  it("R7: the word notes does not stand in for not", () => {
    expect(missingFacts("It is not booked.", "Notes: it is booked.")).toHaveLength(1);
    expect(missingFacts("Someone will take notes.", "Someone will write things down.")).toEqual([]);
  });

  it("R7 DERIVED: a changed weekday is a changed date", () => {
    expect(missingFacts("The interpreter comes on Tuesday.", "The interpreter comes on Thursday.")).not.toHaveLength(0);
  });

  it("R7 DERIVED: an empty read-back has lost everything, and an empty source loses nothing", () => {
    expect(missingFacts("It is not booked.", "")).toHaveLength(1);
    expect(missingFacts("", "We meet at 9:00.")).toEqual([]);
  });

  it("R7: other words may differ", () => {
    expect(missingFacts("Thanks, I will ask HR.", "Thank you. I will check with human resources.")).toEqual([]);
  });
});

describe("R7 what a not or a no belongs to", () => {
  it.each([
    ["from a date to a weekday", "Booked for Tuesday, not January 7", "Booked for January 7, not Tuesday"],
    ["from a weekday to a date", "Not Tuesday. January 7 is fine.", "Tuesday is fine. Not January 7."],
    ["to another weekday", "It is booked for Tuesday, not Thursday.", "It is booked for Thursday, not Tuesday."],
    ["to another date", "It is booked for January 5, not January 12.", "It is booked for January 12, not January 5."],
    ["to another time", "We meet at 9:00, not 10:00.", "We meet at 10:00, not 9:00."],
    ["from a time to a date", "January 5 is fine, but not 9:00.", "9:00 is fine, but not January 5."],
    ["to another sentence", "The interpreter is not booked for Tuesday. Thursday is booked.", "The interpreter is booked for Tuesday. Thursday is not booked."],
    ["inside a short form", "Tuesday isn't booked. Thursday is booked.", "Tuesday is booked. Thursday isn't booked."],
    ["as a no, to another weekday", "There is no interpreter on Tuesday, but there is one on Thursday.", "There is an interpreter on Tuesday, but there is no one on Thursday."],
    ["as a no, to another date", "No interpreter on January 5. We have one on January 12.", "We have one on January 5. No interpreter on January 12."],
    ["as a no, to another time", "No meeting at 9:00. We meet at 10:00.", "We meet at 9:00. No meeting at 10:00."],
  ])("R7: holds the clip when it moves %s", (_what, source, readBack) => {
    const result = factsMatch(source, readBack);
    expect(result.ok).toBe(false);
    // The page has to say why, so something must be named.
    expect(result.missing.length + result.added.length).toBeGreaterThan(0);
  });

  it.each([
    ["The interpreter is not booked.", "The interpreter isn't booked."],
    ["The interpreter is not booked for January 5.", "The interpreter isn't booked for Jan 5th."],
    ["Booked for Tuesday, not January 7", "It's booked for Tuesday, not on January 7th."],
    ["It is booked for Tuesday, not Thursday.", "It has been booked for Tuesday and not for Thursday."],
    ["We can't book Tuesday, but we can book Thursday.", "We cannot book Tuesday, but we can book Thursday."],
    ["There is no interpreter on Tuesday.", "There's no interpreter for Tuesday."],
    ["No meeting at 9:00. We meet at 10:00.", "No meeting at 9 a.m. We will meet at 10 a.m."],
    ["It is not booked yet. I will answer by January 8.", "It isn't booked yet. I'll answer by Jan 8."],
    ["No, Tuesday is not booked.", "No, Tuesday isn't booked."],
  ])("R7: still shows the clip for a rewording: %j read as %j", (source, readBack) => {
    expect(factsMatch(source, readBack)).toEqual({ ok: true, missing: [], added: [] });
  });

  it.each([
    ["while", "Tuesday is not booked while Thursday is.", "Tuesday is booked, not Thursday."],
    ["while, the other way round", "Tuesday is booked while Thursday is not.", "Tuesday is not booked while Thursday is."],
    ["while at the start", "While Tuesday is booked, Thursday is not.", "While Tuesday is not booked, Thursday is."],
    ["but", "Tuesday is not booked but Thursday is.", "Tuesday is booked but Thursday is not."],
    ["and", "Tuesday is not booked and Thursday is.", "Tuesday is booked and Thursday is not."],
    ["and, with a short form", "Tuesday isn't booked and Thursday is.", "Tuesday is booked and Thursday isn't."],
    ["a comma", "Tuesday is not booked, Thursday is.", "Tuesday is booked, Thursday is not."],
    ["while, between dates", "January 5 is not booked while January 12 is.", "January 5 is booked while January 12 is not."],
    ["and, as a no", "There is no interpreter on Tuesday and there is one on Thursday.", "There is one on Tuesday and there is no interpreter on Thursday."],
  ])("R7: holds the clip when a not moves between two days joined by %s", (_joined, source, readBack) => {
    const result = factsMatch(source, readBack);
    expect(result.ok).toBe(false);
    expect(result.missing.length + result.added.length).toBeGreaterThan(0);
  });

  it.each([
    ["Tuesday is not booked while Thursday is.", "Tuesday isn't booked while Thursday is."],
    ["Tuesday is not booked while Thursday is.", "Tuesday is not booked, but Thursday is."],
    ["Tuesday is not booked but Thursday is.", "Tuesday isn't booked, and Thursday is."],
    ["Tuesday is booked and Thursday is not.", "Tuesday is booked, but Thursday isn't."],
    ["Tuesday is booked, Thursday is not.", "Tuesday is booked while Thursday is not."],
    ["January 5 is not booked while January 12 is.", "January 5th isn't booked, but Jan 12th is."],
    ["Tuesday and Thursday are not booked.", "Tuesday and Thursday aren't booked."],
  ])("R7: still shows the clip when only the joining word or short form changes: %j read as %j", (source, readBack) => {
    expect(factsMatch(source, readBack)).toEqual({ ok: true, missing: [], added: [] });
  });

  it("R7 DERIVED: still shows the clip when the day moves to the front of the sentence", () => {
    expect(factsMatch("The interpreter is not booked for Tuesday.", "On Tuesday, the interpreter is not booked.").ok).toBe(true);
  });
});

// Typed: Tuesdays, 10:00 to 11:00, January 5 to January 26, 2027.
describe("R2 the reading against the typed facts", () => {
  it.each([
    "I need an interpreter for our team meetings.",
    "I need an interpreter every Tuesday at 10 a.m.",
    "I need an interpreter on Tuesdays from 10:00 to 11:00.",
    "I need an interpreter from January 5 to January 26.",
    "",
  ])("R2: no question when nothing differs: %j", (text) => {
    expect(conflicts(text, series())).toEqual([]);
  });

  it.each<[string, string, RegExp]>([
    ["another weekday", "I need an interpreter every Thursday.", /thursday/i],
    ["another time", "I need an interpreter at 2 p.m.", /2/],
    ["evening for morning", "I need an interpreter at 10 p.m.", /10/],
    ["another date", "I need an interpreter starting February 9.", /feb/i],
  ])("R2: asks which is right for %s", (_what, text, named) => {
    const found = conflicts(text, series());
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(named);
  });

  it("R2: reports only the part that differs", () => {
    const found = conflicts("We meet every Tuesday at 3 p.m.", series());
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/3/);
  });

  it("R2 DERIVED: reports a wrong day and a wrong time separately", () => {
    expect(conflicts("We meet every Thursday at 3 p.m.", series())).toHaveLength(2);
  });

  it("R2 DERIVED: a plain number is not a date or a time", () => {
    expect(conflicts("I need two interpreters. There are 12 of us.", series())).toEqual([]);
  });

  it("R2: accepts either day when the series has two", () => {
    expect(conflicts("We meet Tuesday and Thursday at 10:00.", series({ weekdays: [2, 4] }))).toEqual([]);
  });

  it("R2: a date in the middle of the series is one of the meetings", () => {
    expect(conflicts("I need an interpreter on January 12.", series())).toEqual([]);
  });

  // Tuesdays only, but the typed range runs from Monday, January 4 to Friday, January 29.
  const wide = series({ firstDate: "2027-01-04", lastDate: "2027-01-29" });
  it.each([
    ["first", "I need an interpreter on January 4.", /jan(uary)? 4/i],
    ["last", "I need an interpreter on January 29.", /jan(uary)? 29/i],
  ])("R2: asks about the %s date of the range when no meeting falls on it", (_which, text, named) => {
    const found = conflicts(text, wide);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(named);
  });

  it("R2: asks about a weekday that the range starts on but the series does not use", () => {
    const found = conflicts("I need an interpreter every Monday.", wide);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/monday/i);
  });

  it("R2: asks about a date between two meetings", () => {
    expect(conflicts("I need an interpreter on January 13.", series())).toHaveLength(1);
  });
});
