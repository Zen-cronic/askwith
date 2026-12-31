import { describe, expect, it } from "vitest";
import { isBlockedSetting } from "./series.ts";

describe("R13 a person's own care", () => {
  it.each(["Discussing my new medication with my team", "Our son's treatment, care team", "A meeting with my medical team"])("stops for %j", (text) => {
    expect(isBlockedSetting(text)).toBe(true);
  });
  it.each(["A call with my IT specialist", "My nurse manager's weekly team meeting at the hospital", "Staff training on medication safety, City Hospital", "Meeting my team and our treatment of customers", "Town meeting on the water treatment plan"])(
    "does not stop for %j",
    (text) => expect(isBlockedSetting(text)).toBe(false),
  );
});
