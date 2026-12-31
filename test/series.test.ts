import { describe, expect, it } from "vitest";
import { isBlockedSetting, listMeetings } from "../src/lib/series.ts";
import type { Series } from "../src/lib/types.ts";
import { inZone, series, zones } from "./helpers.ts";

const dates = (s: Series) => listMeetings(s).map((m) => m.date);

describe("R3 every meeting", () => {
  it("R3: lists each weekly date, first and last date included", () => {
    expect(dates(series())).toEqual(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"]);
  });

  it("R3: lists several weekdays in date order, whatever order they were picked in", () => {
    expect(dates(series({ weekdays: [4, 0, 2], lastDate: "2027-01-12" }))).toEqual(["2027-01-05", "2027-01-07", "2027-01-10", "2027-01-12"]);
  });

  it("R3: gives every meeting the typed start and end time", () => {
    for (const m of listMeetings(series({ startTime: "09:30", endTime: "10:15" }))) {
      expect(m).toMatchObject({ startTime: "09:30", endTime: "10:15" });
    }
  });

  it("R3: gives every meeting its own id", () => {
    const list = listMeetings(series({ weekdays: [1, 2, 3, 4, 5], lastDate: "2027-02-26" }));
    expect(new Set(list.map((m) => m.id)).size).toBe(list.length);
  });

  it("R3 DERIVED: gives the same ids each time, so the record still points at the right meeting", () => {
    expect(listMeetings(series())).toEqual(listMeetings(series()));
  });

  it("R3 DERIVED: a weekday picked twice does not double the meetings", () => {
    expect(dates(series({ weekdays: [2, 2] }))).toEqual(dates(series()));
  });

  it("R3: a one-day series is one meeting", () => {
    expect(dates(series({ lastDate: "2027-01-05" }))).toEqual(["2027-01-05"]);
  });

  it("R3: includes February 29 in a leap year", () => {
    expect(dates(series({ firstDate: "2028-02-22", lastDate: "2028-03-07" }))).toEqual(["2028-02-22", "2028-02-29", "2028-03-07"]);
  });

  it("R3: goes from February 28 to March 1 in an ordinary year", () => {
    expect(dates(series({ weekdays: [0, 1], firstDate: "2027-02-28", lastDate: "2027-03-01" }))).toEqual(["2027-02-28", "2027-03-01"]);
  });

  it("R3: carries on over the end of the year", () => {
    expect(dates(series({ weekdays: [4, 5], firstDate: "2026-12-31", lastDate: "2027-01-01" }))).toEqual(["2026-12-31", "2027-01-01"]);
  });

  it.each(zones)("R3: gives the same dates on a computer set to %s, clock changes included", (zone) => {
    inZone(zone, () => {
      expect(dates(series())).toEqual(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"]);
      expect(dates(series({ weekdays: [0, 1], firstDate: "2027-03-14", lastDate: "2027-03-29" }))).toEqual([
        "2027-03-14", "2027-03-15", "2027-03-21", "2027-03-22", "2027-03-28", "2027-03-29",
      ]);
      expect(dates(series({ weekdays: [0, 1], firstDate: "2027-10-31", lastDate: "2027-11-08" }))).toEqual([
        "2027-10-31", "2027-11-01", "2027-11-07", "2027-11-08",
      ]);
    });
  });

  // 60 days from 2027-01-01 ends on 2027-03-01.
  const everyDay = [0, 1, 2, 3, 4, 5, 6];
  it("R3: allows exactly 60 meetings", () => {
    expect(dates(series({ weekdays: everyDay, firstDate: "2027-01-01", lastDate: "2027-03-01" }))).toHaveLength(60);
  });

  it("R3 DERIVED: refuses 61 meetings instead of quietly leaving some out", () => {
    expect(() => listMeetings(series({ weekdays: everyDay, firstDate: "2027-01-01", lastDate: "2027-03-02" }))).toThrow(/60/);
  });

  it("R3 DERIVED: refuses a very long range", () => {
    expect(() => listMeetings(series({ weekdays: everyDay, firstDate: "2000-01-01", lastDate: "2999-12-31" }))).toThrow(Error);
  });

  it.each<[string, Partial<Series>]>([
    ["the last date is before the first", { firstDate: "2027-01-26", lastDate: "2027-01-05" }],
    ["no weekday is picked", { weekdays: [] }],
    ["no picked weekday falls in the range", { weekdays: [3], firstDate: "2027-01-05", lastDate: "2027-01-05" }],
    ["the first date is empty", { firstDate: "" }],
    ["the last date is empty", { lastDate: "" }],
    ["the first date is not a date", { firstDate: "next Tuesday" }],
    ["the day does not exist", { lastDate: "2027-02-30" }],
    ["February 29 is not in that year", { lastDate: "2027-02-29" }],
    ["the month does not exist", { lastDate: "2027-13-01" }],
    ["a weekday number is too high", { weekdays: [7] }],
    ["a weekday number is negative", { weekdays: [-1] }],
  ])("R3: throws a clear error when %s", (_why, over) => {
    let error: unknown;
    try {
      listMeetings(series(over));
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message.length).toBeGreaterThan(10);
    expect(message).not.toMatch(/invalid time value|undefined|NaN|is not a function|cannot read/i);
  });

  it("R3 DERIVED: does not change the series it was given", () => {
    const s = series({ weekdays: [4, 2] });
    const before = structuredClone(s);
    listMeetings(s);
    expect(s).toEqual(before);
  });
});

describe("R13 settings the app is not for", () => {
  it.each([
    "Medical appointment",
    "Doctor's appointment about my test results",
    "Hospital discharge meeting",
    "Legal consultation",
    "Meeting with my lawyer",
    "Court hearing",
    "Police interview",
    "Emergency room visit",
    "This is an emergency",
    "POLICE STATION",
  ])("R13: stops for %j", (text) => {
    expect(isBlockedSetting(text)).toBe(true);
  });

  it.each([
    "Weekly team meeting",
    "Parent-teacher conference",
    "Town hall about the new park",
    "Library book club",
    "Quarterly planning with the sales team",
    "",
  ])("R13: does not stop for %j", (text) => {
    expect(isBlockedSetting(text)).toBe(false);
  });

  it.each([
    "Chemotherapy session",
    "Dialysis on Mondays",
    "Physiotherapy appointment",
    "MRI scan",
    "Ultrasound appointment",
    "Prenatal check-up",
    "Dentist appointment",
    "dentist",
  ])("R13: stops for an explicit medical appointment: %j", (text) => {
    expect(isBlockedSetting(text)).toBe(true);
  });

  it.each(["Hospital staff meeting", "Weekly staff meeting for nurses at the hospital", "Team meeting for hospital kitchen staff"])(
    "R13: a staff meeting of people who work at a hospital is a work meeting: %j",
    (text) => {
      expect(isBlockedSetting(text)).toBe(false);
    },
  );

  it.each([
    "Talking about my medication with my medical team",
    "Meeting with my care team about my surgery",
    "My appointment with the hospital staff",
    "Going over my test results with clinic staff",
    "Team check-in about my chemotherapy",
    "Dialysis team meeting about my treatment",
    "Weekly meeting with my cancer care team",
    "Treatment plan, medical team, Room 4",
  ])("R13: stops for a person's own care, even with team or staff in the words: %j", (text) => {
    expect(isBlockedSetting(text)).toBe(true);
  });

  it.each([
    "Staff meeting, City Hospital",
    "Weekly team meeting at the clinic",
    "Clinic staff meeting",
    "Hospital reception team weekly meeting",
    "All-staff meeting, hospital cafeteria",
  ])("R13: an ordinary staff meeting at a hospital or clinic is work: %j", (text) => {
    expect(isBlockedSetting(text)).toBe(false);
  });

  it.each(["Remote work policy review", "Courtyard garden volunteers", "Meeting with Courtney"])(
    "R13 DERIVED: a word that only looks like a blocked one is fine: %j",
    (text) => {
      expect(isBlockedSetting(text)).toBe(false);
    },
  );
});
