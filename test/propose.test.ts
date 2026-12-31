import { afterEach, describe, expect, it, vi } from "vitest";
import { proposeDays } from "../src/lib/propose.ts";

// January 2027 starts on a Friday. Its Tuesdays are 5, 12, 19 and 26, its Thursdays 7, 14, 21 and 28, and the 31st is a Sunday.
const today = "2026-12-31";
const request = "I need an ASL interpreter for the team meetings every Tuesday and Thursday in January.";
const january = { weekdays: [2, 4], firstDate: "2027-01-01", lastDate: "2027-01-31", label: "Tuesdays and Thursdays in January" };

describe("S1 it only proposes", () => {
  it("S1 DERIVED: changing one proposal does not change the next", () => {
    proposeDays(request, today)!.weekdays.push(6);
    expect(proposeDays(request, today)).toEqual(january);
  });
});

describe("S2 the signed request", () => {
  it("S2: finds Tuesdays and Thursdays in January", () => {
    expect(proposeDays(request, today)).toEqual(january);
  });

  it.each([
    ["all capitals", "EVERY TUESDAY AND THURSDAY IN JANUARY."],
    ["no capitals", "every tuesday and thursday in january"],
    ["plural days", "The meetings are on Tuesdays and Thursdays in January."],
    ["the month first", "In January, we meet every Tuesday and Thursday."],
    ["short names", "Every Tue and Thu in Jan"],
    ["short names with full stops", "Every Tue. and Thu. in Jan."],
    ["longer short names", "Every Tues and Thurs in Jan"],
  ])("S2 DERIVED: reads the same days from %s", (_what, text) => {
    expect(proposeDays(text, today)).toEqual(january);
  });

  it("S2 DERIVED: does not find days or months inside other words", () => {
    const text = "We decide the monthly marketing plan every Tuesday and Thursday in January.";
    expect(proposeDays(text, today)).toEqual(january);
  });
});

describe("S3 which month is meant", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("S3: starts today when today is inside the month", () => {
    expect(proposeDays("Every Tuesday in January.", "2027-01-13")).toEqual({
      weekdays: [2], firstDate: "2027-01-13", lastDate: "2027-01-31", label: "Tuesdays in January",
    });
  });

  it("S3: in December, January is next January", () => {
    expect(proposeDays("Every Tuesday in January.", "2026-12-01")).toMatchObject({ firstDate: "2027-01-01", lastDate: "2027-01-31" });
  });

  it.each<[string, string, string, string, string]>([
    ["the first day of the month", "Every Tuesday in January.", "2027-01-01", "2027-01-01", "2027-01-31"],
    ["the last day of the month, when it is a listed day", "Every Sunday in January.", "2027-01-31", "2027-01-31", "2027-01-31"],
    ["the last day of the year, when it is a listed day", "Every Thursday in December.", "2026-12-31", "2026-12-31", "2026-12-31"],
    ["the day after the month ended", "Every Tuesday in January.", "2027-02-01", "2028-01-01", "2028-01-31"],
    ["the last day of the month before", "Every Tuesday in February.", "2027-01-31", "2027-02-01", "2027-02-28"],
    ["a leap year", "Every Tuesday in February.", "2028-01-10", "2028-02-01", "2028-02-29"],
    ["inside February of a leap year", "Every Tuesday in February.", "2028-02-29", "2028-02-29", "2028-02-29"],
    ["the year before a leap year, with February over", "Every Tuesday in February.", "2027-03-01", "2028-02-01", "2028-02-29"],
  ])("S3 DERIVED: gives the right range on %s", (_what, text, on, firstDate, lastDate) => {
    expect(proposeDays(text, on)).toMatchObject({ firstDate, lastDate });
  });

  it.each([
    ["January", "01", "31"],
    ["February", "02", "28"],
    ["March", "03", "31"],
    ["April", "04", "30"],
    ["May", "05", "31"],
    ["June", "06", "30"],
    ["July", "07", "31"],
    ["August", "08", "31"],
    ["September", "09", "30"],
    ["October", "10", "31"],
    ["November", "11", "30"],
    ["December", "12", "31"],
  ])("S3 DERIVED: covers all of %s", (month, number, last) => {
    expect(proposeDays(`We meet every Monday in ${month}.`, "2027-01-01")).toEqual({
      weekdays: [1], firstDate: `2027-${number}-01`, lastDate: `2027-${number}-${last}`, label: `Mondays in ${month}`,
    });
  });

  it("S3 DERIVED: goes by the day it is given, not the computer's clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2031-06-15T12:00:00Z"));
    expect(proposeDays(request, today)).toEqual(january);
  });
});

