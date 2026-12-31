"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { canBookTogether, wentAheadWithout } from "@/lib/record";
import { readReply, nextQuestion, counts, statuses, listMeetings } from "./demo-engine";
import * as api from "./api";
import { Opening, PrivateLink, usePrivateView, useSharedVideo } from "./private-view";
import { Manager, Status } from "./manager";
import { Player } from "./media";
import { Signed, BookingCheck } from "./signed";
import { Composer, retention } from "./composer";
import { History, FollowUp } from "./record";
import {
  dayLabel,
  eventFor,
  firstEvent,
  formatTime,
  initialRequest,
  isOpen,
  replyClip,
  roles,
  sample,
  sampleDay,
  today,
  type Entry,
  type Request,
} from "./series";

import { Guide } from "./guide";
import { MeetingArt } from "./look-art";
import { GuideHeader, Header, BoardTools } from "./header";

const titles = {
  new: "New request",
  record: "Request record",
  plan: "Follow-up plan",
  answer: "Your answer",
  remove: "Delete everything?",
  links: "Your private links",
};
type Panel = keyof typeof titles;

function Dialog({
  panel,
  close,
  children,
  busy,
}: {
  panel: Panel;
  busy: boolean;
  close: () => void;
  children: ReactNode;
}) {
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
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2 id="dialog-title">{titles[panel]}</h2>
        <button aria-label="Close" disabled={busy} onClick={close}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 5 14 14M19 5 5 19" />
          </svg>
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function WorkerPage() {
  return <PrivateLink>{(token) => <PrivateBoard key={token} token={token} />}</PrivateLink>;
}

function PrivateBoard({ token }: { token: string }) {
  const [deleted, setDeleted] = useState<api.DeleteResult>();
  if (deleted) return <Deleted result={deleted} />;
  return <LiveBoard token={token} setDeleted={setDeleted} />;
}

function LiveBoard({ token, setDeleted }: { token: string; setDeleted: Remote["deleted"] }) {
  const { view, update, error } = usePrivateView(token, api.getWorker);
  if (!view) return <Opening error={error} />;
  return <Board remote={{ token, view, update, error, deleted: setDeleted }} />;
}

type Remote = {
  token: string;
  view: api.WorkerView;
  update: (view: api.WorkerView) => void;
  error: string;
  deleted: (result: api.DeleteResult) => void;
};

function Deleted({ result }: { result?: api.DeleteResult }) {
  return (
    <main className="wrap finished">
      <h1>Request deleted</h1>
      <p>
        {result
          ? "We deleted the request, our copy of the video and the record. Both private links have stopped working."
          : "The sample request and its record have been cleared from this tab. No video was sent to Sign-Speak."}
      </p>
      {result && !result.deletedAtSignSpeak && (
        <p role="alert">Sign-Speak hasn’t confirmed deletion of every upload. We’ll try again where we can.</p>
      )}
      <p>{retention}</p>
      <div>
        <a className="button" href="/demo">
          Open the demo
        </a>
      </div>
    </main>
  );
}

function CopyLink({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  return (
    <div>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
          } catch {
            setManual(true);
          }
        }}
      >
        {copied ? "Copied " + label : "Copy " + label}
      </button>
      {manual && <input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} />}
    </div>
  );
}

