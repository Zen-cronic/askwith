import { dateInReply } from "../../../../lib/facts.ts";
import { nextQuestion, readReply } from "../../../../lib/reply.ts";
import { statusOf } from "../../../../lib/record.ts";
import type { Meeting, RecordEvent } from "../../../../lib/types.ts";
import { jsonBody, open, Problem, reply, route } from "../../../../server/http.ts";
import { meetingIds, text } from "../../../../server/input.ts";
import { change, managerView, openMeetings, refuseStopped, stamp, todayFor } from "../../../../server/views.ts";

// Takes a typed reply and asks one question back. Whatever it says, it never books anything.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  const all = await open(request, "manager");
  const words = text(body.text, "Your reply", 2000);
  const reading = readReply(words);
  let about: Meeting | undefined;

  const now = await change(all.saved.id, all, (current) => {
    const { saved, events } = current;
    const still = openMeetings(saved, events);
    const rest = still.length ? still : saved.meetings.filter((m) => statusOf(m.id, events) !== "stopped");
    if (body.meetingIds === undefined && !rest.length) throw new Problem(409, "stopped", "The person who asked has stopped asking.");
    const ids = meetingIds(body.meetingIds, saved.meetings, rest);
    refuseStopped(current, ids);
    const added: RecordEvent[] = [{ ...stamp(ids), type: "reply", by: "manager", text: words, reading }];
    // The question names one date, so the record counts it for that meeting only.
    about = still.find((m) => ids.includes(m.id));
    if (about) added.push({ ...stamp([about.id]), type: "question", by: "app", text: nextQuestion(reading, about) });
    return { events: added };
  });
  return reply({
    kind: reading.kind,
    missing: reading.missing,
    question: about ? nextQuestion(reading, about) : null,
    meetingId: about?.id ?? null,
    suggestedDate: dateInReply(words, todayFor(now.saved)) ?? null, // only fills in the date picker
    view: managerView(now),
  });
});
