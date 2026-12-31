import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds } from "../../../../server/input.ts";
import { change, openMeetings, stamp, workerView } from "../../../../server/views.ts";

// Stops asking about these meetings, or about all that are still open. A booked meeting has nothing to stop.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "worker");
  return reply(workerView(await change(all.saved.id, all, ({ saved, events }) => {
    const asking = openMeetings(saved, events).map((m) => m.id);
    const ids = body.meetingIds === undefined ? asking : meetingIds(body.meetingIds, saved.meetings).filter((id) => asking.includes(id));
    if (!ids.length) throw new Problem(409, "not_asking", "You are not asking about these meetings.");
    return { events: [{ ...stamp(ids), type: "stopped", by: "worker" }] };
  })));
});