export function Board({ remote, guided }: { remote?: Remote; guided?: boolean }) {
  const [request, setRequest] = useState<Request>(initialRequest);
  const [record, setRecord] = useState(() => [firstEvent(initialRequest)]);
  const latest = useRef(record); // the record as it is now, also between two quick changes
  latest.current = record;
  const [choice, setChoice] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const [plan, setPlan] = useState<api.Plan>();
  const [reviewing, setReviewing] = useState<string>();
  const [writing, setWriting] = useState<boolean>();
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [links, setLinks] = useState<api.Links>();
  const { token, view } = remote || {};
  const { series, setting } = view || request;
  const { person, recipient } = roles[setting];
  const timeZone = view?.timeZone || "America/Toronto";
  const day = view?.today || (series === initialRequest.series ? sampleDay : today());
  const all = view?.events || record;
  const dates = view?.meetings || listMeetings(series);
  const states = statuses(dates, all);
  const meetings =
    view?.meetings ||
    dates.map((m) => ({ ...m, status: states[m.id], wentAheadWithout: wentAheadWithout(m, all, day) }));
  const totals = view?.counts || counts(meetings, all);
  const meeting = meetings.find((m) => m.id === choice) || meetings.find((m) => m.date >= day) || meetings[0];
  const selected = meeting.id;
  const events = all.filter((e) => e.meetingIds.includes(selected));
  const last = events.at(-1)!;
  const reply = events.findLast((e) => e.type === "reply");
  const offer = events.findLast((e) => e.type === "reply" && e.reading.kind === "other_offer");
  const signed = useRef<Record<string, api.SignedReply>>({});
  function reviewOffer() {
    setReviewing(offer?.id);
    setPanel("answer");
  }
  const offerText = offer && "text" in offer ? offer.text || "" : "";
  const signedOffer = offer && (signed.current[offer.id] || view?.signedReplies[offer.id]);
  const offerClip = view ? signedOffer?.state === "ready" : replyClip(offerText)?.shown;
  const waiting = meeting.status === "your_decision" && !meeting.wentAheadWithout;
  const lines = view?.request.lines || request.lines;
  const text = lines.map((l) => l.text).join(" ");
  const shared = view?.request.videoShared ?? request.share;
  const video = view ? view.request.video : sample.video;
  const { source, failed } = useSharedVideo("worker", token, !view || shared, video);
  const localView: api.ManagerView = {
    setting,
    series,
    timeZone,
    today: day,
    meetings,
    counts: totals,
    version: all.length,
    request: { text, video: shared ? video : null, captions: shared ? lines : [] },
    events: all,
  };
  const [manager, setManager] = useState<string>();
  useEffect(() => {
    if (token)
      try {
        setManager(sessionStorage.getItem("manager:" + token) || undefined);
      } catch {}
  }, [token]);
  const link = remote
    ? manager && location.origin + "/r#" + manager
    : api.managerLink(record[0].id, selected);

  useEffect(() => {
    if (panel) document.querySelectorAll<HTMLVideoElement>("main video").forEach((el) => el.pause());
  }, [panel]);
  useEffect(() => {
    if (remote || deleted || typeof BroadcastChannel === "undefined") return;
    return api.sharePreview(record[0].id, localView, (id, action) => {
      if (!panel) setChoice(id);
      send(id, action);
    });
  }, [record, request, deleted, remote, panel]);
  function add(ids: string[], ...entries: Entry[]) {
    const additions = entries.map((entry) => eventFor(ids, entry));
    latest.current = latest.current.concat(additions);
    setRecord(latest.current);
  }
  function send(id: string, action: api.ManagerAction) {
    if (action.type === "booking") {
      const { provider, meetingIds } = action;
      if (!canBookTogether(meetingIds, dates, latest.current, day))
        throw new api.ApiError(
          "meetings_changed",
          "One of these meetings changed. Check the list and confirm again.",
        );
      const ids = meetings
        .filter((m) => meetingIds.includes(m.id) && (isOpen(m) || (m.status === "stopped" && !m.wentAheadWithout)))
        .map((m) => m.id);
      if (ids.length) add(ids, { type: "booking", by: "manager", provider, humanInterpreter: true });
      return;
    }
    const target = meetings.find((m) => m.id === id);
    if (!target || target.wentAheadWithout) return;
    if (action.type === "booking_cancelled") {
      if (target.status === "booked") add([id], { ...action, by: "manager" });
      return;
    }
    if (!["asked", "still_asking"].includes(target.status)) return;
    if (action.type === "reply") {
      const reading = readReply(action.text);
      add(
        [id],
        { ...action, by: "manager", reading },
        { type: "question", by: "app", text: nextQuestion(reading, target) },
      );
    } else add([id], { ...action, by: "manager" });
  }
  function close() {
    if (links) {
      location.assign("/w#" + links.worker);
      return;
    }
    setPanel(undefined);
    setWriting(undefined);
    setCustom(false);
    setError("");
  }
  function start(next: Request) {
    api.endPreview(record[0].id);
    setRequest(next);
    setRecord([firstEvent(next)]);
    setChoice("");
    setPlan(undefined);
    close();
  }
  function created(pair: api.Links) {
    try {
      sessionStorage.setItem("manager:" + pair.worker, pair.manager);
    } catch {}
    setLinks(pair);
    setPanel("links");
  }
  // A refused change can bring the newer request with it. Show that, and let the caller show the message.
  async function apply(run: Promise<api.WorkerView>) {
    try {
      remote!.update(await run);
    } catch (err) {
      if (err instanceof api.ApiError && err.view) remote!.update(err.view as api.WorkerView);
      throw err;
    }
  }
  async function decide(accept: boolean, words?: string, reading?: string) {
    const text = words || (accept ? "Accept for this meeting" : "Keep asking");
    if (!reviewing || offer?.id !== reviewing) return;
    if (remote) {
      await apply(
        api.decide(remote.token, { reply: reviewing, accept, text, reading, meetingIds: [selected] }),
      );
    } else add([selected], { type: "decision", by: "worker", text, accept, signed: false });
    close();
  }
  async function act(run: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await run();
      return true;
    } catch (err) {
      setError(api.messageOf(err));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (remote) {
      const result = await api.deleteEverything(remote.token);
      try {
        sessionStorage.removeItem("manager:" + remote.token);
      } catch {}
      remote.deleted(result);
    } else {
      api.endPreview(record[0].id);
      setDeleted(true);
      setRecord([firstEvent(initialRequest)]);
      setRequest(initialRequest);
      setPlan(undefined);
    }
  }
  if (deleted) return <Deleted />;
  const held =
    !view &&
    setting === "work" &&
    last.type === "booking" &&
    meeting.date === "2027-01-05" &&
    meeting.startTime === "09:00";
  const booking = events.findLast((e) => e.type === "booking");
  const booked = meeting.status === "booked" && booking;
  const showReply =
    reply &&
    !held &&
    !(booked && events.indexOf(reply) < events.indexOf(booking)) &&
    (view || (last.type !== "booking" && last.type !== "booking_cancelled"));
  if (guided && request === initialRequest)
    return (
      <>
        <GuideHeader />
        <Guide
          view={localView}
          source={sample.video!}
          send={send}
          open={(newRequest) => {
            location.hash = "board";
            if (newRequest) setPanel("new");
          }}
        />
      </>
    );
  return (
    <>
      <Header open={setPanel} home={!remote} />
      <main className="wrap board-page">
        <h1>
          {view
            ? "Your interpreter request"
            : "Sign once. Your request stays open until an interpreter is booked."}
        </h1>
        {remote?.error && <p role="alert">{remote.error}</p>}
        <div className={"workspace" + (remote ? " private" : "") + (held ? " with-hold" : "")}>
          <section className="request" aria-label={person}>
            {!view && <h2 className="view">The {person}’s view</h2>}
            {source && !view && shared && typeof source === "string" ? (
              <video
                className="poster"
                aria-label="Sample signer"
                src={source + "#t=3.2"}
                muted
                playsInline
                preload="auto"
              />
            ) : (
              source && (
                <Player
                  key={all[0].id}
                  source={source}
                  generated={!!video}
                  label={"The " + person + "’s signed request"}
                />
              )
            )}
            <div>
              {view ? (
                <h2>Your request to the {recipient}</h2>
              ) : (
                <h3>The {source ? "signed " : ""}request</h3>
              )}
              <p className="english">{text}</p>
              <small>
                {view
                  ? shared
                    ? "Video shared with the " + recipient
                    : "Only the English is shared"
                  : "English approved by the " + person}
              </small>
              {failed && <small>Video unavailable.</small>}
            </div>
          </section>
          {remote ? (
            <aside className="share stack">
              <h2>Private links</h2>
              <p>Keep your page private. Send only the {recipient}’s link.</p>
              {link ? (
                <CopyLink label={recipient + " link"} value={link} />
              ) : (
                <small>The {recipient}’s link is available in the tab where you created the request.</small>
              )}
              <CopyLink label="my private link" value={location.origin + "/w#" + token} />
              <small>Still Asking doesn’t send email.</small>
              <small>
                We delete this request 14 days after the last meeting, or when you choose Delete everything.
              </small>
            </aside>
          ) : (
            <Manager
              key={record[0].id + selected}
              view={localView}
              selected={selected}
              select={setChoice}
              send={send}
              decide={reviewOffer}
            />
          )}
          <section className="board" aria-labelledby="board-title">
            <div className="board-title">
              <h2 id="board-title">{series.name}</h2>
              <span>
                {view ? series.place : series === initialRequest.series ? "January 2027" : series.place},{" "}
                {formatTime(meeting.startTime)} – {formatTime(meeting.endTime)}{" "}
                {timeZone === "America/Toronto" ? "ET" : timeZone.replaceAll("_", " ")}
              </span>
            </div>
            <div className="slots">
              {meetings.map((m) => (
                <button
                  key={m.id}
                  className="slot"
                  aria-pressed={selected === m.id}
                  data-state={m.wentAheadWithout ? "past" : m.status}
                  onClick={() => {
                    setChoice(m.id);
                    if (!remote && matchMedia("(max-width: 900px)").matches)
                      requestAnimationFrame(() => document.getElementById("meeting")?.focus());
                  }}
                >
                  <time dateTime={m.date}>
                    {new Date(m.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}{" "}
                    {dayLabel(m.date, true)}
                  </time>
                  <MeetingArt state={m.wentAheadWithout ? "past" : m.status} filled={m.status === "booked" && !m.wentAheadWithout} />
                  <Status person={person} state={m.status} past={m.wentAheadWithout} />
                </button>
              ))}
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
                <dt>{totals.messagesSaved === 1 ? "message" : "messages"} written by the app</dt>
                <dd>{totals.messagesSaved}</dd>
              </div>
            </dl>
            {booked && view && (
              <div className="update" role="status">
                <strong>Interpreter booked for {dayLabel(meeting.date, true)}</strong>
                <p>Provided by {booking.provider}</p>
              </div>
            )}
            {held && <BookingCheck />}
            {last.type === "booking_cancelled" && <p className="update">{last.text}</p>}
            {showReply && (
              <div className="update response" aria-live="polite">
                <div>
                  <strong>
                    The {recipient} replied for {dayLabel(meeting.date, true)}
                  </strong>
                  <p>{reply.text}</p>
                  {last.type === "promise" && <small>Answer due {dayLabel(last.answerBy)}</small>}
                </div>
                <Signed
                  key={reply.id}
                  token={token}
                  id={reply.id}
                  text={reply.text}
                  initial={signed.current[reply.id] || view?.signedReplies[reply.id]}
                  remember={(job) => {
                    signed.current[reply.id] = job;
                  }}
                />
                {waiting && (
                  <button className={view ? "primary" : "primary desktop-only"} onClick={reviewOffer}>
                    Decide on offer
                  </button>
                )}
              </div>
            )}
            <div className="remove">
              <BoardTools open={setPanel} />
              <button onClick={() => setPanel("remove")}>Delete everything</button>
            </div>
          </section>
        </div>
      </main>
      {panel && (
        <Dialog panel={panel} close={close} busy={busy}>
          {error && <p role="alert">{error}</p>}
          {panel === "new" && (
            <Composer privateOnly={!!remote} start={start} created={created} busy={setBusy} />
          )}
          {panel === "links" && links && (
            <div className="stack">
              <p>Save your private link now. Anyone with it can change or delete this request.</p>
              <CopyLink label="my private link" value={location.origin + "/w#" + links.worker} />
              <p>Send only the reply link to the person arranging the interpreter. We don’t send email.</p>
              <CopyLink label="reply link" value={location.origin + "/r#" + links.manager} />
              <button className="primary" onClick={close}>
                Open my board
              </button>
            </div>
          )}
          {panel === "record" && <History events={all} {...{ meetings, timeZone, setting, token }} />}
          {panel === "plan" && (
            <FollowUp
              {...{ meeting, link, day, timeZone, recipient, busy }}
              events={all}
              plan={view?.plan || plan}
              scheduled={view?.followUps}
              save={(next) =>
                act(async () => {
                  if (remote) await apply(api.savePlan(remote.token, next));
                  else setPlan(next);
                })
              }
              stop={() =>
                act(async () => {
                  const meetingIds = meetings.filter(isOpen).map((m) => m.id);
                  if (meetingIds.length) {
                    if (remote) await apply(api.stop(remote.token, { meetingIds }));
                    else add(meetingIds, { type: "stopped", by: "worker" });
                  }
                  setPlan(undefined);
                  close();
                })
              }
              prepare={(message) =>
                act(async () => {
                  if (remote) await apply(api.followUp(remote.token, message));
                  else add([selected], { type: "follow_up", by: "worker", text: message.text, planned: true });
                  close();
                })
              }
            />
          )}
          {panel === "answer" && (!waiting || reviewing !== offer?.id) && (
            <p role="alert">This offer has changed. Check the latest reply before deciding.</p>
          )}
          {panel === "answer" && waiting && reviewing === offer?.id && (
            <div className="stack">
              <p>{offerText}</p>
              {offer && offerClip && (
                <Signed
                  key={offer.id}
                  token={token}
                  id={offer.id}
                  text={offerText}
                  initial={signedOffer}
                  watch="Watch in ASL"
                  remember={(job) => {
                    signed.current[offer.id] = job;
                  }}
                />
              )}
              {writing === undefined ? (
                <>
                  <h3>
                    Accept this offer for {dayLabel(meeting.date)} or keep asking for an ASL interpreter?
                  </h3>
                  <div className="actions">
                    <button onClick={() => setWriting(true)}>Accept for this meeting</button>
                    <button onClick={() => setWriting(false)}>Keep asking</button>
                  </div>
                </>
              ) : (
                <>
                  <h3>{writing ? "Accept for this meeting" : "Keep asking"}</h3>
                  {custom ? (
                    <Composer
                      busy={setBusy}
                      local={!remote}
                      decision={(words, reading) => decide(writing, words, reading)}
                    />
                  ) : (
                    <div className="actions">
                      <button className="primary" disabled={busy} onClick={() => act(() => decide(writing))}>
{writing ? "Accept the offer" : "Keep asking for an interpreter"}
                      </button>
                      <button disabled={busy} onClick={() => setCustom(true)}>
                        {remote ? "Add a signed or typed answer" : "Add a typed answer"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {panel === "remove" && (
            <div className="stack">
              <p>
                {view
                  ? "This permanently deletes the request, our copy of the video and the record. Both links will stop working. We’ll ask Sign-Speak to delete any remaining uploads."
                  : "This clears the request and record in this tab and closes the sample reply link."}
              </p>
              <small>{retention}</small>
              <div className="actions">
                <button disabled={busy} className="primary" onClick={() => act(remove)}>
                  {busy ? "Deleting…" : "Delete everything"}
                </button>
                <button disabled={busy} onClick={close}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
