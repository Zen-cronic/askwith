import { Room, WorkerSeat, MeetingArt } from "./look-art";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ManagerAction, ManagerView } from "./api";
import { Status } from "./manager";
import { Player } from "./media";
import { factsIn } from "@/lib/facts";
import { dayLabel, replyClip, roles, sampleReply } from "./series";

const last = 5;

// The sample, one thing at a time. Each step is a picture, a sentence and one main button.
export function Guide({
  view,
  source,
  send,
  open,
}: {
  view: ManagerView;
  source: string;
  send: (id: string, action: ManagerAction) => void;
  open: (newRequest?: boolean) => void;
}) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState(sampleReply);
  const [confirming, setConfirming] = useState(false);
  const [provider, setProvider] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  const meeting = view.meetings[0];
  const { person, recipient } = roles[view.setting];
  const events = view.events.filter((e) => e.meetingIds.includes(meeting.id));
  const reply = events.findLast((e) => e.type === "reply")?.text || "";
  const question = events.findLast((e) => e.type === "question")?.text;
  const clip = replyClip(reply);
  const booked = view.meetings.filter((m) => m.status === "booked").length;
  const next = (label: string) => (
    <button className="primary guide-next" onClick={() => setStep(step + 1)}>
      {label}
    </button>
  );
  const message = (from: string, text: string) => (
    <div className="guide-message">
      <strong>From the {from}</strong>
      <p>{text}</p>
    </div>
  );
  const page = (title: string, picture: ReactNode, words: ReactNode) => (
    <main className="wrap guide" data-step={step}>
      <div className="guide-words">
        <p className="guide-step">
          Step {step} of {last}
          <span className="progress" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} className={n <= step ? "reached" : undefined} />
            ))}
          </span>
        </p>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {step === 1 && <WorkerSeat />}
        {words}
      </div>
      <div className="guide-picture">
        {(step === 2 || step === 4) && <Room beat={step === 2 ? 1 : 2} />}
        {picture}
      </div>
    </main>
  );
  if (step === 1)
    return page(
      `A Deaf ${person} signs one request`,
      <Player
        source={source}
        generated
        autoPlay
        lines={view.request.captions}
        label={`The ${person}’s signed request`}
        fallback={view.request.text}
      />,
      <>
        <p>
          Sign-Speak’s IRIS 5 turns the signing into English. The {person}{" "}
          approves the words before the {recipient} sees them.
        </p>
        {next(`See the ${recipient}’s page`)}
      </>,
    );
  if (step === 2)
    return page(
      `The ${recipient} gives a vague reply`,
      message(person, view.request.text),
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          send(meeting.id, { type: "reply", text: draft });
          setStep(3);
        }}
      >
        <label>
          The {recipient}’s reply for {dayLabel(meeting.date)}
          <textarea
            rows={2}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button className="primary guide-next" disabled={!draft.trim()}>
          Send reply
        </button>
      </form>,
    );
  if (step === 3)
    return clip?.shown && clip.video
      ? page(
          `The ${person} gets the reply in ASL`,
          <Player
            source={clip.video}
            generated
            autoPlay
            lines={[{ start: 0, end: 60, text: reply }]}
            label="The signed reply"
            fallback={reply}
          />,
          <>
            <p>
              A signing avatar signs the {recipient}’s words. IRIS 5 reads the
              signing back before the {person} sees it. If a date or time comes
              back changed, the {person} gets text only.
              {!factsIn(reply).length && " This reply has none to compare."}
            </p>
            <p>
              What IRIS 5 read on December 30: <strong>{clip.readBack}</strong>
            </p>
            {next("See the next question")}
          </>,
        )
      : page(
          `The ${person} gets the reply`,
          message(recipient, reply),
          <>
            <p>
              The {person} can ask for a reply in ASL. This sample has signing
              for the first reply only.
            </p>
            {next("See the next question")}
          </>,
        );
  if (step === 4)
    return page(
      `The ${recipient} is asked for a clear answer`,
      <>
        {message(recipient, reply)}
        <div className="guide-question">
          <strong>Still Asking asks the {recipient}</strong>
          <p>{question}</p>
        </div>
      </>,
      confirming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(meeting.id, {
              type: "booking",
              provider: provider.trim(),
              meetingIds: [meeting.id],
            });
            setStep(5);
          }}
        >
          <label>
            Interpreter or agency name
            <input
              autoFocus
              required
              maxLength={120}
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </label>
          <label className="check">
            <input type="checkbox" required />I confirm a human ASL interpreter
            is booked for {dayLabel(meeting.date)}.
          </label>
          <button
            className="primary guide-next"
            disabled={!/\p{L}{2}/u.test(provider)}
          >
            Confirm booking
          </button>
        </form>
      ) : (
        <>
          <p>
            A reply alone doesn’t count as a booking. A confirmed human
            interpreter does.
          </p>
          <button
            className="primary guide-next"
            onClick={() => setConfirming(true)}
          >
            Confirm a booking
          </button>
        </>
      ),
    );
  return page(
    `${booked} booked. ${view.meetings.length - booked} still open.`,
    <ul className="guide-meetings">
      {view.meetings.map((m) => (
        <li key={m.id} className="slot" data-state={m.status}>
          <time dateTime={m.date}>
            {dayLabel(m.date).slice(0, 3)} {dayLabel(m.date, true)}
          </time>
          <MeetingArt state={m.wentAheadWithout ? "past" : m.status} filled={m.status === "booked" && !m.wentAheadWithout} />
          <Status person={person} state={m.status} past={m.wentAheadWithout} />
        </li>
      ))}
    </ul>,
    <>
      <p>
        The {person} signed once. The other {view.meetings.length - booked}{" "}
        meetings stay open until an interpreter is booked or the {person}{" "}
        decides otherwise.
      </p>
      <button className="primary guide-next" onClick={() => open(true)}>
        Sign your own request
      </button>
      <button onClick={() => open()}>Open the full board</button>
    </>,
  );
}
