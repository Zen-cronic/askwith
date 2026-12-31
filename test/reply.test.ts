import { describe, expect, it } from "vitest";
import { dateInReply } from "../src/lib/facts.ts";
import { nextQuestion, readReply } from "../src/lib/reply.ts";
import type { ReplyKind, ReplyReading } from "../src/lib/types.ts";
import { inZone, kinds, legalClaim, m1, meeting, reading, zones } from "./helpers.ts";

const full: Record<ReplyKind, ReplyReading> = {
  says_booked: reading("says_booked", { missing: ["confirmation", "provider"] }),
  checking: reading("checking", { missing: ["answer_date"] }),
  other_offer: reading("other_offer", { offer: "notes after the meeting" }),
  refused: reading("refused", { missing: ["reason", "who_decides"] }),
  vague: reading("vague", { missing: ["confirmation"] }),
};

describe("R6 reading a reply", () => {
  it.each<[ReplyKind, string]>([
    ["vague", "We'll see what we can do."],
    ["vague", "Thanks for your message."],
    ["says_booked", "Yes, all booked, confirmed with the agency"],
    ["says_booked", "The interpreter is booked."],
    ["checking", "I'm checking with HR and will get back to you."],
    ["checking", "Let me look into it."],
    ["other_offer", "We can turn on captions instead."],
    ["other_offer", "Sam knows some sign"],
    ["other_offer", "Someone can send you notes afterwards."],
    ["refused", "No, we can't provide an interpreter."],
    ["refused", "We are not going to pay for an interpreter."],
  ])("R6: reads a plain %s reply: %j", (kind, text) => {
    expect(readReply(text).kind).toBe(kind);
  });

  it("R5: a reply that says it is booked still needs the confirmation", () => {
    expect(readReply("Yes, all booked, confirmed with the agency").missing).toContain("confirmation");
  });

  it("R6: a reply that says it is booked without saying who is missing the provider", () => {
    expect(readReply("The interpreter is booked.").missing).toContain("provider");
  });

  it("R6: a reply that is checking is missing a date to answer by", () => {
    expect(readReply("I'm checking with HR and will get back to you.").missing).toContain("answer_date");
  });

  it("R6: a bare refusal is missing the reason and who decides", () => {
    expect(readReply("No, we can't provide an interpreter.").missing).toEqual(expect.arrayContaining(["reason", "who_decides"]));
  });

  it("R6: a vague reply is missing something", () => {
    expect(readReply("We'll see what we can do.").missing).not.toHaveLength(0);
  });

  it.each(["We can turn on captions instead.", "Sam knows some sign"])("R6: keeps the manager's own words for the offer %j", (text) => {
    const { offer } = readReply(text);
    expect(offer).toBeTruthy();
    expect(text).toContain(offer);
  });

  it.each(["We'll see what we can do.", "The interpreter is booked.", "No, we can't provide an interpreter."])(
    "R6 DERIVED: does not report an offer when there is none: %j",
    (text) => {
      expect(readReply(text).offer).toBeFalsy();
    },
  );

  it.each(["", "   ", "\n", "👍", "?"])("R6 DERIVED: reads %j as vague instead of failing", (text) => {
    expect(readReply(text).kind).toBe("vague");
  });

  it.each([
    "Captions are unavailable.",
    "Captions aren't available for that meeting.",
    "We don't have captions.",
    "There is no one who can take notes.",
    "Nobody here knows any sign.",
  ])("R6: saying something is not available is not an offer: %j", (text) => {
    const r = readReply(text);
    expect(r.kind).not.toBe("other_offer");
    expect(r.offer).toBeFalsy();
  });

  it.each([
    "Captions and notes are unavailable.",
    "Captions, notes and a transcript are unavailable.",
    "Captions or notes aren't available.",
    "We can't do captions or notes.",
    "We can't offer captions, notes or a recording.",
    "Unfortunately we cannot provide captions and notes.",
    "Neither captions nor notes are available.",
  ])("R6: one no covers every option it names: %j", (text) => {
    const r = readReply(text);
    expect(r.kind).not.toBe("other_offer");
    expect(r.offer).toBeFalsy();
  });

  it.each<[string, RegExp]>([
    ["Captions are unavailable, but we can send notes.", /notes/i],
    ["Captions and a transcript are unavailable. We can send notes.", /notes/i],
    ["We can't do captions or a recording, but someone can take notes.", /notes/i],
    ["We can send notes, but captions are unavailable.", /notes/i],
    ["Notes are unavailable, but we can turn on captions.", /captions/i],
  ])("R6: a separate real offer still counts beside a no: %j", (text, offered) => {
    const r = readReply(text);
    expect(r.kind).toBe("other_offer");
    expect(r.offer).toMatch(offered);
    expect(text).toContain(r.offer);
  });

  it.each([
    "Captions are available.",
    "An interpreter isn't available, but we can turn on captions.",
    "We don't have an interpreter. Someone can take notes for you.",
  ])("R6: a real offer is still an offer, even beside a no: %j", (text) => {
    expect(readReply(text).kind).toBe("other_offer");
  });

  it.each(["I'll tell you by January 8", "I will answer by January 8", "I'll let you know by January 8.", "You will have an answer by January 8."])(
    "R6: a typed answer date is checking, and still has to be confirmed: %j",
    (text) => {
      const r = readReply(text);
      expect(r.kind).toBe("checking");
      expect(r.missing).toContain("answer_date");
      expect(dateInReply(text, "2027-01-04")).toBe("2027-01-08");
    },
  );

  it("R6 DERIVED: gives the same reading whatever the letter case", () => {
    expect(readReply("THE INTERPRETER IS BOOKED.").kind).toBe("says_booked");
  });
});

