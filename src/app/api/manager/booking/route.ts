import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds, text } from "../../../../server/input.ts";
import { change, managerView, refuseStopped, stamp } from "../../../../server/views.ts";

// The only place a booking is made: chosen dates, a named provider, and a human interpreter confirmed.
export const POST = route(async (request) => {
  const all = await open(request, "manager");
  const body = await jsonBody(request);
  if (body.humanInterpreter !== true) throw new Problem(400, "not_confirmed", "Please confirm that this is a human ASL interpreter.");
  const ids = meetingIds(body.meetingIds, all.saved.meetings);
  const provider = text(body.provider, "The name of the interpreter or agency", 120);
  if (!/\p{L}{2}/u.test(provider)) throw new Problem(400, "check_input", "Write the name of the interpreter or agency.");
  return reply(managerView(await change(all.saved.id, all, (now) => {
    refuseStopped(now, ids);
    return { events: [{ ...stamp(ids), type: "booking", by: "manager", provider, humanInterpreter: true }] };
  })));
});
