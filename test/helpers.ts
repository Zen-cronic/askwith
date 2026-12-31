import type { Meeting, MeetingStatus, RecordEvent, ReplyKind, ReplyReading, Series } from "../src/lib/types.ts";

// 2027-01-05 is a Tuesday.
export const series = (over: Partial<Series> = {}): Series => ({
  name: "Weekly team meeting",
  place: "Room 4",
  weekdays: [2],
  startTime: "10:00",
  endTime: "11:00",
  firstDate: "2027-01-05",
  lastDate: "2027-01-26",
  ...over,
});

export const meeting = (id: string, date: string): Meeting => ({ id, date, startTime: "10:00", endTime: "11:00" });
export const m1 = meeting("m1", "2027-01-19");
export const m2 = meeting("m2", "2027-01-26");
export const m3 = meeting("m3", "2027-02-02");
export const all = [m1, m2, m3];
const ids = all.map((m) => m.id);

export const reading = (kind: ReplyKind, over: Partial<ReplyReading> = {}): ReplyReading => ({ kind, missing: [], ...over });

let n = 0;
const base = (at: string, meetingIds: string[]) => ({ id: `e${++n}`, at: at.includes("T") ? at : `${at}T15:00:00.000Z`, meetingIds });

// Each builder takes a plain date (or full timestamp) and the meetings the event is about.
export const ev = {
  request: (at = "2027-01-04", about = ids, text = "Please book an ASL interpreter for our team meetings."): RecordEvent => ({ ...base(at, about), type: "request", by: "worker", text, signed: true }),
  reply: (r: ReplyReading, at = "2027-01-04", about = ids, text = "We'll see what we can do."): RecordEvent => ({ ...base(at, about), type: "reply", by: "manager", text, reading: r }),
  question: (at = "2027-01-04", about = ids, text = "Is an ASL interpreter booked for this meeting?"): RecordEvent => ({ ...base(at, about), type: "question", by: "app", text }),
  booking: (at = "2027-01-05", about = ids, provider = "Example Interpreting Agency"): RecordEvent => ({ ...base(at, about), type: "booking", by: "manager", provider, humanInterpreter: true }),
  cancelled: (at = "2027-01-06", about = ids, text = "The interpreter had to cancel."): RecordEvent => ({ ...base(at, about), type: "booking_cancelled", by: "manager", text }),
  promise: (answerBy: string, at = "2027-01-04", about = ids): RecordEvent => ({ ...base(at, about), type: "promise", by: "manager", answerBy }),
  decision: (accept: boolean, at = "2027-01-05", about = ids, text = accept ? "That works this time." : "No, I need an interpreter."): RecordEvent => ({ ...base(at, about), type: "decision", by: "worker", accept, text, signed: false }),
  followUp: (at = "2027-01-06", about = ids, planned = true, text = "I am asking again about an interpreter."): RecordEvent => ({ ...base(at, about), type: "follow_up", by: "worker", text, planned }),
  stopped: (at = "2027-01-06", about = ids): RecordEvent => ({ ...base(at, about), type: "stopped", by: "worker" }),
};

export const kinds: ReplyKind[] = ["says_booked", "checking", "other_offer", "refused", "vague"];
export const statuses: MeetingStatus[] = ["asked", "still_asking", "your_decision", "agreed_other", "booked", "stopped"];

export const legalClaim = /\b(law|laws|legal|legally|illegal|unlawful|lawsuit|violat\w*|discriminat\w*|ADA|Section 504)\b/i;

// Runs the body as if the computer were in another time zone, and checks the change really took effect.
export function inZone(zone: string, body: () => void) {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    if (Intl.DateTimeFormat().resolvedOptions().timeZone !== zone) throw new Error(`time zone ${zone} did not take effect`);
    body();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}
export const zones = ["America/Los_Angeles", "America/Toronto", "UTC", "Asia/Tokyo", "Pacific/Kiritimati"];
