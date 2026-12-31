import { randomUUID } from "node:crypto";
import { dateInReply } from "@/lib/facts";
import { nextQuestion, readReply } from "@/lib/reply";
import type { RecordEvent } from "@/lib/types";
import { jsonBody, open, reply, route } from "@/server/http";
import { meetingIds, text } from "@/server/input";
import { add, managerView, openMeetings, todayFor } from "@/server/views";

// Takes a typed reply and asks one question back. Whatever it says, it never books anything.
export const POST = route(async (request) => {
  const all = await open(request, "manager");
  const { saved, events } = all;
  const body = await jsonBody(request);
  const words = text(body.text, "Your reply", 2000);
  const still = openMeetings(saved, events);
  const ids = meetingIds(body.meetingIds, saved.meetings, still.length ? still : saved.meetings);
  const reading = readReply(words);
  const at = new Date().toISOString();
  const more: RecordEvent[] = [{ id: randomUUID(), at, meetingIds: ids, type: "reply", by: "manager", text: words, reading }];
  const about = still.find((m) => ids.includes(m.id));
  const question = about ? nextQuestion(reading, about) : null;
  // The question names one date, so the record counts it for that meeting only.
  if (about && question) more.push({ id: randomUUID(), at, meetingIds: [about.id], type: "question", by: "app", text: question });
  const now = await add(all, ...more);
  return reply({
    kind: reading.kind,
    missing: reading.missing,
    question,
    meetingId: about?.id ?? null,
    suggestedDate: dateInReply(words, todayFor(saved)) ?? null, // only fills in the date picker
    view: managerView(now),
  });
});
