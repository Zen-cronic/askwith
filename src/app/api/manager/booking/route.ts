import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds, text } from "../../../../server/input.ts";
import { change, managerView, stamp } from "../../../../server/views.ts";

// The only place a booking is made: chosen dates, a named provider, and a human interpreter confirmed.
// It also works for a meeting the worker stopped asking about. They haven't refused an interpreter.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "manager");
  if (body.humanInterpreter !== true) throw new Problem(400, "not_confirmed", "Please confirm that this is a human ASL interpreter.");
  const ids = meetingIds(body.meetingIds, all.saved.meetings);
  const provider = text(body.provider, "The name of the interpreter or agency", 120);
  if (!/\p{L}{2}/u.test(provider)) throw new Problem(400, "check_input", "Write the name of the interpreter or agency.");
  return reply(managerView(await change(all.saved.id, all, () => ({
    events: [{ ...stamp(ids), type: "booking", by: "manager", provider, humanInterpreter: true }],
  }))));
});
