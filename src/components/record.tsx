import { nextFollowUp, recordAsCsv } from "./demo-engine";
import { downloadRecord, messageOf, type FollowUpInput, type Plan, type FollowUp as Schedule } from "./api";
import { useRef, useState } from "react";
import type { RecordEvent, Meeting, Setting } from "@/lib/types";
import { dayLabel, eventText, roles, stamp } from "./series";

const actions = {
  request: "requested",
  reply: "replied",
  question: "asked",
  booking: "confirmed",
  booking_cancelled: "reported a cancellation",
  promise: "promised a date",
  decision: "decided",
  follow_up: "prepared a follow-up",
  stopped: "stopped follow-ups",
};
function heading(event: RecordEvent, meetings: Meeting[], setting: Setting) {
  const { person, recipient } = roles[setting];
  const authors = { worker: "The " + person, manager: "The " + recipient, app: "Still Asking" };
  const dates = meetings.filter((m) => event.meetingIds.includes(m.id)).map((m) => dayLabel(m.date, true));
  if (event.type === "request")
    return (
      authors.worker + "’s request for " + dates.length + (dates.length === 1 ? " meeting" : " meetings")
    );
  return authors[event.by] + " " + actions[event.type] + " for " + dates.join(", ");
}

export function History({
  events,
  meetings,
  timeZone,
  setting,
  token,
}: {
  events: RecordEvent[];
  meetings: Meeting[];
  timeZone: string;
  setting: Setting;
  token?: string;
}) {
  const [error, setError] = useState("");
  async function save() {
    try {
      const body = token
        ? await downloadRecord(token)
        : new Blob([recordAsCsv(meetings, events, timeZone)], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(body);
      link.download = "still-asking.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (err) {
      setError(messageOf(err));
    }
  }
  return (
    <>
      <div className="actions">
        <button onClick={save}>Download record</button>
        <button onClick={() => window.print()}>Print</button>
      </div>
      {token && <small>Download it before the request is deleted, 14 days after the last meeting.</small>}
      {error && <p role="alert">{error}</p>}
      <ol className="log">
        {events.map((event) => (
          <li key={event.id}>
            <small>
              {stamp(event.at, timeZone)} {timeZone === "America/Toronto" ? "ET" : timeZone}
            </small>
            <strong>{heading(event, meetings, setting)}</strong>
            <p>{eventText(event)}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

export function FollowUp({
  plan,
  events,
  meeting,
  day,
  link,
  recipient,
  timeZone,
  scheduled,
  busy,
  save,
  stop,
  prepare,
}: {
  plan?: Partial<Plan>;
  events: RecordEvent[];
  meeting: Meeting;
  day: string;
  link?: string;
  recipient: string;
  timeZone: string;
  scheduled?: Schedule[];
  busy: boolean;
  save: (plan: Plan) => Promise<boolean>;
  stop: () => void;
  prepare: (message: FollowUpInput) => void;
}) {
  const [delay, setDelay] = useState(plan?.afterWeekdays ?? 2);
  const [words, setWords] = useState(plan?.words ?? "I am asking again about an ASL interpreter.");
  const [editing, setEditing] = useState(!plan);
  const [error, setError] = useState("");
  const next =
    scheduled && !editing
      ? scheduled[0]
      : nextFollowUp(meeting, events, day, { timeZone, words, afterWeekdays: delay });
  const promise = events.findLast((e) => e.type === "promise");
  const sending = useRef<FollowUpInput>(null);
  // Keeps the same id while the message stays the same, so trying again can't record it twice.
  function messageFor(text: string, meetingIds: string[]): FollowUpInput {
    const last = sending.current;
    if (last?.text === text && last.meetingIds.join() === meetingIds.join()) return last;
    return (sending.current = { submission: crypto.randomUUID(), planned: true, text, meetingIds });
  }
  return (
    <div className="stack">
      <p>You send each follow-up. Still Asking tells you when and writes it from the record.</p>
      <h3>{scheduled && !editing ? "All open meetings" : dayLabel(meeting.date)}</h3>
      {link && (
        <div>
          <p>
            {scheduled ? "You can " : "In this browser, "}
            <a href={link} target="_blank" rel="noopener">
              open the {recipient}’s reply page
            </a>{" "}
            {scheduled ? "" : "while this board is open."}
          </p>
        </div>
      )}
      {promise && (
        <p>
          The {recipient} promised an answer by {dayLabel(promise.answerBy)}.
        </p>
      )}
      {editing && (
        <>
          <label>
            After each request, wait
            <select value={delay} onChange={(e) => setDelay(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option value={n} key={n}>
                  {n} {n === 1 ? "weekday" : "weekdays"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Opening words
            <textarea rows={2} maxLength={500} value={words} onChange={(e) => setWords(e.target.value)} />
          </label>
          <small>
            One plan covers all open meetings. If the {recipient} promises a date, wait until the day after.
          </small>
        </>
      )}
      {next ? (
        <>
          <strong>{next.due <= day ? "Follow-up ready" : "Next follow-up on " + dayLabel(next.due)}</strong>
          <p>{next.text}</p>
          {!editing && link && next.due <= day && (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(next.text + "\n" + link);
                  prepare(messageFor(next.text, scheduled?.[0].meetingIds ?? [meeting.id]));
                } catch {
                  setError("Can’t copy automatically. Select the message above to copy it.");
                }
              }}
            >
              Copy message and add to record
            </button>
          )}
        </>
      ) : (
        <p>No follow-up is due before this meeting.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {editing ? (
        <button
          className="primary"
          disabled={busy || !words.trim()}
          onClick={async () => {
            if (await save({ afterWeekdays: delay, words })) setEditing(false);
          }}
        >
          Approve plan
        </button>
      ) : (
        <button onClick={() => setEditing(true)}>Edit plan</button>
      )}
      <button disabled={busy} onClick={stop}>
        Stop asking for all open meetings
      </button>
    </div>
  );
}
