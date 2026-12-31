// The sample board now uses the shared engine. Keep its UI adapter in one place.
import { statusOf } from "@/lib/record";
import type { Meeting, RecordEvent } from "@/lib/types";

export { readReply, nextQuestion } from "@/lib/reply";
export { countsOf as counts, recordAsCsv } from "@/lib/record";
export { nextFollowUp } from "@/lib/follow-up";
export { listMeetings, isBlockedSetting } from "@/lib/series";
export { factsMatch } from "@/lib/facts";

export function statuses(meetings: Meeting[], events: RecordEvent[]) {
  return Object.fromEntries(meetings.map((m) => [m.id, statusOf(m.id, events)]));
}
