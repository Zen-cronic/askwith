import { randomUUID } from "node:crypto";
import { statusOf } from "@/lib/record";
import { dropJob } from "@/server/clips";
import { hash, jsonBody, open, Problem, reply, route } from "@/server/http";
import { meetingIds, text, yesOrNo } from "@/server/input";
import { readingFolder, store } from "@/server/store";
import { add, workerView } from "@/server/views";

export const maxDuration = 50;

// The worker answers an offer: take it for these meetings, or keep asking. Only the worker's link can do this.
export const POST = route(async (request) => {
  const all = await open(request, "worker");
  const { saved, events } = all;
  const body = await jsonBody(request);
  const accept = yesOrNo(body.accept, "The decision");
  const ids = meetingIds(body.meetingIds, saved.meetings);
  if (ids.some((id) => !["your_decision", "agreed_other"].includes(statusOf(id, events)))) throw new Problem(409, "no_offer", "There is no offer to decide on for one of these meetings.");
  const words = text(body.text, "Your answer", 2000);
  const reading = typeof body.reading === "string" ? await store().getJob(readingFolder(hash(body.reading))) : null;
  if (body.reading !== undefined && (reading?.kind !== "reading" || reading.state !== "done")) throw new Problem(409, "reading_not_ready", "The reading is not ready. Wait for it, or type instead.");
  const now = await add(all, { id: randomUUID(), at: new Date().toISOString(), meetingIds: ids, type: "decision", by: "worker", accept, text: words, signed: !!reading });
  if (reading) await dropJob(reading);
  return reply(workerView(now));
});
