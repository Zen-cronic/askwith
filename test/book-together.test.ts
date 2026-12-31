import { describe, expect, it } from "vitest";
import { canBookTogether } from "../src/lib/record.ts";
import type { RecordEvent } from "../src/lib/types.ts";
import { all, ev, m1, m2, m3, reading } from "./helpers.ts";

// The meetings are on January 19, January 26 and February 2, 2027.
const today = "2027-01-07";
const ids = all.map((m) => m.id);
const vague = () => ev.reply(reading("vague", { missing: ["confirmation"] }));
const offer = () => ev.reply(reading("other_offer", { offer: "captions" }), "2027-01-04", ids, "We can turn on captions.");

// Each record leaves m2 closed and the other two open.
const closed: [string, RecordEvent[]][] = [
  ["is already booked", [ev.request(), vague(), ev.booking("2027-01-05", ["m2"])]],
  ["was accepted as another offer", [ev.request(), offer(), ev.decision(true, "2027-01-05", ["m2"])]],
  ["was stopped", [ev.request(), vague(), ev.stopped("2027-01-06", ["m2"])]],
];

describe("F4 several meetings at once", () => {
  it.each<[string, RecordEvent[]]>([
    ["was asked for with no reply yet", [ev.request()]],
    ["is still being asked about", [ev.request(), vague(), ev.question()]],
    ["waits on the worker's decision", [ev.request(), offer()]],
  ])("F4: yes when every meeting %s", (_what, events) => {
    expect(canBookTogether(ids, all, events, today)).toBe(true);
  });

  it.each<[string, RecordEvent[]]>([
    ["the worker turned the offer down", [ev.request(), offer(), ev.decision(false)]],
    ["the booking was cancelled", [ev.request(), ev.booking(), ev.cancelled()]],
    ["the meetings are open in different ways", [ev.request(), ev.reply(reading("refused"), "2027-01-05", ["m1"]), ev.reply(reading("other_offer", { offer: "captions" }), "2027-01-05", ["m2"])]],
  ])("F4 DERIVED: yes when %s", (_what, events) => {
    expect(canBookTogether(ids, all, events, today)).toBe(true);
  });

  it.each(closed)("F4: no when one of them %s", (_what, events) => {
    expect(canBookTogether(ids, all, events, today)).toBe(false);
  });

  it.each(closed)("F4 DERIVED: only the chosen meetings matter when another %s", (_what, events) => {
    expect(canBookTogether(["m1", "m3"], all, events, today)).toBe(true);
  });

  it.each(closed)("F4 DERIVED: the order does not matter when one %s", (_what, events) => {
    expect(canBookTogether(["m2", "m1"], all, events, today)).toBe(false);
    expect(canBookTogether(["m1", "m2"], all, events, today)).toBe(false);
  });

  it("F4: no when one of them is in the past", () => {
    expect(canBookTogether(ids, all, [ev.request()], "2027-01-20")).toBe(false);
  });

  it("F4 DERIVED: a past meeting that was not chosen does not matter", () => {
    expect(canBookTogether(["m2", "m3"], all, [ev.request()], "2027-01-20")).toBe(true);
  });

  it("F4 DERIVED: a meeting today is not in the past", () => {
    expect(canBookTogether(ids, all, [ev.request()], m1.date)).toBe(true);
  });

  it("F4 DERIVED: no when every one of them is closed", () => {
    expect(canBookTogether(ids, all, [ev.request(), ev.booking()], today)).toBe(false);
  });

  it("F4 DERIVED: no when one of them is not in the list of meetings", () => {
    expect(canBookTogether(["m1", "other"], all, [ev.request()], today)).toBe(false);
    expect(canBookTogether(["m1", "m3"], [m1, m2], [ev.request()], today)).toBe(false);
  });

  it("F4 DERIVED: checking changes nothing", () => {
    const events = [ev.request(), vague(), ev.booking("2027-01-05", ["m2"])];
    const before = structuredClone({ ids, all, events });
    canBookTogether(ids, all, events, today);
    expect({ ids, all, events }).toEqual(before);
  });
});

describe("F4 one meeting works as before", () => {
  it("F4: yes for one open meeting", () => {
    expect(canBookTogether(["m3"], [m1, m2, m3], [ev.request()], today)).toBe(true);
  });

  it.each(closed)("F4: yes for one meeting that %s", (_what, events) => {
    expect(canBookTogether(["m2"], all, events, today)).toBe(true);
  });

  it("F4: yes for one meeting in the past", () => {
    expect(canBookTogether(["m1"], all, [ev.request()], "2027-01-20")).toBe(true);
  });
});
