import { nextFollowUp, recordAsCsv } from "./demo-engine";
import { managerLink } from "./api";
import { useState } from "react";
import type { RecordEvent } from "@/lib/types";
import { dayLabel, eventText, meetings, stamp, today } from "./series";

const authors = { worker: "The worker", manager: "The manager", app: "Still Asking" };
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
function heading(event: RecordEvent) {
  const dates = meetings.filter((m) => event.meetingIds.includes(m.id)).map((m) => dayLabel(m.date, true));
  if (event.type === "request") return "The worker’s request for all " + dates.length + " meetings";
  return authors[event.by] + " " + actions[event.type] + " for " + dates.join(", ");
}

export function History({ events }: { events: RecordEvent[] }) {
  function save() {
    const body = recordAsCsv(meetings, events, "America/Toronto");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
    link.download = "still-asking.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <>
      <div className="actions">
        <button onClick={save}>Download record</button>
        <button onClick={() => window.print()}>Print</button>
      </div>
      <ol className="log">
        {events.map((event) => (
          <li key={event.id}>
            <small>{stamp(event.at)} ET</small>
            <strong>{heading(event)}</strong>
            <p>{eventText(event)}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

export type Plan = { afterWeekdays: number; words: string };

export function FollowUp({
  plan,
  events,
  meetingId,
  save,
  stop,
  prepare,
}: {
  plan?: Plan;
  events: RecordEvent[];
  meetingId: string;
  save: (plan: Plan) => void;
  stop: () => void;
  prepare: (text: string) => void;
}) {
  const [delay, setDelay] = useState(plan?.afterWeekdays ?? 2);
  const [words, setWords] = useState(plan?.words ?? "I am asking again about an ASL interpreter.");
  const [editing, setEditing] = useState(!plan);
  const [error, setError] = useState("");
  const meeting = meetings.find((m) => m.id === meetingId)!;
  const link = managerLink(events[0].id, meetingId);
  const next = nextFollowUp(meeting, events, today(), {
    timeZone: "America/Toronto",
    words,
    afterWeekdays: delay,
  });
  const promise = events.findLast((e) => e.type === "promise");
  return (
    <div className="stack">
      <h3>{dayLabel(meeting.date)}</h3>
      <p>Still Asking prepares the message. You send it yourself. Email isn’t sent automatically.</p>
      <div>
        <p>
          In this browser,{" "}
          <a href={link} target="_blank" rel="noopener">
            open the manager’s reply page
          </a>{" "}
          while this board is open.
        </p>
      </div>
      {promise && <p>The manager promised an answer by {dayLabel(promise.answerBy)}.</p>}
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
            <textarea rows={2} value={words} onChange={(e) => setWords(e.target.value)} />
          </label>
          <small>
            One plan covers all open meetings. If the manager promises a date, wait until the day after.
          </small>
        </>
      )}
      {next ? (
        <>
          <strong>
            {next.due <= today() ? "Follow-up ready" : "Next follow-up on " + dayLabel(next.due)}
          </strong>
          <p>{next.text}</p>
          {!editing && next.due <= today() && (
            <button
              className="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(next.text + "\n" + link);
                  prepare(next.text);
                } catch {
                  setError("Can’t copy automatically. Select the message above to copy it.");
                }
              }}
            >
              Copy and record message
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
          disabled={!words.trim()}
          onClick={() => {
            save({ afterWeekdays: delay, words });
            setEditing(false);
          }}
        >
          Approve plan
        </button>
      ) : (
        <button onClick={() => setEditing(true)}>Edit plan</button>
      )}
      <button onClick={stop}>Stop asking for all open meetings</button>
    </div>
  );
}
