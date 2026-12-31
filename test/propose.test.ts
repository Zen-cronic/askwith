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
    expect(proposeDays("Every Tuesday, Thursday and Tuesday in January.", today)).toEqual(january);
  });

  it("S4 DERIVED: a day named in full and in short comes back once", () => {
    expect(proposeDays("Every Tuesday, Tue and Thu in January.", today)).toEqual(january);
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

describe("S10 only these weekdays, all month", () => {
  it.each([
    ["Monday to Friday", "Monday to Friday in January."],
    ["Monday through Thursday", "Monday through Thursday in January."],
    ["Monday-Friday", "Monday-Friday in January."],
    ["every other", "Every other Tuesday in January."],
    ["every second", "Every second Tuesday in January."],
    ["alternate", "Alternate Tuesdays in January."],
    ["biweekly", "We meet biweekly on Tuesday in January."],
    ["first", "The first Tuesday in January."],
    ["second", "The second Tuesday in January."],
    ["third", "The third Tuesday in January."],
    ["fourth", "The fourth Tuesday in January."],
    ["last", "The last Tuesday in January."],
    ["once a month", "We meet once a month on Tuesday, starting in January."],
    ["except", "Every Tuesday in January except the holiday."],
    ["without", "Every Tuesday and Thursday in January, without the holiday week."],
    ["skip", "Every Tuesday in January. Skip the holiday week."],
    ["but", "Every Tuesday in January, but Thursday in the holiday week."],
    ["none", "Every Tuesday in January, none in the holiday week."],
    ["the 5th", "Every Tuesday in January, starting on the 5th."],
    ["1/5", "Every Tuesday in January, starting 1/5."],
    ["a later year", "Every Tuesday in January 2028."],
  ])("S10: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["a range with a long dash", "Monday\u2013Friday in January."],
    ["a range with spaces around the dash", "Monday - Friday in January."],
    ["a range of short names", "Mon to Fri in Jan."],
    ["a range of plural days", "Mondays to Fridays in January."],
    ["a range and another day", "Monday to Wednesday and Friday in January."],
    ["a range in capitals", "MONDAY THROUGH THURSDAY IN JANUARY."],
    ["two parts of a pattern", "The first and third Tuesday in January."],
    ["EVERY OTHER in capitals", "EVERY OTHER TUESDAY IN JANUARY."],
    ["Except at the start", "Except for the holiday week, every Tuesday in January."],
    ["another day of the month", "Every Tuesday in January until the 22nd."],
    ["a date in numbers with its year", "Every Tuesday in January, starting 1/5/2027."],
    ["a year that is over", "Every Tuesday in January 2026."],
  ])("S10 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it("S10 DERIVED: inside the month, only this year's month fits", () => {
    expect(proposeDays("Every Tuesday in January 2027.", "2027-01-13")).toMatchObject({ firstDate: "2027-01-13", lastDate: "2027-01-31" });
    expect(proposeDays("Every Tuesday in January 2028.", "2027-01-13")).toBeNull();
  });

  it.each([
    ["a day that doesn't exist", "2027-02-30"],
    ["a month that doesn't exist", "2027-13-01"],
    ["February 29 outside a leap year", "2027-02-29"],
    ["an empty text", ""],
    ["words", "tomorrow"],
  ])("S10: null when today is not a real date: %s", (_what, on) => {
    expect(proposeDays(request, on)).toBeNull();
  });

  it.each([
    ["a range of times", "Every Tuesday and Thursday in January, from 10:00 to 11:00."],
    ["a range of times with a dash", "Every Tuesday and Thursday in January, 10:00-11:00."],
    ["but, inside other words", "I will contribute every Tuesday and Thursday in January. Press the button to reply."],
  ])("S10 DERIVED: still proposes with %s", (_what, text) => {
    expect(proposeDays(text, today)).toEqual(january);
  });
});

describe("S11 which words are months", () => {
  it("S11: the same month named twice is one month", () => {
    expect(proposeDays("We start in January. I need an interpreter every Tuesday and Thursday in January.", today)).toEqual(january);
  });

  it("S11 DERIVED: a month in full and in short is one month", () => {
    expect(proposeDays("The January meetings are every Tuesday and Thursday in Jan.", today)).toEqual(january);
  });

  it.each([
    ["may", "We may meet every Tuesday in January."],
    ["march", "We march every Tuesday in January."],
  ])("S11: null with the verb %s and another month", (_word, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });
});

describe("S10 the same ideas in other words", () => {
  it.each([
    ["between Monday and Friday", "Between Monday and Friday in January."],
    ["Monday until Friday", "Monday until Friday in January."],
    ["excluding", "Every Tuesday in January, excluding the holiday week."],
    ["apart from", "Every Tuesday in January, apart from the holiday week."],
    ["skipping", "Every Tuesday in January, skipping the holiday week."],
    ["fifth", "The fifth Tuesday in January."],
    ["twice a month", "We meet twice a month on Tuesday, starting in January."],
    ["every two weeks", "Every two weeks on Tuesday, starting in January."],
    ["the second floor", "We meet on the second floor every Tuesday in January."],
  ])("S10: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["short names after between", "Between Mon and Fri in Jan."],
    ["until, with plural days", "Mondays until Fridays in January."],
    ["capitals", "EVERY TWO WEEKS ON TUESDAY, STARTING IN JANUARY."],
  ])("S10 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });
});

