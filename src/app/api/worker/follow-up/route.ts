import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds, text } from "../../../../server/input.ts";
import { change, followUps, openMeetings, stamp, workerView } from "../../../../server/views.ts";

// Records a follow-up the worker has sent. Without words of their own, it is the one the plan prepared.
export const POST = route(async (request) => {
  const all = await open(request, "worker");
  const body = await jsonBody(request);
  const words = body.text === undefined ? null : text(body.text, "The message", 1000);

  return reply(workerView(await change(all.saved.id, all, (now) => {
    if (words === null) {
      const due = followUps(now).find((f) => f.ready);
      if (!due) throw new Problem(409, "not_due", "No follow-up is due.");
      return { events: [{ ...stamp(due.meetingIds), type: "follow_up", by: "worker", text: due.text, planned: true }] };
    }
    const asking = openMeetings(now.saved, now.events).map((m) => m.id);
    const ids = body.meetingIds === undefined ? asking : meetingIds(body.meetingIds, now.saved.meetings);
    if (!ids.length || ids.some((id) => !asking.includes(id))) throw new Problem(409, "not_asking", "You are no longer asking about one of these meetings.");
    const last = now.events.at(-1);
    if (last?.type === "follow_up" && last.text === words && last.meetingIds.join() === ids.join()) return null; // sent twice by mistake
    return { events: [{ ...stamp(ids), type: "follow_up", by: "worker", text: words, planned: false }] };
  })));
});
