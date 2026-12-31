"use client";

import { useEffect, useRef, useState } from "react";
import * as api from "./api";
import { Brand } from "./header";
import { Player } from "./media";
import { usePrivateView, useSharedVideo, Opening, PrivateLink } from "./private-view";
import { readReply } from "./demo-engine";
import { weekdays, weekdayOf } from "@/lib/dates";
import { dateInReply } from "@/lib/facts";
import type { MeetingStatus } from "@/lib/types";
import { Choice } from "./choice";
import { dayLabel, formatTime, isOpen, labels, roles, sampleReply, sample } from "./series";

export const pastLabel = "Went ahead with no interpreter booked";
export function Status({ state, past, person }: { state: MeetingStatus; past?: boolean; person: string }) {
  const booked = state === "booked";
  return (
    <span className="status">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="3" width="20" height="18" rx="5" strokeDasharray={booked ? undefined : "3.3 3"} />
        {booked && <path d="m7 12 3 3 7-7" />}
      </svg>
      {past
        ? pastLabel
        : state === "your_decision"
          ? person[0].toUpperCase() + person.slice(1) + " to decide"
          : labels[state]}
    </span>
  );
}

type Props = {
  view: api.ManagerView;
  token?: string;
  selected: string;
  select: (id: string) => void;
  send: (id: string, action: api.ManagerAction) => void | Promise<void>;
  decide?: () => void;
};
export function Manager({ view, token, selected, select, send, decide }: Props) {
  const meeting = view.meetings.find((m) => m.id === selected) || view.meetings[0];
  const { status, wentAheadWithout } = meeting;
  const { person, recipient } = roles[view.setting];
  const events = view.events.filter((e) => e.meetingIds.includes(meeting.id));
  const { video, text: requestText, captions } = view.request;
  const generated = !!video && video === sample.video;
  const { source, failed } = useSharedVideo("manager", token, !!video, generated ? video : null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = events.at(-1);
  const answer = events.findLast((e) => e.type === "reply");
  const reading = readReply(answer?.text || "");
  const asked = latest?.type === "question" && answer;
  const [mode, setMode] = useState<"reply" | "result" | "confirm">(
    latest?.type === "request" || latest?.type === "follow_up" ? "reply" : "result",
  );
  const [draft, setDraft] = useState(answer || !decide ? "" : sampleReply);
  const [provider, setProvider] = useState("");
  const [every, setEvery] = useState(false);
  const [deadline, setDeadline] = useState("");
  useEffect(() => {
    setDeadline(dateInReply(answer?.text || "", view.today) ?? "");
  }, [answer?.id, view.today]);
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
  const zone = view.timeZone === "America/Toronto" ? "ET" : view.timeZone.replaceAll("_", " ");
  const time = formatTime(meeting.startTime) + " – " + formatTime(meeting.endTime) + " " + zone;
  const days = new Intl.ListFormat("en").format(
    Array.from(new Set(view.meetings.map((m) => weekdays[weekdayOf(m.date)] + "s"))),
  );
  const scope = view.meetings.length + " meetings on " + days;
  const booking = events.findLast((e) => e.type === "booking");
  const active = !wentAheadWithout && (status === "asked" || status === "still_asking");
  // Someone who stopped asking hasn't refused an interpreter, so a booking can still be confirmed.
  const bookable = active || (status === "stopped" && !wentAheadWithout);
  const open = view.meetings.filter(isOpen);
  const choosable = open.length > 1 && open.includes(meeting);
  const booked = every && choosable ? open.map((m) => m.id) : [meeting.id];
  const showRequest = !decide || mode === "reply";
  async function post(action: api.ManagerAction) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await send(meeting.id, action);
      setMode("result");
      setDraft("");
    } catch (err) {
      setError(api.messageOf(err));
    } finally {
      setBusy(false);
    }
  }
  const confirm = (
    <button
      disabled={busy}
      className={mode === "result" ? "primary" : ""}
      onClick={() => {
        setEvery(false);
        setMode("confirm");
      }}
    >
      Confirm a booking
    </button>
  );
  return (
    <section className="phone" aria-labelledby="manager" data-mode={mode}>
      <h2 id="manager" tabIndex={-1} ref={focus}>
        {decide && showRequest ? (
          <>
            <span className="desktop-only">The {recipient}’s view</span>
            <span className="compact-only">Request from the {person}</span>
          </>
        ) : decide ? (
          "The " + recipient + "’s view"
        ) : (
          "ASL interpreter request"
        )}
      </h2>
      {showRequest &&
        (source ? (
          <>
            <Player
              source={source}
              generated={generated}
              lines={captions}
              label={"The " + person + "’s signed request"}
              fallback={requestText}
            />
            {captions.length ? (
              <details className="transcript">
                <summary>
                  Full request
                  {decide && view.meetings.length > 1 && " for " + view.meetings.length + " meetings"}
                </summary>
                <p>{requestText}</p>
              </details>
            ) : (
              <p className="incoming">{requestText}</p>
            )}
          </>
        ) : (
          <div className="incoming">
            {!decide && <strong>From the {person}</strong>}
            {video && <small role="status">{failed ? "Video unavailable." : "Loading video…"}</small>}
            <p>{requestText}</p>
          </div>
        ))}
      {!decide && (
        <div className="details">
          <strong>{view.series.name}</strong>
          <p>{view.series.place}</p>
          <small>{time}</small>
          {view.meetings.length > 1 && <p className="scope">{scope}</p>}
        </div>
      )}
      <div className="when" data-state={status}>
        <label className="picker">
          {status === "booked" ? "Booked for" : "Reply for"}
          <select
            aria-label="Meeting date"
            disabled={busy}
            id="meeting"
            value={meeting.id}
            onChange={(e) => {
              select(e.target.value);
              requestAnimationFrame(() => document.getElementById("meeting")?.focus({ preventScroll: true }));
            }}
          >
            {view.meetings.map((m) => (
              <option key={m.id} value={m.id}>
                {dayLabel(m.date)}
                {!decide && ", " + m.date.slice(0, 4)}
              </option>
            ))}
          </select>
        </label>
        {decide && (
          <div className="compact-only">
            <Status person={person} state={status} past={wentAheadWithout} />
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {wentAheadWithout ? (
        <h3 className={decide ? "desktop-only" : undefined}>{pastLabel}</h3>
      ) : mode === "reply" && active ? (
        <>
          {latest?.type === "follow_up" && <p>{latest.text}</p>}
          <div>
            <label htmlFor="manager-reply">{decide ? "The " + recipient + "’s reply" : "Your reply"}</label>
            <textarea
              id="manager-reply"
              maxLength={2000}
              disabled={busy}
              rows={decide ? 1 : 2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>
          <small className="notice">
            If the {person} asks for a signed version, your words go to Sign-Speak.
          </small>
          <div className="send">
            <button
              className="primary"
              disabled={busy || !draft.trim()}
              onClick={() => post({ type: "reply", text: draft })}
            >
              {busy ? "Sending…" : "Send reply"}
            </button>
            {confirm}
          </div>
        </>
      ) : mode === "confirm" && bookable ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!provider.trim()) return;
            post({ type: "booking", provider: provider.trim(), meetingIds: booked });
          }}
        >
          <h3>Confirm the booking</h3>
          <label>
            Interpreter or agency name
            <input required maxLength={120} value={provider} onChange={(e) => setProvider(e.target.value)} />
          </label>
          {choosable && (
            <Choice
              label="Meetings to confirm"
              options={["This meeting", "All " + open.length + " open meetings"]}
              chosen={every ? 1 : 0}
              choose={(i) => setEvery(i === 1)}
            />
          )}
          <label key={booked.join()} className="check">
            <input type="checkbox" required />
            I confirm a human ASL interpreter is booked for{" "}
            {booked.length > 1 ? "all " + booked.length + " open meetings" : date}.
          </label>
          <button className="primary" disabled={busy || !/\p{L}{2}/u.test(provider)}>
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
              <h3 className={decide ? "success desktop-only" : "success"}>{labels[status]}</h3>
              <div className="confirmed">
                <strong>
                  {date}, {time}
                </strong>
                <p>Provided by {booking.provider}</p>
              </div>
              <button
                disabled={busy}
                onClick={() => post({ type: "booking_cancelled", text: "The booking was cancelled." })}
              >
                Report cancellation
              </button>
            </>
          ) : status === "your_decision" ? (
            <>
              <p className="outgoing">{answer?.text}</p>
              <h3 className={decide ? "desktop-only" : undefined}>Waiting for the {person} to decide</h3>
              {decide && (
                <button className="compact-only primary" onClick={decide}>
                  Review the offer as the {person}
                </button>
              )}
            </>
          ) : !active ? (
            <>
              <h3>
                {status === "agreed_other"
                  ? "The " + person + " accepted your offer for this meeting."
                  : labels[status]}
              </h3>
              {bookable && confirm}
            </>
          ) : (
            <>
              {latest?.type === "decision" && <p className="incoming">{latest.text}</p>}
              {asked && (
                <>
                  <p className="outgoing">{answer.text}</p>
                  <div>
                    <small>Still Asking asks</small>
                    <h3>{latest.text}</h3>
                  </div>
                  {reading.kind === "checking" && (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        post({ type: "promise", answerBy: deadline });
                      }}
                    >
                      <label>
                        Answer by
                        <input
                          type="date"
                          required
                          min={view.today}
                          max={meeting.date}
                          value={deadline}
                          onChange={(e) => setDeadline(e.target.value)}
                        />
                      </label>
                      <button className="primary" disabled={busy}>
                        Confirm date
                      </button>
                    </form>
                  )}
                  {reading.kind === "refused" && reading.missing.length > 0 && (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        post({
                          type: "reply",
                          text: [reason, decider].filter(Boolean).join("\n"),
                        });
                      }}
                    >
                      {reading.missing.includes("reason") && (
                        <label>
                          Reason
                          <input required value={reason} onChange={(e) => setReason(e.target.value)} />
                        </label>
                      )}
                      {reading.missing.includes("who_decides") && (
                        <label>
                          Who decides?
                          <input required value={decider} onChange={(e) => setDecider(e.target.value)} />
                        </label>
                      )}
                      <small>If the {person} asks for a signed version, your words go to Sign-Speak.</small>
                      <button
                        className="primary"
                        disabled={
                          busy ||
                          (reading.missing.includes("reason") && !reason.trim()) ||
                          (reading.missing.includes("who_decides") && !decider.trim())
                        }
                      >
                        Send answer
                      </button>
                    </form>
                  )}
                </>
              )}
              {!asked && (
                <h3>
                  {latest?.type === "promise"
                    ? "Answer due " + dayLabel(latest.answerBy!)
                    : latest?.type === "decision"
                      ? "The " + person + " still needs an ASL interpreter."
                      : "No booking confirmed."}
                </h3>
              )}
              {(!asked || !["checking", "refused"].includes(reading.kind)) && confirm}
              <button onClick={() => setMode("reply")}>Write another reply</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function ManagerPage() {
  return <PrivateLink>{(token) => <RealManager key={token} token={token} />}</PrivateLink>;
}

