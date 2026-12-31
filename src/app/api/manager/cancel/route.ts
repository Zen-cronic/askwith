import { statusOf } from "../../../../lib/record.ts";
import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds, text } from "../../../../server/input.ts";
import { change, managerView, stamp } from "../../../../server/views.ts";

export const POST = route(async (request) => {
  const all = await open(request, "manager");
  const body = await jsonBody(request);
  const ids = meetingIds(body.meetingIds, all.saved.meetings);
  const words = text(body.text, "What happened", 1000);
  return reply(managerView(await change(all.saved.id, all, ({ events }) => {
    if (ids.some((id) => statusOf(id, events) !== "booked")) throw new Problem(409, "not_booked", "One of these meetings has no booking to cancel.");
    return { events: [{ ...stamp(ids), type: "booking_cancelled", by: "manager", text: words }] };
  })));
});
