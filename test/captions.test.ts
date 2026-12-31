import { describe, expect, it } from "vitest";
import clips from "../src/data/sample-clips.json";
import { lineAt } from "../src/lib/captions.ts";
import { sample, sampleLines } from "../src/components/series.ts";

const lines = [
  { start: 0.3, end: 4, text: "First." },
  { start: 4.167, end: 8, text: "Second." },
];

describe("captions follow the signing", () => {
  it("shows the first line from the start, so the caption doesn't blink", () => {
    expect([0, 0.1, 0.3, 2].map((t) => lineAt(lines, t))).toEqual([0, 0, 0, 0]);
  });

  it("keeps a line up until the next one starts", () => {
    expect([3.99, 4, 4.1, 4.166].map((t) => lineAt(lines, t))).toEqual([0, 0, 0, 0]);
    expect([4.167, 6, 7.99].map((t) => lineAt(lines, t))).toEqual([1, 1, 1]);
  });

  it("doesn't show a line long before its signing starts", () => {
    const late = [{ start: 5, end: 8 }];
    expect([0, 4.4, 4.6, 5].map((t) => lineAt(late, t))).toEqual([-1, -1, 0, 0]);
  });

  it("clears soon after the last line ends, and shows nothing with no lines", () => {
    expect([8, 8.4, 8.5].map((t) => lineAt(lines, t))).toEqual([1, 1, -1]);
    expect(lineAt([], 1)).toBe(-1);
  });
});

describe("the sample's captions", () => {
  const returned = clips.find((c) => c.id === "request")!.readBack;

  it("uses the times IRIS 5 returned", () => {
    expect(returned.segments!.map((s) => s.text).join(" ")).toBe(returned.text);
    expect(sampleLines.map(({ start, end }) => [start, end])).toEqual([
      [0.3, 4],
      [4.167, 8],
    ]);
  });

  it("uses the words the worker approved", () => {
    expect(sampleLines.map((l) => l.text).join(" ")).toBe(sample.text);
  });
});
