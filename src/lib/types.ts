export type Setting = "work" | "school" | "public";

// Dates are plain calendar days (YYYY-MM-DD) and times are HH:MM, both in the meeting's own place.
export type Series = {
  name: string;
  place: string;
  weekdays: number[]; // 0 is Sunday
  startTime: string;
  endTime: string;
  firstDate: string;
  lastDate: string;
};

export type Meeting = { id: string; date: string; startTime: string; endTime: string };

export type ReplyKind = "says_booked" | "checking" | "other_offer" | "refused" | "vague";

export type ReplyReading = {
  kind: ReplyKind;
  missing: ("confirmation" | "provider" | "answer_date" | "reason" | "who_decides")[];
  offer?: string; // the manager's own words for what they offered instead
};

type Base = { id: string; at: string; meetingIds: string[] };

// Everything that happened, in order. Status and counts are worked out from this list and nothing else.
export type RecordEvent =
  | (Base & { type: "request"; by: "worker"; text: string; signed: boolean })
  | (Base & { type: "reply"; by: "manager"; text: string; reading: ReplyReading })
  | (Base & { type: "question"; by: "app"; text: string })
  | (Base & { type: "booking"; by: "manager"; provider: string; humanInterpreter: true })
  | (Base & { type: "booking_cancelled"; by: "manager"; text: string })
  | (Base & { type: "promise"; by: "manager"; answerBy: string })
  | (Base & { type: "decision"; by: "worker"; accept: boolean; text: string; signed: boolean; replyId?: string })
  | (Base & { type: "follow_up"; by: "worker"; text: string; planned: boolean; submission?: string })
  | (Base & { type: "stopped"; by: "worker" });

export type MeetingStatus = "asked" | "still_asking" | "your_decision" | "agreed_other" | "booked" | "stopped";

export type Counts = { booked: number; without: number; timesAsked: number; messagesSaved: number };
