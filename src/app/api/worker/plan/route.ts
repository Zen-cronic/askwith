import { statusOf } from "../../../../lib/record.ts";
import { refuseBlocked } from "../../../../server/clips.ts";
import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { text } from "../../../../server/input.ts";
import { change, workerView } from "../../../../server/views.ts";

// The worker approves the plan once: how many weekdays to wait, and the opening words.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "worker");
  const afterWeekdays = Number(body.afterWeekdays ?? 2);
  if (!Number.isInteger(afterWeekdays) || afterWeekdays < 1 || afterWeekdays > 10) throw new Problem(400, "check_input", "Pick between 1 and 10 weekdays.");
  const words = body.words === undefined || body.words === "" ? undefined : text(body.words, "The message", 500);
  if (words) refuseBlocked(words);
  return reply(workerView(await change(all.saved.id, all, ({ saved, events }) => {
    if (saved.meetings.every((m) => statusOf(m.id, events) === "stopped")) throw new Problem(409, "stopped", "You stopped asking, so there is nothing to plan.");
    return { plan: { afterWeekdays, words } };
  })));
});
