import { randomUUID } from "node:crypto";
import { jsonBody, open, Problem, reply, route } from "@/server/http";
import { day, meetingIds } from "@/server/input";
import { add, managerView, openMeetings, todayFor } from "@/server/views";

// A date the manager confirms they will answer by. It can't be after the meeting it is about.
export const POST = route(async (request) => {
  const all = await open(request, "manager");
  const { saved, events } = all;
  const body = await jsonBody(request);
  const answerBy = day(body.answerBy, "The date");
  if (answerBy < todayFor(saved)) throw new Problem(400, "check_input", "Pick today or a later date.");
  const inTime = openMeetings(saved, events).filter((m) => m.date >= answerBy);
  const ids = meetingIds(body.meetingIds, saved.meetings, inTime);
  if (saved.meetings.some((m) => ids.includes(m.id) && m.date < answerBy)) throw new Problem(400, "check_input", "That date is after one of the meetings. Pick an earlier date.");
  const now = await add(all, { id: randomUUID(), at: new Date().toISOString(), meetingIds: ids, type: "promise", by: "manager", answerBy });
  return reply(managerView(now));
});
