import { randomUUID } from "node:crypto";
import { statusOf } from "@/lib/record";
import { jsonBody, open, Problem, reply, route } from "@/server/http";
import { meetingIds, text } from "@/server/input";
import { add, managerView } from "@/server/views";

export const POST = route(async (request) => {
  const all = await open(request, "manager");
  const { saved, events } = all;
  const body = await jsonBody(request);
  const ids = meetingIds(body.meetingIds, saved.meetings);
  if (ids.some((id) => statusOf(id, events) !== "booked")) throw new Problem(409, "not_booked", "One of these meetings has no booking to cancel.");
  const now = await add(all, { id: randomUUID(), at: new Date().toISOString(), meetingIds: ids, type: "booking_cancelled", by: "manager", text: text(body.text, "What happened", 1000) });
  return reply(managerView(now));
});