describe("S10 may and march in small letters", () => {
  it.each([
    ["the verb may", "We may meet every Tuesday."],
    ["the verb march", "We march every Tuesday."],
    ["may as a month", "every tuesday in may"],
    ["march as a month", "every tuesday in march"],
  ])("S10: null when the only month is %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["Every Tuesday in May.", "2027-05-01", "2027-05-31", "Tuesdays in May"],
    ["Every Tuesday in March.", "2027-03-01", "2027-03-31", "Tuesdays in March"],
  ])("S10: a capital makes it a month: %j", (text, firstDate, lastDate, label) => {
    expect(proposeDays(text, today)).toEqual({ weekdays: [2], firstDate, lastDate, label });
  });

  it("S10 DERIVED: a small may beside a capital May is not the only month", () => {
    expect(proposeDays("We may meet every Tuesday in May.", today)).toMatchObject({ weekdays: [2], label: "Tuesdays in May" });
  });
});

describe("S12 one list of days that repeats", () => {
  it.each([
    ["every", "We meet every Tuesday and Thursday in January."],
    ["each", "We meet each Tuesday and Thursday in January."],
    ["on", "We meet on Tuesday and Thursday in January."],
    ["plural days", "Tuesdays and Thursdays in January, please."],
    ["the short form next to the month", "Tue and Thu in Jan"],
  ])("S12: proposes with %s", (_what, text) => {
    expect(proposeDays(text, today)).toEqual(january);
  });

  it.each([
    ["three plural days", "Mondays, Wednesdays and Fridays in January."],
    ["a comma before the and", "Every Monday, Wednesday, and Friday in January."],
  ])("S12 DERIVED: reads one list with %s", (_what, text) => {
    expect(proposeDays(text, today)).toMatchObject({ weekdays: [1, 3, 5], label: "Mondays, Wednesdays and Fridays in January" });
  });

  it("S12: null when a weekday is also named for something else", () => {
    expect(proposeDays("Every Tuesday in January. Please reply by Friday.", today)).toBeNull();
  });

  it.each([
    ["the other weekday first", "Please reply by Friday. We meet every Tuesday in January."],
    ["the other weekday in short", "Every Tuesday in January. Please reply by Fri."],
    ["the same weekday named for something else", "Every Tuesday in January. Please reply by Tuesday."],
    ["the other weekday after on", "I asked you on Monday. We meet every Tuesday in January."],
    ["a second weekday after the month", "Every Tuesday in January and Thursday."],
    ["plural days and a weekday for something else", "Tuesdays and Thursdays in January. Our Friday call is separate."],
    ["a weekday that doesn't repeat", "The Tuesday meeting is in January."],
    ["only a day to reply by", "We meet in January. Please reply by Friday."],
    ["a day to reply on, away from the month", "Please reply on Friday. The meetings are in January."],
    ["a day to reply on, in the same sentence as the month", "Please reply on Friday about the January meetings."],
    ["a limited number of sessions", "Every Tuesday in January for two sessions only."],
    ["a limited number of meetings", "I need an interpreter for 3 meetings, every Tuesday in January."],
  ])("S12 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["extra spaces", "Every  Tuesday   and  Thursday  in   January."],
    ["line breaks", "Every Tuesday\nand Thursday\nin January."],
  ])("S12: %s change nothing in a clear request", (_what, text) => {
    expect(proposeDays(text, today)).toEqual(january);
  });

  it("S12: null with every other and two spaces", () => {
    expect(proposeDays("Every  other Tuesday in January.", today)).toBeNull();
  });

  it.each([
    ["every other", "Every\nother Tuesday in January."],
    ["every second", "Every   second Tuesday in January."],
    ["every two weeks", "Every two\nweeks on Tuesday, starting in January."],
    ["apart from", "Every Tuesday in January, apart\n from the holiday week."],
    ["a range", "Mondays  to\nFridays in January."],
    ["between", "Between  Monday\nand  Friday in January."],
    ["a date", "Every Tuesday in January, starting January\n 5."],
  ])("S12 DERIVED: null with %s across extra spaces or lines", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });
});

describe("S13 counts of times and other years", () => {
  it.each([
    ["twice per month", "We meet twice per month on Tuesday in January."],
    ["once", "We meet once on Tuesday in January."],
    ["three times", "We meet three times on Tuesday in January."],
    ["3 times", "We meet 3 times on Tuesday in January."],
    ["the year 2100", "Every Tuesday in January 2100."],
  ])("S13: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it.each([
    ["Twice at the start", "Twice monthly on Tuesdays in January."],
    ["ONCE in capitals", "ONCE EACH MONTH ON TUESDAY IN JANUARY."],
    ["two times", "We meet two times per month on Tuesdays in January."],
    ["a count and a line break", "We meet two\ntimes on Tuesdays in January."],
    ["a year long ago", "Every Tuesday in January 1999."],
    ["a year far from the month", "Every Tuesday in January. The plan runs until 2030."],
    ["a four-digit room", "Every Tuesday in January in room 1204."],
  ])("S13 DERIVED: null with %s", (_what, text) => {
    expect(proposeDays(text, today)).toBeNull();
  });

  it("S13 DERIVED: the year S3 would choose is fine away from the month", () => {
    expect(proposeDays("For 2027, we meet every Tuesday and Thursday in January.", today)).toEqual(january);
  });
});
