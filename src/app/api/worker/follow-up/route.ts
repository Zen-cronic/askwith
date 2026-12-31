import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds, text } from "../../../../server/input.ts";
import { change, followUps, openMeetings, stamp, workerView } from "../../../../server/views.ts";

// Records a follow-up the worker has sent. The page makes one submission id per message, so a retry isn't a second message.
// "planned" means it is the one the plan prepared. Its words and dates must still be what the worker saw.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "worker");
  const submission = text(body.submission, "The submission id", 60);
  const words = text(body.text, "The message", body.planned === true ? 3000 : 1000);

  return reply(workerView(await change(all.saved.id, all, (now) => {
    if (now.events.some((e) => e.type === "follow_up" && e.submission === submission)) return null; // already recorded
    const view = () => ({ view: workerView(now) });
    if (body.planned === true) {
      const due = followUps(now).find((f) => f.ready);
      const seen = meetingIds(body.meetingIds, now.saved.meetings);
      if (due?.text !== words || due.meetingIds.join() !== seen.join()) {
        throw new Problem(409, "follow_up_changed", "This follow-up has changed, so nothing was recorded. Don't send the copied message. Check the new one first.", view());
      }
      return { events: [{ ...stamp(seen), type: "follow_up", by: "worker", text: words, planned: true, submission }] };
    }
    const asking = openMeetings(now.saved, now.events).map((m) => m.id);
    const ids = body.meetingIds === undefined ? asking : meetingIds(body.meetingIds, now.saved.meetings);
    if (!ids.length || ids.some((id) => !asking.includes(id))) throw new Problem(409, "not_asking", "You are no longer asking about one of these meetings.", view());
    return { events: [{ ...stamp(ids), type: "follow_up", by: "worker", text: words, planned: false, submission }] };
  })));
});
