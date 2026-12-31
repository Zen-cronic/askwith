import { randomUUID } from "node:crypto";
import { jsonBody, open, Problem, reply, route } from "@/server/http";
import { meetingIds, text } from "@/server/input";
import { add, followUps, openMeetings, workerView } from "@/server/views";

// Records a follow-up the worker has sent. Without words of their own, it is the one the plan prepared.
export const POST = route(async (request) => {
  const all = await open(request, "worker");
  const { saved, events } = all;
  const body = await jsonBody(request);
  const base = { id: randomUUID(), at: new Date().toISOString(), type: "follow_up", by: "worker" } as const;
  if (body.text !== undefined) {
    const ids = meetingIds(body.meetingIds, saved.meetings, openMeetings(saved, events));
    return reply(workerView(await add(all, { ...base, meetingIds: ids, text: text(body.text, "The message", 1000), planned: false })));
  }
  const due = followUps(all).find((f) => f.ready);
  if (!due) throw new Problem(409, "not_due", "No follow-up is due yet.");
  return reply(workerView(await add(all, { ...base, meetingIds: due.meetingIds, text: due.text, planned: true })));
});
