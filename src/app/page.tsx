"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { RecordEvent } from "@/lib/types";
import { readReply, nextQuestion, counts, statuses } from "@/components/demo-engine";
import { sharePreview } from "@/components/api";
import { Manager, ReplyPreview, Status } from "@/components/manager";
import { Player, Composer } from "@/components/media";
import { History, FollowUp, type Plan } from "@/components/record";
import {
  dayLabel,
  eventFor,
  firstEvent,
  formatTime,
  initialRequest,
  meetings,
  replyClip,
  sample,
  type Entry,
  type Request,
} from "@/components/series";

const titles = {
  new: "New request",
  record: "Request record",
  plan: "Follow-up plan",
  answer: "The worker’s answer",
  video: "Signed request",
  reply: "The manager’s reply",
};
type Panel = keyof typeof titles;

function Dialog({ panel, close, children }: { panel: Panel; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const opener = dialog.ownerDocument.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close}>
      <header>
        <h2 id="dialog-title">{titles[panel]}</h2>
        <button aria-label="Close" onClick={close}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 5 14 14M19 5 5 19" />
          </svg>
        </button>
      </header>
      {children}
    </dialog>
  );
}

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 42 40" fill="none" aria-hidden="true">
      <path
        fill="currentColor"
        d="M2 12a10 10 0 0 1 10-10h12a10 10 0 0 1 10 10v7a10 10 0 0 1-10 10H13L3 36V23a9 9 0 0 1-1-4Z"
      />
      <path
        fill="var(--action)"
        stroke="currentColor"
        strokeWidth="2.5"
        d="M12 19a9 9 0 0 1 9-9h10a9 9 0 0 1 9 9v18l-8-5H21a9 9 0 0 1-9-9Z"
      />
      <path
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        d="M22 19c0-5 9-5 8 0 0 2-4 2-4 4M26 27h.01"
      />
    </svg>
  );
}

export default function Home() {
  const [link, setLink] = useState<string[] | null>();
  useEffect(() => {
    function syncLink() {
      setLink(location.hash.startsWith("#reply/") ? location.hash.split("/") : null);
    }
    syncLink();
    window.addEventListener("hashchange", syncLink);
    return () => window.removeEventListener("hashchange", syncLink);
  }, []);
  if (link === undefined) return <main className="wrap" aria-busy="true" />;
  return link ? <ReplyPreview key={link[1]} linkKey={link[1]} initial={link[2]} /> : <Board />;
}

