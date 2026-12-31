import { afterEach, describe, expect, it, vi } from "vitest";
import { joinPreview } from "../src/components/api.ts";

afterEach(() => vi.useRealTimers());

const booking = { type: "booking", provider: "City Interpreters", meetingIds: ["a"] } as const;

describe("the sample's reply page waits for the board", () => {
  it("fails when the board never answers", async () => {
    vi.useFakeTimers();
    const page = joinPreview("no-board", () => {});
    const sent = page.post("a", { ...booking, meetingIds: ["a"] });
    const failed = expect(sent).rejects.toThrow("The board didn't answer. Keep it open in its tab, then try again.");
    await vi.advanceTimersByTimeAsync(3000);
    await failed;
    page.close();
  });

  it("finishes when the board takes it, and fails with the board's words when it doesn't", async () => {
    const board = new BroadcastChannel("board");
    let problem: string | undefined;
    board.onmessage = ({ data }) => data.action && board.postMessage({ sent: data.sent, problem });
    const page = joinPreview("board", () => {});
    await expect(page.post("a", { ...booking, meetingIds: ["a"] })).resolves.toBeUndefined();
    problem = "One of these meetings changed.";
    await expect(page.post("a", { ...booking, meetingIds: ["a"] })).rejects.toThrow(problem);
    page.close();
    board.close();
  });
});
