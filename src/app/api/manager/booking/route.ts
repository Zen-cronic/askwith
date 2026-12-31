import { randomUUID } from "node:crypto";
import { jsonBody, open, Problem, reply, route } from "@/server/http";
import { meetingIds, text } from "@/server/input";
import { add, managerView } from "@/server/views";

// The only place a booking is made: chosen dates, a named provider, and a human interpreter confirmed.
export const POST = route(async (request) => {
  const all = await open(request, "manager");
  const { saved } = all;
  const body = await jsonBody(request);
  if (body.humanInterpreter !== true) throw new Problem(400, "not_confirmed", "Please confirm that this is a human ASL interpreter.");
  const ids = meetingIds(body.meetingIds, saved.meetings);
  const provider = text(body.provider, "The name of the interpreter or agency", 120);
  if (!/\p{L}{2}/u.test(provider)) throw new Problem(400, "check_input", "Write the name of the interpreter or agency.");
  const now = await add(all, { id: randomUUID(), at: new Date().toISOString(), meetingIds: ids, type: "booking", by: "manager", provider, humanInterpreter: true });
  return reply(managerView(now));
});
