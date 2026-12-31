import { jsonBody, open, Problem, reply, route } from "@/server/http";
import { text } from "@/server/input";
import { refuseBlocked } from "@/server/clips";
import { store } from "@/server/store";
import { workerView } from "@/server/views";

// The worker approves the plan once: how many weekdays to wait, and the opening words.
export const POST = route(async (request) => {
  const all = await open(request, "worker");
  const body = await jsonBody(request);
  const afterWeekdays = Number(body.afterWeekdays ?? 2);
  if (!Number.isInteger(afterWeekdays) || afterWeekdays < 1 || afterWeekdays > 10) throw new Problem(400, "check_input", "Pick between 1 and 10 weekdays.");
  const words = body.words === undefined || body.words === "" ? undefined : text(body.words, "The message", 500);
  if (words) refuseBlocked(words);
  const plan = { afterWeekdays, words };
  await store().savePlan(all.saved.id, plan);
  return reply(workerView({ ...all, plan }));
});