describe("S4 the days in order", () => {
  it.each<[string, number[], string]>([
    ["Every Monday in January.", [1], "Mondays in January"],
    ["Every Monday and Friday in January.", [1, 5], "Mondays and Fridays in January"],
    ["Every Monday, Wednesday and Friday in January.", [1, 3, 5], "Mondays, Wednesdays and Fridays in January"],
    ["Every Friday, Monday and Wednesday in January.", [1, 3, 5], "Mondays, Wednesdays and Fridays in January"],
    ["Every Thursday and Tuesday in January.", [2, 4], "Tuesdays and Thursdays in January"],
  ])("S4: %j", (text, weekdays, label) => {
    expect(proposeDays(text, today)).toMatchObject({ weekdays, label });
  });

  it("S4: a day named twice comes back once", () => {
    expect(proposeDays("Every Tuesday in January. Tuesday and Thursday, please.", today)).toEqual(january);
  });

  it("S4 DERIVED: a day named in full and in short comes back once", () => {
    expect(proposeDays("Every Tuesday in January. Tue and Thu, please.", today)).toEqual(january);
  });

  it("S4 DERIVED: Sunday comes before Saturday", () => {
    expect(proposeDays("Every Saturday and Sunday in January.", today)).toMatchObject({
      weekdays: [0, 6], label: "Sundays and Saturdays in January",
    });
  });

  it("S4 DERIVED: lists all seven days", () => {
    const text = "Every Saturday, Friday, Thursday, Wednesday, Tuesday, Monday and Sunday in January.";
    expect(proposeDays(text, today)).toMatchObject({
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      label: "Sundays, Mondays, Tuesdays, Wednesdays, Thursdays, Fridays and Saturdays in January",
    });
  });
});

describe("S5 at least one weekday and exactly one month", () => {
  it.each([
    ["no weekday", "I need an interpreter for the team meetings in January."],
    ["no month", "I need an interpreter every Tuesday and Thursday."],
    ["two months", "I need an interpreter every Tuesday in January and February."],
  ])("S5: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["neither a weekday nor a month", "I need an interpreter for the team meetings."],
    ["an empty text", ""],
    ["only spaces", "  \n "],
    ["two months far apart in the text", "In January we start. I need an interpreter every Tuesday. We finish in March."],
    ["a month in full and another in short", "Every Tuesday in January and Feb."],
    ["the word month but no month named", "I need an interpreter every Tuesday this month."],
  ])("S5 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });
});

describe("S6 a specific date", () => {
  it("S6: null when the text also has January 5", () => {
    expect(proposeDays("Every Tuesday and Thursday in January, starting January 5.", today)).toBeNull();
  });

  it.each([
    ["the only mention of the month", "Every Tuesday, starting January 5."],
    ["a short date", "Every Tuesday in January, starting Jan 5th."],
    ["the day before the month", "Every Tuesday, starting 5 January."],
    ["the day of the month", "Every Tuesday, starting on the 5th of January."],
    ["a date and its own weekday", "The meeting is on Tuesday, January 5."],
  ])("S6 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["a count", "I need two interpreters for 12 people every Tuesday and Thursday in January."],
    ["the month's own year", "I need an interpreter every Tuesday and Thursday in January 2027."],
  ])("S6 DERIVED: %s is not a specific date", (_what, text) => {
    expect(proposeDays(text, today)).toEqual(january);
  });
});

describe("S7 a not", () => {
  it.each([
    ["not", "Every Tuesday in January, not Thursday."],
    ["no", "Every Tuesday in January. No meeting on Thursday."],
    ["never", "We meet every Tuesday in January, never on Thursday."],
  ])("S7: null with %s", (_word, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["NOT in capitals", "Every Tuesday in January, NOT Thursday."],
    ["don't", "We meet every Tuesday in January. We don't meet on Thursday."],
    ["isn't", "We meet every Tuesday in January. Thursday isn't a meeting day."],
    ["can't", "Every Tuesday in January. I can't come on Thursday."],
    ["cannot", "Every Tuesday in January. I cannot come on Thursday."],
    ["a not about something else", "The meetings are not online. We meet every Tuesday in January."],
  ])("S7 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it("S7 DERIVED: notes, know and another are not a not", () => {
    const text = "Let me know who takes notes. I need another interpreter every Tuesday and Thursday in January.";
    expect(proposeDays(text, today)).toEqual(january);
  });
});

describe("S8 no listed day left", () => {
  it("S8: null when the month has no listed day left", () => {
    expect(proposeDays("Every Tuesday and Thursday in January.", "2027-01-29")).toBeNull();
  });

  it("S8 DERIVED: null on the last day of the month when it is another weekday", () => {
    expect(proposeDays("Every Tuesday in January.", "2027-01-31")).toBeNull();
  });

  it("S8 DERIVED: still proposes when today is the last listed day", () => {
    expect(proposeDays("Every Thursday in January.", "2027-01-28")).toEqual({
      weekdays: [4], firstDate: "2027-01-28", lastDate: "2027-01-31", label: "Thursdays in January",
    });
  });

  it("S8 DERIVED: one listed day left is enough, and every listed day comes back", () => {
    expect(proposeDays(request, "2027-01-27")).toEqual({ ...january, firstDate: "2027-01-27" });
  });
});

describe("S9 no times", () => {
  it("S9: a time in the text is not in the proposal", () => {
    const text = "I need an ASL interpreter every Tuesday and Thursday in January from 10:00 to 11:00.";
    const proposal = proposeDays(text, today);
    expect(proposal).toEqual(january);
    expect(Object.keys(proposal!).sort()).toEqual(["firstDate", "label", "lastDate", "weekdays"]);
  });

  it("S9 DERIVED: nor is a time with a.m. or p.m.", () => {
    expect(proposeDays("We meet at 2:30 p.m. every Tuesday and Thursday in January.", today)).toEqual(january);
  });
});
