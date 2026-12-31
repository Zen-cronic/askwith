import { describe, expect, it } from "vitest";
import { dateInReply, factsMatch } from "./facts.ts";

describe("R7 holding back a signed clip", () => {
  it.each([
    ["a changed date and an added PM", "An ASL interpreter is booked for Tuesday, January 5 at 9.", "ASL interpreters are booked for Tuesday, January 4 at 9 PM."],
    ["only an added PM", "We meet at 9.", "We meet at 9 PM."],
    ["an added not", "It is booked", "It is not booked"],
    ["an added n't", "It is booked", "It isn't booked"],
    ["an added no", "There is budget.", "There is no budget."],
    ["a lost not", "It is not booked.", "It is booked."],
    ["a lost no", "No, that is fine.", "That is fine."],
    ["changed weekdays", "My team meets every Tuesday and Thursday at 9.", "My team meets every Monday and Wednesday at 9."],
    ["a lost month", "Every Tuesday in January.", "Every Tuesday."],
    ["an added date", "It is booked.", "It is booked for January 5."],
    ["an added number", "We need interpreters.", "We need two interpreters."],
    ["a changed number", "We need 2 interpreters.", "We need 3 interpreters."],
    ["swapped times", "Tuesday at 9:00 and Thursday at 10:00.", "Tuesday at 10:00 and Thursday at 9:00."],
    ["tomorrow for today", "I will answer today.", "I will answer tomorrow."],
    ["an empty read-back", "It is booked for January 5.", ""],
  ])("fails on %s", (_what, source, readBack) => {
    expect(factsMatch(source, readBack).ok).toBe(false);
  });

  it.each([
    ["Please book one for every Tuesday and Thursday in January.", "Please reserve one for every Tuesday and Thursday in January."],
    ["We will see what we can do.", "We'll see what we can do."],
    ["The interpreter is not booked yet. I will answer you by Monday, January 4.", "The interpreter isn't booked yet. I'll answer you by Monday, January 4th."],
    ["It is booked for January 5 at 9 a.m.", "At 9:00 AM on January 5th it is booked."],
    ["We may book two.", "We might book 2."],
  ])("passes %j read as %j", (source, readBack) => {
    expect(factsMatch(source, readBack)).toEqual({ ok: true, missing: [], added: [] });
  });

  it.each([
    ["The interpreter booked for Tuesday is not yet booked for Thursday.", "Tuesday is not booked while Thursday is."],
    ["Tuesday is not booked yet Thursday is.", "Tuesday is booked, not Thursday."],
    ["The one for Tuesday is not booked for Thursday.", "Tuesday is not booked yet Thursday is."],
    ["Tuesday and Thursday are not booked.", "Tuesday is booked and Thursday is not."],
  ])("holds the clip when a not may have moved: %j read as %j", (source, readBack) => {
    for (const { ok, missing, added } of [factsMatch(source, readBack), factsMatch(readBack, source)]) {
      expect(ok).toBe(false);
      expect(missing.length + added.length).toBeGreaterThan(0);
    }
  });

  it.each([
    ["The interpreter booked for Tuesday is not yet booked for Thursday.", "The interpreter booked for Tuesday isn't yet booked for Thursday."],
    ["It is not booked for Tuesday at 9:00.", "It isn't booked at 9:00 on Tuesday."],
    ["The interpreter is not yet booked for Tuesday.", "The interpreter isn't booked for Tuesday yet."],
  ])("still passes when the not clearly stays: %j read as %j", (source, readBack) => {
    expect(factsMatch(source, readBack)).toEqual({ ok: true, missing: [], added: [] });
  });

  it("names what was lost and what was added", () => {
    const result = factsMatch("It is booked for January 5.", "It is not booked for January 4.");
    expect(result.missing).toEqual(["January 5"]);
    expect(result.added).toEqual(["not", "January 4"]);
  });
});

describe("R6 a date the manager typed fills in the picker", () => {
  it("finds the date, this year or the next", () => {
    expect(dateInReply("I'll tell you by January 8.", "2026-12-30")).toBe("2027-01-08");
    expect(dateInReply("I'll tell you by January 8.", "2027-01-04")).toBe("2027-01-08");
    expect(dateInReply("I'll tell you soon.", "2027-01-04")).toBeUndefined();
  });
});
