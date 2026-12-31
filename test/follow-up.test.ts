import { describe, expect, it } from "vitest";
import { nextFollowUp } from "../src/lib/follow-up.ts";
import type { RecordEvent } from "../src/lib/types.ts";
import { ev, inZone, legalClaim, m1, reading, zones } from "./helpers.ts";

// 2027-01-04 is a Monday. The meeting under test (m1) is on Tuesday, January 19.
const checking = () => ev.reply(reading("checking", { missing: ["answer_date"] }));

// A follow-up is ready when there is one and its date has come. Before that, null or a later date are both fine.
const ready = (events: RecordEvent[], today: string) => {
  const next = nextFollowUp(m1, events, today);
  return next !== null && next.due <= today;
};

describe("R9 when to ask again", () => {
  it.each([
    ["Monday", "2027-01-04", "2027-01-05", "2027-01-06"],
    ["Thursday", "2027-01-07", "2027-01-10", "2027-01-11"],
    ["Friday", "2027-01-08", "2027-01-11", "2027-01-12"],
    ["Saturday", "2027-01-09", "2027-01-11", "2027-01-12"],
    ["Sunday", "2027-01-10", "2027-01-11", "2027-01-12"],
  ])("R9: with nothing promised, a %s request is due two weekdays later", (_day, asked, dayBefore, due) => {
    const events = [ev.request(asked)];
    expect(ready(events, dayBefore)).toBe(false);
    expect(ready(events, due)).toBe(true);
    expect(nextFollowUp(m1, events, due)?.due).toBe(due);
  });

  it("R9: is still ready when nobody looked for a few days", () => {
    expect(ready([ev.request()], "2027-01-14")).toBe(true);
  });

  it("R9: counts from the last ask, not the first", () => {
    const events = [ev.request("2027-01-04"), ev.followUp("2027-01-06")];
    expect(ready(events, "2027-01-07")).toBe(false);
    expect(nextFollowUp(m1, events, "2027-01-08")?.due).toBe("2027-01-08");
  });

  it("R9 DERIVED: a question on the reply page counts as an ask", () => {
    const events = [ev.request("2027-01-04"), ev.reply(reading("vague"), "2027-01-06"), ev.question("2027-01-06")];
    expect(ready(events, "2027-01-07")).toBe(false);
    expect(ready(events, "2027-01-08")).toBe(true);
  });

  it("R9: waits for the promised date, even past two weekdays", () => {
    const events = [ev.request("2027-01-04"), checking(), ev.promise("2027-01-12")];
    expect(ready(events, "2027-01-07")).toBe(false);
    expect(ready(events, "2027-01-11")).toBe(false);
  });

  it("R9: is not ready on the promised date itself, and is ready the day after", () => {
    const events = [ev.request("2027-01-04"), checking(), ev.promise("2027-01-12")];
    expect(ready(events, "2027-01-12")).toBe(false);
    expect(ready(events, "2027-01-13")).toBe(true);
  });

  it("R9 DERIVED: a newer promised date replaces the older one", () => {
    const events = [ev.request("2027-01-04"), ev.promise("2027-01-06"), ev.promise("2027-01-12", "2027-01-06")];
    expect(ready(events, "2027-01-08")).toBe(false);
    expect(ready(events, "2027-01-13")).toBe(true);
  });

  it("R9 DERIVED: after asking about a missed promise, it does not ask again the same day", () => {
    const events = [ev.request("2027-01-04"), ev.promise("2027-01-08"), ev.followUp("2027-01-11")];
    expect(ready(events, "2027-01-11")).toBe(false);
    expect(ready(events, "2027-01-14")).toBe(true);
  });

  it("R9 DERIVED: a promise about another meeting does not delay this one", () => {
    expect(ready([ev.request("2027-01-04"), ev.promise("2027-01-15", "2027-01-04", ["m2"])], "2027-01-06")).toBe(true);
  });

  it.each(zones)("R9: gives the same due date on a computer set to %s", (zone) => {
    inZone(zone, () => {
      expect(ready([ev.request("2027-01-04"), ev.promise("2027-01-12")], "2027-01-12")).toBe(false);
      expect(ready([ev.request("2027-01-04"), ev.promise("2027-01-12")], "2027-01-13")).toBe(true);
    });
  });
});

describe("R9 when not to ask", () => {
  const later = "2027-01-14";

  it("R9: nothing more once the meeting is booked", () => {
    expect(nextFollowUp(m1, [ev.request(), ev.booking()], later)).toBeNull();
    expect(nextFollowUp(m1, [ev.request(), ev.promise("2027-01-08"), ev.booking("2027-01-07")], later)).toBeNull();
  });

  it("R9: nothing more once the worker agreed to something else", () => {
    expect(nextFollowUp(m1, [ev.request(), ev.reply(reading("other_offer")), ev.decision(true)], later)).toBeNull();
  });

  it("R9: nothing more once the worker stopped", () => {
    expect(nextFollowUp(m1, [ev.request(), ev.promise("2027-01-08"), ev.stopped()], later)).toBeNull();
  });

  it("R9: a booking for another date does not stop this one", () => {
    expect(ready([ev.request(), ev.booking("2027-01-05", ["m2"])], later)).toBe(true);
  });

  it("R5: a manager who only writes that it is booked is still asked", () => {
    expect(ready([ev.request(), ev.reply(reading("says_booked"), "2027-01-05", undefined, "Yes, all booked.")], later)).toBe(true);
  });

  it("R9 DERIVED: a cancelled booking starts the asking again", () => {
    expect(ready([ev.request(), ev.booking("2027-01-05"), ev.cancelled("2027-01-06")], later)).toBe(true);
  });

  it("R9 DERIVED: nothing to follow up before the first request", () => {
    expect(nextFollowUp(m1, [], later)).toBeNull();
  });
});

describe("R9 the words of the follow-up", () => {
  const events = () => [ev.request("2027-01-04"), ev.reply(reading("vague"), "2027-01-05"), ev.question("2027-01-05"), ev.followUp("2027-01-07")];
  const text = () => nextFollowUp(m1, events(), "2027-01-12")!.text;

  it("R9: gives the date of the first request in words", () => {
    expect(text()).toMatch(/\bJan(uary)? 4\b|\b4 Jan(uary)?\b/);
  });

  it("R9: gives the number of times asked so far", () => {
    expect(text()).toMatch(/\b(3|three) times\b/i);
  });

  it("R9: counts only the asks about this meeting", () => {
    const more = [...events(), ev.followUp("2027-01-07", ["m2"]), ev.question("2027-01-07", ["m3"])];
    expect(nextFollowUp(m1, more, "2027-01-12")!.text).toMatch(/\b(3|three) times\b/i);
  });

  it("R9 DERIVED: names the meeting date in words", () => {
    expect(text()).toMatch(/\bJan(uary)? 19\b|\b19 Jan(uary)?\b/);
  });

  it("R13: never says a law was broken", () => {
    expect(text()).not.toMatch(legalClaim);
  });
});
