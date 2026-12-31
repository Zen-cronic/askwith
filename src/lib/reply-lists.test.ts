import { describe, expect, it } from "vitest";
import { readReply } from "./reply.ts";

describe("R6 one no for a list of options", () => {
  it.each(["Captions and automatic transcripts are unavailable.", "Live captions, printed notes or a full video recording aren't possible.", "We can't do captions or detailed written notes."])("offers nothing: %j", (text) => {
    expect(readReply(text).kind).not.toBe("other_offer");
  });
  it.each(["Captions are unavailable and we can send notes.", "We can't do captions, we can share notes.", "Captions and automatic transcripts are available."])("still sees the offer: %j", (text) => {
    expect(readReply(text)).toMatchObject({ kind: "other_offer", offer: text });
  });
});