function RealManager({ token }: { token: string }) {
  const { view, update, error } = usePrivateView(token, api.getManager);
  const [choice, select] = useState("");
  const selected =
    choice ||
    view?.meetings.find((m) => m.date >= view.today && ["asked", "still_asking"].includes(m.status))?.id ||
    view?.meetings[0].id;
  if (!view || !selected) return <Opening error={error} />;
  async function send(id: string, action: api.ManagerAction) {
    const meetingIds = [id];
    select(id);
    try {
      await write(meetingIds, action);
    } catch (err) {
      // A refused booking brings the newer list with it.
      if (err instanceof api.ApiError && err.view) update(err.view as api.ManagerView);
      throw err;
    }
  }
  async function write(meetingIds: string[], action: api.ManagerAction) {
    switch (action.type) {
      case "booking":
        update(
          await api.book(token, {
            meetingIds: action.meetingIds,
            provider: action.provider,
            humanInterpreter: true,
          }),
        );
        break;
      case "booking_cancelled":
        update(await api.cancelBooking(token, { meetingIds, text: action.text }));
        break;
      case "promise":
        update(await api.promiseDate(token, { meetingIds, answerBy: action.answerBy }));
        break;
      case "reply":
        update((await api.sendReply(token, { meetingIds, text: action.text })).view);
        break;
    }
  }
  return (
    <main className="preview">
      <Brand />
      {error && <p role="alert">{error}</p>}
      <Manager key={selected} {...{ token, view, selected, select, send }} />
    </main>
  );
}

export function ReplyPreview({ linkKey, initial }: { linkKey: string; initial: string }) {
  const [selected, select] = useState(initial);
  const [view, setView] = useState<api.ManagerView>();
  const [expired, setExpired] = useState(false);
  const connection = useRef<ReturnType<typeof api.joinPreview>>(null);
  useEffect(() => {
    const channel = api.joinPreview(linkKey, setView);
    connection.current = channel;
    const timer = setTimeout(() => setExpired(true), 2500);
    return () => {
      clearTimeout(timer);
      channel.close();
    };
  }, [linkKey]);
  if (!view)
    return <Opening error={expired ? "This link needs the original board open in the same browser." : ""} />;
  return (
    <main className="preview">
      <Brand />
      <Manager
        key={selected}
        {...{ view, selected, select }}
        send={async (id, action) => connection.current?.post(id, action)}
      />
    </main>
  );
}
