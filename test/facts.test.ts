import { describe, expect, it } from "vitest";
import { conflicts, missingFacts } from "../src/lib/facts.ts";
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
});
