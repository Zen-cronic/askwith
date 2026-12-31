import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { day, meetingIds } from "../../../../server/input.ts";
import { change, managerView, openMeetings, refuseStopped, stamp, todayFor } from "../../../../server/views.ts";

// A date the manager confirms they will answer by. It can't be after the meeting it is about.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "manager");
  const answerBy = day(body.answerBy, "The date");
  if (answerBy < todayFor(all.saved)) throw new Problem(400, "check_input", "Pick today or a later date.");
  return reply(managerView(await change(all.saved.id, all, (now) => {
    const { meetings } = now.saved;
    const ids = meetingIds(body.meetingIds, meetings, openMeetings(now.saved, now.events).filter((m) => m.date >= answerBy));
    refuseStopped(now, ids);
    if (meetings.some((m) => ids.includes(m.id) && m.date < answerBy)) throw new Problem(400, "check_input", "That date is after one of the meetings. Pick an earlier date.");
    return { events: [{ ...stamp(ids), type: "promise", by: "manager", answerBy }] };
  })));
});
