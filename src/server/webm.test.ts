import { describe, expect, it } from "vitest";
import { withLength } from "./webm.ts";

const el = (id: string, data: Buffer | number[]) => Buffer.concat([Buffer.from(id, "hex"), Buffer.from([0x80 | Buffer.from(data).length]), Buffer.from(data)]);
const open = (id: string, data: Buffer) => Buffer.concat([Buffer.from(id, "hex"), Buffer.from("01ffffffffffffff", "hex"), data]);
const block = (ms: number) => el("a3", [0x81, ms >> 8, ms & 255, 0x80, 1, 2, 3]);
const header = el("1a45dfa3", el("4282", [...Buffer.from("webm")]));
const info = (...more: Buffer[]) => el("1549a966", Buffer.concat([el("2ad7b1", [0x0f, 0x42, 0x40]), ...more]));
// Two open-ended clusters, as a browser writes them while recording.
const clusters = Buffer.concat([open("1f43b675", Buffer.concat([el("e7", [0]), block(0), block(40)])), open("1f43b675", Buffer.concat([el("e7", [0x13, 0x88]), block(0), block(40)]))]);

describe("R1 a clip recorded in the browser", () => {
  it("gets its length written in, and reads back the same", () => {
    const recorded = Buffer.concat([header, open("18538067", Buffer.concat([info(), clusters]))]);
    const fixed = withLength(recorded);
    expect(fixed.seconds).toBeCloseTo(5.08);
    expect(fixed.bytes.length).toBeGreaterThan(recorded.length);
    const again = withLength(fixed.bytes);
    expect(again.seconds).toBeCloseTo(5.08);
    expect(again.bytes).toBe(fixed.bytes);
    expect(fixed.bytes.subarray(-clusters.length).equals(clusters)).toBe(true);
  });

  it("leaves a clip alone when it already has a length", () => {
    const length = Buffer.alloc(8);
    length.writeDoubleBE(5080);
    const clip = Buffer.concat([header, open("18538067", Buffer.concat([info(el("4489", length)), clusters]))]);
    expect(withLength(clip)).toEqual({ bytes: clip, seconds: 5.08 });
  });

  it("trusts the pictures when the written length is too short", () => {
    const length = Buffer.alloc(8);
    length.writeDoubleBE(1);
    const clip = Buffer.concat([header, open("18538067", Buffer.concat([info(el("4489", length)), clusters]))]);
    expect(withLength(clip).seconds).toBeCloseTo(5.04);
  });

  it("gives back broken bytes unchanged", () => {
    for (const bytes of [Buffer.alloc(0), Buffer.from("webm"), header, Buffer.concat([header, Buffer.alloc(50)]), Buffer.concat([header, open("18538067", info())])]) {
      expect(withLength(bytes)).toEqual({ bytes, seconds: null });
    }
  });
});
