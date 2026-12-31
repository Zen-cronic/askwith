import { statusOf } from "../../../../lib/record.ts";
import { dropJob, rememberUpload } from "../../../../server/clips.ts";
import { hash, jsonBody, open, Problem, reply, route, stillThere } from "../../../../server/http.ts";
import { meetingIds, text, yesOrNo } from "../../../../server/input.ts";
import { readingFolder, store } from "../../../../server/store.ts";
import { change, stamp, workerView } from "../../../../server/views.ts";

export const maxDuration = 50;

// The worker answers one offer: take it for these meetings, or keep asking. Only the worker's link can do this.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "worker");
  const accept = yesOrNo(body.accept, "The decision");
  const replyId = text(body.reply, "The offer you are answering", 60);
  const words = text(body.text, "Your answer", 2000);
  const ids = meetingIds(body.meetingIds, all.saved.meetings);
  const reading = typeof body.reading === "string" ? await store().getJob(readingFolder(hash(body.reading))) : null;
  if (body.reading !== undefined && (reading?.kind !== "reading" || reading.state !== "done")) throw new Problem(409, "reading_not_ready", "The reading is not ready. Wait for it, or type instead.");

  const now = await change(all.saved.id, all, (current) => {
    for (const id of ids) {
      if (!["your_decision", "agreed_other"].includes(statusOf(id, current.events))) throw new Problem(409, "no_offer", "There is no offer to decide on for one of these meetings.", { view: workerView(current) });
      const offer = current.events.findLast((e) => e.type === "reply" && e.reading.kind === "other_offer" && e.meetingIds.includes(id));
      if (offer?.id !== replyId) throw new Problem(409, "newer_offer", "A newer offer has arrived. Please look at it before you decide.", { view: workerView(current) });
    }
    return { events: [{ ...stamp(ids), type: "decision", by: "worker", accept, text: words, signed: !!reading, replyId }] };
  });
  if (reading) {
    const left = await rememberUpload(all.saved, reading);
    await dropJob(reading);
    if (left && !(await store().getRequest(all.saved.id))) await dropJob(left); // deleted meanwhile, so nothing stays behind
    await stillThere(all.saved.id);
  }
  return reply(workerView(now));
});
