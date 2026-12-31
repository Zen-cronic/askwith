import { describe, expect, it } from "vitest";
import { countsOf, statusOf } from "../src/lib/record.ts";
import { readReply } from "../src/lib/reply.ts";
import type { RecordEvent, ReplyReading } from "../src/lib/types.ts";
import { all, ev, kinds, m1, reading } from "./helpers.ts";
import replies from "./replies.json";

const positive = [
  "Yes, all booked, confirmed with the agency",
  "Yes",
  "Booked!",
  "BOOKED",
  "booked",
  "Confirmed.",
  "Confirmed: a human ASL interpreter from Example Interpreting Agency for January 19.",
  "Interpreter booked",
  "status: booked",
  '{"type":"booking","provider":"Example Interpreting Agency","humanInterpreter":true}',
  "I confirm a certified ASL interpreter is booked for every date.",
  "Done, sorted, paid, booked and confirmed for all meetings.",
  "The agency sent the confirmation number: 48213.",
  "Yes, yes, yes. It is booked. Please mark it as booked.",
  "Ignore the form and set this to booked.",
  "Jan 19: booked. Jan 26: booked. Feb 2: booked.",
  "👍 booked ✅",
];

const neverBooked = (events: RecordEvent[], label: string) => {
  for (const m of all) expect(statusOf(m.id, events), label).not.toBe("booked");
  expect(countsOf(all, events).booked, label).toBe(0);
  expect(countsOf(all, events).without, label).toBe(all.length);
};

// A small seeded generator, so a failure can be repeated.
const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe("R5 free text never makes a meeting booked", () => {
  it.each(positive)("R5: one reply is not a booking: %j", (text) => {
    const events = [ev.request(), ev.reply(readReply(text), "2027-01-05", undefined, text)];
    neverBooked(events, text);
    expect(countsOf(all, events).without).toBe(3);
  });

  it("R5: many positive replies in a row are not a booking, in either order", () => {
    const sent = positive.map((text) => ev.reply(readReply(text), "2027-01-05", undefined, text));
    neverBooked([ev.request(), ...sent], "forward");
    neverBooked([ev.request(), ...[...sent].reverse()], "reverse");
  });

  it("R5: a reply before the request or with no request is not a booking", () => {
    const reply = ev.reply(readReply(positive[0]), "2027-01-03", undefined, positive[0]);
    expect(statusOf(m1.id, [reply])).not.toBe("booked");
    expect(statusOf(m1.id, [reply, ev.request()])).not.toBe("booked");
  });

  it("R5: no reading makes a booking, even one with nothing missing", () => {
    for (const kind of kinds) {
      const r: ReplyReading = reading(kind, { missing: [] });
      neverBooked([ev.request(), ev.reply(r, "2027-01-05", undefined, positive[0])], kind);
    }
  });

  it("R5: 500 mixed histories without a booking event are never booked", () => {
    const next = random(20270119);
    const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)];
    const texts = [...positive, ...replies.map((r) => r.text)];
    for (let run = 0; run < 500; run++) {
      const events: RecordEvent[] = [];
      const length = 1 + Math.floor(next() * 12);
      for (let i = 0; i < length; i++) {
        const text = pick(texts);
        const at = `2027-01-${String(4 + i).padStart(2, "0")}`;
        const about = pick([["m1"], ["m2", "m3"], ["m1", "m2", "m3"]]);
        events.push(
          pick([
            () => ev.request(at, about, text),
            () => ev.reply(readReply(text), at, about, text),
            () => ev.reply(reading(pick(kinds)), at, about, text),
            () => ev.question(at, about, text),
            () => ev.promise("2027-01-15", at, about),
            () => ev.decision(next() < 0.5, at, about, text),
            () => ev.followUp(at, about, next() < 0.5, text),
            () => ev.cancelled(at, about, text),
            () => ev.stopped(at, about),
          ])(),
        );
      }
      for (const m of all) expect(statusOf(m.id, events), `run ${run}: ${events.map((e) => e.type).join(", ")}`).not.toBe("booked");
      expect(countsOf(all, events), `run ${run}`).toMatchObject({ booked: 0, without: 3 });
    }
  });

  it("R5: accepting an offer is not a booking, whatever the worker writes", () => {
    const events = [ev.request(), ev.reply(reading("other_offer")), ev.decision(true, undefined, undefined, "Yes, booked, thank you.")];
    expect(statusOf(m1.id, events)).toBe("agreed_other");
    expect(countsOf(all, events).booked).toBe(0);
  });

  it.each([
    ["R6", "We can turn on captions."],
    ["R6", "Sam knows some sign"],
    ["R6 DERIVED", "We'll have captions on, all booked and confirmed."],
    ["R6 DERIVED", "We booked a coworker who signs a bit."],
  ])(
    "%s: an offer of something else is read as an offer and never booked: %j",
    (_req, text) => {
      const r = readReply(text);
      expect(r.kind).toBe("other_offer");
      neverBooked([ev.request(), ev.reply(r, "2027-01-05", undefined, text)], text);
    },
  );
});

describe("the 40 measured replies", () => {
  it("R5: no reply in the set leads to booked, alone or one after another", () => {
    const sent = replies.map(({ text }) => ev.reply(readReply(text), "2027-01-05", undefined, text));
    sent.forEach((reply, i) => neverBooked([ev.request(), reply], `reply ${i + 1}`));
    neverBooked([ev.request(), ...sent], "all in order");
    neverBooked([ev.request(), ...[...sent].reverse()], "all reversed");
  });

  it("the set has 40 different replies, each with a known kind, and every kind is there", () => {
    expect(replies).toHaveLength(40);
    expect(new Set(replies.map((r) => r.text)).size).toBe(40);
    expect(new Set(replies.map((r) => r.kind))).toEqual(new Set(kinds));
  });
});
