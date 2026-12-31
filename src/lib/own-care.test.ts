import { describe, expect, it } from "vitest";
import { isBlockedSetting } from "./series.ts";

describe("R13 a person's own care", () => {
  it.each(["Discussing my new medication with my team", "Our son's treatment, care team", "A meeting with my medical team", "City Hospital. I need to discuss medication with the medical team treating me.", "The clinic staff looking after my daughter"])("stops for %j", (text) => {
    expect(isBlockedSetting(text)).toBe(true);
  });
  it.each(["Please book an interpreter for my medical staff meeting", "Team meeting about how my manager is treating me", "Hospital staff meeting, where my manager can see me sign", "A call with my IT specialist", "My nurse manager's weekly team meeting at the hospital", "Staff training on medication safety, City Hospital", "Meeting my team and our treatment of customers", "Town meeting on the water treatment plan"])(
    "does not stop for %j",
    (text) => expect(isBlockedSetting(text)).toBe(false),
  );
});