describe("R6 asking back", () => {
  it.each(kinds)("R6: names the meeting date in words (%s)", (kind) => {
    const q = nextQuestion(full[kind], m1);
    expect(q).toMatch(/\bJan(uary)? 19\b|\b19 Jan(uary)?\b/);
    expect(q).not.toContain("2027-01-19");
  });

  it.each(["says_booked", "checking", "refused", "vague"] as const)("R6: asks exactly one question (%s)", (kind) => {
    expect(nextQuestion(full[kind], m1).split("?")).toHaveLength(2);
  });

  it("R6 DERIVED: asks at most one question about an offer the worker has to decide on", () => {
    expect(nextQuestion(full.other_offer, m1).split("?").length).toBeLessThanOrEqual(2);
  });

  it("R6: asks for the confirmation when the reply says it is booked", () => {
    expect(nextQuestion(full.says_booked, m1)).toMatch(/\b(who|confirm|name|agency)\b/i);
  });

  it("R6: asks for a date when the reply says they are checking", () => {
    expect(nextQuestion(full.checking, m1)).toMatch(/\b(when|what (date|day)|which (date|day))\b/i);
  });

  it("R6: asks for the reason and who decides when the reply refuses", () => {
    const q = nextQuestion(full.refused, m1);
    expect(q).toMatch(/\b(why|reason)\b/i);
    expect(q).toMatch(/\bwho\b/i);
  });

  it("R6: asks whether an interpreter is booked when the reply is vague", () => {
    const q = nextQuestion(full.vague, m1);
    expect(q).toMatch(/\binterpreter\b/i);
    expect(q).toMatch(/\b(booked|book)\b/i);
  });

  it("R8: does not accept an offer for the worker", () => {
    expect(nextQuestion(full.other_offer, m1)).not.toMatch(/\b(accepted|agreed|that works|sounds good|that is fine|that's fine)\b/i);
  });

  it.each(kinds)("R13: never says a law was broken (%s)", (kind) => {
    expect(nextQuestion(full[kind], m1)).not.toMatch(legalClaim);
  });

  it.each(kinds)("R13: never offers software as the interpreter (%s)", (kind) => {
    expect(nextQuestion(full[kind], m1)).not.toMatch(/\b(app|software|avatar|AI|computer|automatic|Askwith|Still Asking|Sign-Speak|IRIS)\b/i);
  });

  it("R6 DERIVED: does not ask for something the reply already gave", () => {
    const q = nextQuestion(reading("refused", { missing: ["who_decides"] }), m1);
    expect(q).toMatch(/\bwho\b/i);
    expect(q).not.toMatch(/\b(why|reason)\b/i);
  });

  it.each(zones)("R6: names the right day on a computer set to %s", (zone) => {
    inZone(zone, () => {
      expect(nextQuestion(full.vague, meeting("x", "2027-01-01"))).toMatch(/\bJan(uary)? 1\b|\b1 Jan(uary)?\b/);
      expect(nextQuestion(full.vague, meeting("y", "2028-02-29"))).toMatch(/\bFeb(ruary)? 29\b|\b29 Feb(ruary)?\b/);
    });
  });
});