function Board() {
  const [request, setRequest] = useState<Request>(initialRequest);
  const [record, setRecord] = useState<RecordEvent[]>(() => [firstEvent(initialRequest)]);
  const [selected, setSelected] = useState(meetings[0].id);
  const [panel, setPanel] = useState<Panel>();
  const [plan, setPlan] = useState<Plan>();
  const [decision, setDecision] = useState<Pick<Request, "text" | "signed">>();
  const [writing, setWriting] = useState(false);

  const meeting = meetings.find((m) => m.id === selected)!;
  const events = record.filter((e) => e.meetingIds.includes(selected));
  const reply = events.findLast((e) => e.type === "reply");
  const clip = reply && replyClip(reply.text);
  const state = statuses(meetings, record);
  const status = state[selected];
  const totals = counts(meetings, record);
  const source = request.sample ? sample.shown && sample.video : request.video;
  const waiting = status === "your_decision";
  const last = events.at(-1)!;
  useEffect(() => {
    if (panel) document.querySelectorAll<HTMLVideoElement>("main video").forEach((el) => el.pause());
  }, [panel]);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    return sharePreview(
      record[0].id,
      {
        text: request.text,
        generated: request.sample,
        video: request.share && source ? source : undefined,
        events: record,
        states: state,
      },
      (action) => {
        if (action.type === "open") return;
        const target = meetings.find((m) => m.id === action.id);
        if (!target) return;
        const current = state[target.id];
        if (current === "booked" && (action.type !== "post" || action.entry.type !== "booking_cancelled"))
          return;
        if (current !== "booked" && !["asked", "still_asking"].includes(current)) return;
        if (action.type === "reply") read(action.text, target);
        else if (action.entry.by === "manager") add(target.id, action.entry);
        if (target.id === selected || !document.querySelector("dialog[open]")) setSelected(target.id);
      },
    );
  }, [record, request]);
  function add(id: string, ...entries: Entry[]) {
    const additions = entries.map((entry) => eventFor([id], entry));
    setRecord((old) => old.concat(additions));
  }
  function read(text: string, target = meeting) {
    const reading = readReply(text);
    add(
      target.id,
      { type: "reply", by: "manager", text, reading },
      { type: "question", by: "app", text: nextQuestion(reading, target) },
    );
  }
  function close() {
    setPanel(undefined);
    setDecision(undefined);
    setWriting(false);
  }
  function start(request: Request) {
    setRequest(request);
    setSelected(meetings[0].id);
    setRecord([firstEvent(request)]);
    setPlan(undefined);
    close();
  }
  function decide(accept: boolean) {
    add(selected, {
      type: "decision",
      by: "worker",
      accept,
      text: decision?.text || (accept ? "Accept for this meeting" : "Keep asking"),
      signed: !!decision?.signed,
    });
    close();
  }

  function stop() {
    const ids = meetings
      .map((m) => m.id)
      .filter((id) => ["asked", "still_asking", "your_decision"].includes(state[id]));
    if (ids.length) setRecord([...record, eventFor(ids, { type: "stopped", by: "worker" })]);
    setPlan(undefined);
    close();
  }
  return (
    <>
      <header className="mast">
        <div className="wrap">
          <div className="brand">
            <Mark />
            Still Asking
          </div>
          <nav>
            <button onClick={() => setPanel("plan")} aria-label="Follow-up plan" title="Follow-up plan">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M7 3v4M17 3v4M3 10h18M8 15h4" />
              </svg>
              <span>Follow-up plan</span>
            </button>
            <button onClick={() => setPanel("record")} aria-label="Record" title="Request record">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="3" width="14" height="18" rx="2" />
                <path d="M9 8h6M9 12h6M9 16h4" />
              </svg>
              <span>Record</span>
            </button>
            <button onClick={() => setPanel("new")} aria-label="New request">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v16M4 12h16" />
              </svg>
              <span>New request</span>
              <b className="compact-only">New</b>
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <h1>Sign once. It keeps asking until an interpreter is booked.</h1>
        <div className="workspace">
          <section className="request" aria-label="Worker">
            {source && (
              <Player
                key={record[0].id}
                source={source}
                generated={request.sample}
                label="The worker’s signed request"
              />
            )}
            <div>
              <h2>The worker’s {source ? "signed " : ""}request</h2>
              <p className="english">{request.text}</p>
              <small>English approved by the worker</small>
              {request.sample && <small>Computer-made signing. It may be wrong.</small>}
            </div>
          </section>
          <Manager
            key={record[0].id + selected}
            meeting={meeting}
            events={events}
            status={status}
            requestText={request.text}
            select={setSelected}
            reply={read}
            post={(entry) => add(selected, entry)}
            decide={() => setPanel("answer")}
            viewVideo={request.share && source ? () => setPanel("video") : undefined}
          />
          <section className="board" aria-labelledby="board-title">
            <div className="board-title">
              <h2 id="board-title">Team meetings</h2>
              <span>
                January 2027, {formatTime(meeting.startTime)} – {formatTime(meeting.endTime)} ET
              </span>
            </div>
            <div className="slots">
              {meetings.map((m) => {
                return (
                  <button
                    key={m.id}
                    className="slot"
                    aria-pressed={selected === m.id}
                    data-state={state[m.id]}
                    onClick={() => {
                      setSelected(m.id);
                      if (window.matchMedia("(max-width: 900px)").matches) {
                        requestAnimationFrame(() => document.getElementById("meeting")?.focus());
                      }
                    }}
                  >
                    <time dateTime={m.date}>
                      {new Date(m.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}{" "}
                      {dayLabel(m.date, true)}
                    </time>
                    <Status state={state[m.id]} />
                  </button>
                );
              })}
            </div>
            <dl className="totals" aria-live="polite">
              <div>
                <dt>booked</dt>
                <dd>{totals.booked}</dd>
              </div>
              <div>
                <dt>without an interpreter</dt>
                <dd>{totals.without}</dd>
              </div>
              <div className="asked">
                <dt>{totals.timesAsked === 1 ? "request made" : "times asked"}</dt>
                <dd>{totals.timesAsked}</dd>
              </div>
              <div className="asked">
                <dt>{totals.messagesSaved === 1 ? "message saved" : "messages saved"}</dt>
                <dd>{totals.messagesSaved}</dd>
              </div>
            </dl>
            {last.type === "booking" && (
              <div className="update" aria-live="polite">
                <div>
                  <strong>Interpreter booked for {dayLabel(meeting.date, true)}</strong>
                  <p>Provided by {last.provider}</p>
                </div>
              </div>
            )}
            {reply && (last.type === "reply" || last.type === "question") && (
              <div className="update response" aria-live="polite">
                <div>
                  <strong>The manager replied for {dayLabel(meeting.date, true)}</strong>
                  <p>{reply.text}</p>
                  {!(clip?.shown && clip.video) && (
                    <small>
                      {clip?.shown === false
                        ? "Signing hidden. The date changed when we checked it."
                        : "Signing unavailable. This reply hasn’t been checked."}
                    </small>
                  )}
                </div>
                {clip?.shown && clip.video && (
                  <button onClick={() => setPanel("reply")}>Watch reply in ASL</button>
                )}
                {waiting && (
                  <button className="primary desktop-only" onClick={() => setPanel("answer")}>
                    Decide on offer
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
      {panel && (
        <Dialog panel={panel} close={close}>
          {panel === "new" && <Composer approve={start} />}
          {panel === "record" && <History events={record} />}
          {panel === "plan" && (
            <FollowUp
              plan={plan}
              events={events}
              meetingId={selected}
              save={setPlan}
              stop={stop}
              prepare={(text) => {
                add(selected, { type: "follow_up", by: "worker", text, planned: true });
                close();
              }}
            />
          )}
          {panel === "answer" && waiting && (
            <div className="stack">
              <p>{reply?.text}</p>
              <h3>Accept this offer for {dayLabel(meeting.date)} or keep asking for an ASL interpreter?</h3>
              {writing ? (
                <Composer
                  decision
                  approve={(answer) => {
                    setDecision({ text: answer.text, signed: answer.signed });
                    setWriting(false);
                  }}
                />
              ) : (
                <>
                  {decision && <p>{decision.text}</p>}
                  <div className="actions">
                    <button onClick={() => decide(true)}>Accept for this meeting</button>
                    <button onClick={() => decide(false)}>Keep asking</button>
                  </div>
                  <button onClick={() => setWriting(true)}>
                    {decision ? "Change answer" : "Add a signed or typed answer"}
                  </button>
                </>
              )}
            </div>
          )}
          {panel === "video" && source && request.share && (
            <Player source={source} generated={request.sample} label={request.text} />
          )}
          {panel === "reply" && clip?.shown && clip.video && (
            <>
              <Player source={clip.video} generated label="Signed reply" />
              <p>{reply?.text}</p>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
