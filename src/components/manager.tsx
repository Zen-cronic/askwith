import { useEffect, useRef, useState } from "react";
import { joinPreview, type ManagerData } from "./api";
import { Player } from "./media";
import type { Meeting, MeetingStatus, RecordEvent } from "@/lib/types";
import { dayLabel, labels, meetings, sampleReply, today, type Entry } from "./series";

export function Status({ state }: { state: MeetingStatus }) {
  const booked = state === "booked";
  return (
    <span className="status">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" strokeDasharray={booked ? undefined : "3.3 3"} />
        {booked && <path d="m7 12 3 3 7-7" />}
      </svg>
      {labels[state]}
    </span>
  );
}

type Props = {
  meeting: Meeting;
  status: MeetingStatus;
  events: RecordEvent[];
  select: (id: string) => void;
  post: (entry: Extract<Entry, { by: "manager" }>) => void;
  reply: (text: string) => void;
  requestText: string;
  viewVideo?: () => void;
  decide?: () => void;
};

export function Manager({
  meeting,
  status,
  events,
  select,
  post,
  reply,
  requestText,
  viewVideo,
  decide,
}: Props) {
  const latest = events.at(-1);
  const answer = events.findLast((e) => e.type === "reply");
  const asked = latest?.type === "question" && answer;
  const [mode, setMode] = useState<"reply" | "result" | "confirm">(
    latest?.type === "request" || latest?.type === "follow_up" ? "reply" : "result",
  );
  const [draft, setDraft] = useState(answer || !decide ? "" : sampleReply);
  const [provider, setProvider] = useState("");
  const [deadline, setDeadline] = useState("");
  const [reason, setReason] = useState("");
  const [decider, setDecider] = useState("");
  const focus = useRef<HTMLHeadingElement>(null);
  const previous = useRef(mode);
  useEffect(() => {
    if (latest) setMode(latest.type === "request" || latest.type === "follow_up" ? "reply" : "result");
  }, [latest?.id]);
  useEffect(() => {
    if (mode !== previous.current) focus.current?.focus({ preventScroll: true });
    previous.current = mode;
  }, [mode]);
  const date = dayLabel(meeting.date);
  const booking = events.findLast((e) => e.type === "booking");
  const active = status === "asked" || status === "still_asking";
  const showRequest =
    mode !== "confirm" && (!asked || !["refused", "checking"].includes(answer.reading.kind));
  function submit(text: string) {
    reply(text);
    setMode("result");
    setDraft("");
  }
  const confirm = (
    <button className={mode === "result" ? "primary" : ""} onClick={() => setMode("confirm")}>
      Confirm a booking
    </button>
  );
  return (
    <section className="phone" aria-labelledby="manager" data-mode={mode}>
      <h2 id="manager" tabIndex={-1} ref={focus}>
        The manager’s reply
      </h2>
      {showRequest && (
        <div className="incoming">
          <strong>From the worker</strong>
          <p>{requestText}</p>
          {viewVideo && <button onClick={viewVideo}>Watch ASL request</button>}
        </div>
      )}
      <div className="when" data-state={status}>
        <label className="picker">
          Team meeting
          <select
            id="meeting"
            value={meeting.id}
            onChange={(e) => {
              select(e.target.value);
              requestAnimationFrame(() => document.getElementById("meeting")?.focus({ preventScroll: true }));
            }}
          >
            {meetings.map((m) => (
              <option key={m.id} value={m.id}>
                {dayLabel(m.date)}
              </option>
            ))}
          </select>
        </label>
        <div className="compact-only">
          <Status state={status} />
        </div>
      </div>
      {mode === "reply" && active ? (
        <>
          {latest?.type === "follow_up" && <p>{latest.text}</p>}
          <div>
            <label htmlFor="manager-reply">Your reply</label>
            <textarea id="manager-reply" rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </div>
          <button className="primary" disabled={!draft.trim()} onClick={() => submit(draft)}>
            Send reply
          </button>
          {confirm}
        </>
      ) : mode === "confirm" && active ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!provider.trim()) return;
            post({ type: "booking", by: "manager", humanInterpreter: true, provider: provider.trim() });
            setMode("result");
          }}
        >
          <h3>Confirm the booking</h3>
          <label>
            Interpreter or agency name
            <input required value={provider} onChange={(e) => setProvider(e.target.value)} />
          </label>
          <label key={meeting.id} className="check">
            <input type="checkbox" required />I confirm a human ASL interpreter is booked for {date}.
          </label>
          <button className="primary" disabled={!provider.trim()}>
            Confirm booking
          </button>
          <button type="button" onClick={() => setMode(asked ? "result" : "reply")}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="stack" aria-live="polite">
          {status === "booked" && booking ? (
            <>
              <h3 className="success">{labels[status]}</h3>
              <p>
                {date}
                <br />
                Provided by {booking.provider}
              </p>
              <button
                onClick={() =>
                  post({ type: "booking_cancelled", by: "manager", text: "The booking was cancelled." })
                }
              >
                Report cancellation
              </button>
            </>
          ) : status === "your_decision" ? (
            <>
              <p className="outgoing">{answer?.text}</p>
              <h3 className={decide ? "desktop-only" : undefined}>Waiting for the worker to decide</h3>
              {decide && (
                <button className="compact-only primary" onClick={decide}>
                  Review the offer as the worker
                </button>
              )}
            </>
          ) : !active ? (
            <h3>
              {status === "agreed_other"
                ? "The worker accepted your offer for this meeting."
                : labels[status]}
            </h3>
          ) : (
            <>
              {latest?.type === "decision" && <p className="incoming">{latest.text}</p>}
              {asked && (
                <>
                  <p className="outgoing">{answer.text}</p>
                  <h3>{latest.text}</h3>
                  {answer.reading.kind === "checking" && (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        post({ type: "promise", by: "manager", answerBy: deadline });
                      }}
                    >
                      <label>
                        Answer by
                        <input
                          type="date"
                          required
                          min={today()}
                          max={meeting.date}
                          value={deadline}
                          onChange={(e) => setDeadline(e.target.value)}
                        />
                      </label>
                      <button className="primary">Save date</button>
                    </form>
                  )}
                  {answer.reading.kind === "refused" && answer.reading.missing.length > 0 && (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        post({
                          type: "reply",
                          by: "manager",
                          text: [reason, decider].filter(Boolean).join("\n"),
                          reading: { kind: "refused", missing: [] },
                        });
                      }}
                    >
                      {answer.reading.missing.includes("reason") && (
                        <label>
                          Reason
                          <input required value={reason} onChange={(e) => setReason(e.target.value)} />
                        </label>
                      )}
                      {answer.reading.missing.includes("who_decides") && (
                        <label>
                          Who decides?
                          <input required value={decider} onChange={(e) => setDecider(e.target.value)} />
                        </label>
                      )}
                      <button
                        className="primary"
                        disabled={
                          (answer.reading.missing.includes("reason") && !reason.trim()) ||
                          (answer.reading.missing.includes("who_decides") && !decider.trim())
                        }
                      >
                        Save answer
                      </button>
                    </form>
                  )}
                </>
              )}
              {!asked && (
                <h3>
                  {latest?.type === "promise"
                    ? "Answer due " + dayLabel(latest.answerBy)
                    : latest?.type === "decision"
                      ? "The worker still needs an ASL interpreter."
                      : "No booking confirmed."}
                </h3>
              )}
              {(!asked || !["checking", "refused"].includes(answer.reading.kind)) && confirm}
              <button onClick={() => setMode("reply")}>Write another reply</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function ReplyPreview({ linkKey, initial }: { linkKey: string; initial: string }) {
  const [selected, select] = useState(initial);
  const [data, setData] = useState<ManagerData>();
  const [expired, setExpired] = useState(false);
  const [watch, setWatch] = useState(false);
  const connection = useRef<ReturnType<typeof joinPreview> | null>(null);
  useEffect(() => {
    const channel = joinPreview(linkKey, setData);
    connection.current = channel;
    const timer = setTimeout(() => setExpired(true), 2500);
    return () => {
      clearTimeout(timer);
      channel.close();
    };
  }, [linkKey]);
  const meeting = meetings.find((m) => m.id === selected);
  if (!data || !meeting)
    return (
      <main className="preview">
        <p role="status">
          {expired
            ? "This link needs the original board open in the same browser. Ask the worker for a new link."
            : "Opening the request…"}
        </p>
      </main>
    );
  return (
    <main className="preview">
      <Manager
        key={meeting.id}
        meeting={meeting}
        status={data.states[selected]}
        requestText={data.text}
        events={data.events.filter((e) => e.meetingIds.includes(selected))}
        select={select}
        post={(entry) => connection.current?.post({ type: "post", id: selected, entry })}
        reply={(text) => connection.current?.post({ type: "reply", id: selected, text })}
        viewVideo={data.video ? () => setWatch(!watch) : undefined}
      />
      {watch && data.video && <Player source={data.video} label={data.text} generated={data.generated} />}
    </main>
  );
}
