import { randomUUID } from "node:crypto";
import { jsonBody, open, reply, route } from "@/server/http";
import { meetingIds } from "@/server/input";
import { add, openMeetings, workerView } from "@/server/views";

export const POST = route(async (request) => {
  const all = await open(request, "worker");
  const ids = meetingIds((await jsonBody(request)).meetingIds, all.saved.meetings, openMeetings(all.saved, all.events));
  return reply(workerView(await add(all, { id: randomUUID(), at: new Date().toISOString(), meetingIds: ids, type: "stopped", by: "worker" })));
});
