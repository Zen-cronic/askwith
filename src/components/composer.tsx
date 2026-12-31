import { useEffect, useRef, useState } from "react";
import { conflicts } from "@/lib/facts";
import { weekdays, weekdayOf } from "@/lib/dates";
import { proposeDays } from "@/lib/propose";
import type { Series, Setting } from "@/lib/types";
import { isBlockedSetting, listMeetings } from "./demo-engine";
import * as api from "./api";
import { Camera, durationOf, maxBytes, Player, tooLarge, tooLong, unreadable } from "./media";
import { Choice } from "./choice";
import {
  dayLabel,
  roles,
  sample,
  sampleDay,
  sampleLines,
  sampleSeries,
  today,
  type Request,
} from "./series";

export const retention =
  "Sign-Speak keeps deleted files for up to 14 days and readings and signed clips for 30 days. Its terms let it keep and train on what you send with no end date.";
const blockedMessage =
  "Please ask a person there to arrange an interpreter. This tool is not for medical, legal, police or emergency use.";
const empty: Series = {
  name: "",
  place: "",
  startTime: "",
  endTime: "",
  firstDate: "",
  lastDate: "",
  weekdays: [],
};
const blank = [{ start: 0, end: 0, text: "" }];
type Step = "consent" | "camera" | "reading" | "review" | "type" | "error";
type Props =
  | {
      privateOnly: boolean;
      start: (request: Request) => void;
      created: (links: api.Links) => void;
      busy: (saving: boolean) => void;
    }
  | {
      decision: (text: string, reading?: string) => Promise<void>;
      local: boolean;
      busy: (saving: boolean) => void;
    };

function meetingList(series: Series) {
  if (
    !series.name.trim() ||
    !series.place.trim() ||
    !series.firstDate ||
    !series.lastDate ||
    !series.startTime ||
    !series.endTime ||
    !series.weekdays.length
  )
    return {};
  try {
    return { dates: listMeetings(series) };
  } catch (error) {
    return { problem: (error as Error).message };
  }
}

// The dates alone, so they can be checked before the name, place and times are filled in.
function datesOf(series: Series) {
  try {
    return listMeetings({ ...series, startTime: "00:00", endTime: "23:59" }).map((m) => dayLabel(m.date, true));
  } catch {
    return [];
  }
}

function Facts({
  series,
  change,
  setting,
  zone,
  listed,
}: {
  series: Series;
  change: (series: Series) => void;
  setting: Setting;
  zone: string;
  listed: boolean;
}) {
  function field(key: Exclude<keyof Series, "weekdays">, label: string, type = "text") {
    return (
      <label>
        {label}
        <input
          type={type}
          required
          maxLength={120}
          value={series[key]}
          placeholder={key === "name" ? roles[setting].example : undefined}
          onChange={(e) => change({ ...series, [key]: e.target.value })}
        />
      </label>
    );
  }
  const { dates, problem } = meetingList(series);
  return (
    <div className="facts stack">
      <h3>{roles[setting].name} details</h3>
      <div className="pairs">
        {field("name", "Meeting name")}
        {field("place", "Place or link")}
      </div>
      <fieldset>
        <legend>Meeting days</legend>
        <div className="days">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => {
            const checked = series.weekdays.includes(day);
            return (
              <button
                type="button"
                key={day}
                aria-label={weekdays[day]}
                aria-pressed={checked}
                onClick={() =>
                  change({
                    ...series,
                    weekdays: checked ? series.weekdays.filter((d) => d !== day) : [...series.weekdays, day],
                  })
                }
              >
                {weekdays[day].slice(0, 3)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="pairs">
        {field("firstDate", "First date", "date")}
        {field("lastDate", "Last date", "date")}
      </div>
      <div className="pairs">
        {field("startTime", "Start time", "time")}
        {field("endTime", "End time", "time")}
      </div>
      <small data-complete={dates ? true : undefined}>
        {zone === "America/Toronto" ? "Eastern time" : zone.replaceAll("_", " ")}
        {dates && ", " + dates.length + (dates.length === 1 ? " meeting" : " meetings")}
      </small>
      {listed && <p className="listed">{datesOf(series).join(", ")}</p>}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}

export function Composer(props: Props) {
  const decision = "decision" in props;
  const [step, setStep] = useState<Step>(decision && props.local ? "type" : "consent");
  const [setting, setSetting] = useState<Setting>("work");
  const [series, setSeries] = useState(empty);
  const [clip, setClip] = useState<Blob | string>();
  const [lines, setLines] = useState<api.Line[]>(blank);
  const [fold, setFold] = useState(false);
  const [active, setActive] = useState(-1);
  const [part, setPart] = useState<{ start: number; end: number }>();
  const [share, setShare] = useState(false);
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [saveConsent, setSaveConsent] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [available, setAvailable] = useState(true);
  const [privateSample, setPrivateSample] = useState(false);
  const [used, setUsed] = useState("");
  const source = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (used) source.current?.focus({ preventScroll: true });
  }, [used]);
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = editor.current;
    if (!box || active < 0 || box.matches(":focus-within")) return;
    const line = box.children[active];
    if (!line) return;
    const { top, bottom } = line.getBoundingClientRect();
    const bounds = box.getBoundingClientRect();
    if (top < bounds.top || bottom > bounds.bottom) box.scrollTop += top - bounds.top;
  }, [active]);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const job = useRef<string>(undefined);
  const generation = useRef(0);
  const localSample = typeof clip === "string";
  const zone = localSample ? "America/Toronto" : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const role = roles[setting];
  const text = lines.map((l) => l.text.trim()).join(" ");
  const blocked = isBlockedSetting([text, series.name, series.place].join(" "));
  const { dates } = meetingList(series);
  const undated = !series.weekdays.length && !series.firstDate && !series.lastDate;
  const offer =
    clip && !decision && step === "review" && !used && undated
      ? proposeDays(text, localSample ? sampleDay : today(zone))
      : null;
  // Use the actual first and last meetings, not unrelated boundary dates.
  const questions =
    dates && !decision && (step === "review" || step === "type")
      ? conflicts(text, {
          ...series,
          firstDate: dates[0].date,
          lastDate: dates.at(-1)!.date,
          weekdays: [...new Set(dates.map((m) => weekdayOf(m.date)))],
        }).map((q) => (step === "type" ? q.replace("The signing", "The request") : q))
      : [];
  const saveLocally = localSample && !decision && !props.privateOnly && !privateSample;
  const needsConsent = !decision && !saveLocally && !(clip instanceof Blob);
  const canSubmit =
    !saving &&
    !blocked &&
    lines.length > 0 &&
    lines.every((l) => !!l.text.trim()) &&
    text.length <= 2000 &&
    (decision || !!dates) &&
    (!questions.length || checked) &&
    (!needsConsent || (adult && saveConsent));

  function discard() {
    generation.current++;
    const id = job.current;
    job.current = undefined;
    if (id) void api.dropReading(id).catch(() => {});
  }
  useEffect(() => {
    const leave = () => discard();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      discard();
    };
  }, []);
  useEffect(() => {
    const dialog = root.current?.closest("dialog");
    if (dialog && step !== "review") dialog.scrollTop = 0;
  }, [step]);

  function reset(next: Step, why = "") {
    discard();
    setFold(false);
    setStep(next);
    setError(why);
    setShare(false);
    setClip(undefined);
    setPart(undefined);
    setLines(blank);
    setChecked(false);
    setPrivateSample(false);
    setSaveConsent(false);
    // Days taken from this signing don't belong to the next one.
    if (used && next !== "type") setSeries({ ...series, weekdays: [], firstDate: "", lastDate: "" });
    setUsed("");
  }
  function useSample() {
    reset("review");
    setClip(sample.video!);
    setLines(sampleLines);
    setSeries({
      ...sampleSeries,
      name: roles[setting].example,
      weekdays: [],
      firstDate: "",
      lastDate: "",
    });
  }
  async function read(file: Blob) {
    reset("reading");
    const id = generation.current;
    const current = () => id === generation.current;
    if (file.size > maxBytes) return reset("error", tooLarge);
    if (!file.size || !/^video\/(mp4|webm)\b/.test(file.type))
      return reset("error", "Choose an MP4 or WebM video.");
    try {
      const seconds = await durationOf(file);
      if (!current()) return;
      if (seconds > 60) return reset("error", tooLong);
      setClip(file);
      const config = await api.getConfig();
      if (!current()) return;
      if (!config.reading) {
        setAvailable(false);
        return reset("error", "Reading signing is switched off.");
      }
      const { reading } = await api.startReading({ adult: true, agree: true, clip: file });
      if (!current()) {
        void api.dropReading(reading).catch(() => {});
        return;
      }
      job.current = reading;
      while (current()) {
        const result = await api.getReading(reading);
        if (!current()) return;
        if (result.blocked) return reset("error", blockedMessage);
        if (result.state === "failed") return reset("error", result.message || unreadable);
        if (result.state === "done") {
          if (!result.lines.length) return reset("error", unreadable);
          setLines(result.lines);
          setStep("review");
          if (!root.current?.querySelector(".facts :focus")) {
            setFold(!!root.current?.querySelector(".facts [data-complete]"));
            root.current?.closest("dialog")?.scrollTo(0, 0);
          }
          return;
        }
        await new Promise((done) => setTimeout(done, 3000));
      }
    } catch (err) {
      if (!current()) return;
      if (err instanceof api.ApiError && ["your_limit", "daily_limit"].includes(err.code))
        return reset("error", "Today’s live limit has been reached. Try again tomorrow or type instead.");
      if (err instanceof api.ApiError && err.code === "reading_off") setAvailable(false);
      reset("error", err instanceof api.ApiError ? err.message : unreadable);
    }
  }

  async function submit() {
    if (!canSubmit) return;
    setSaving(true);
    props.busy(true);
    setError("");
    const approved = lines.map((l) => ({ ...l, text: l.text.trim() }));
    try {
      if (decision) await props.decision(text, job.current);
      else if (saveLocally) props.start({ series, setting, share, lines: approved });
      else {
        const links = await api.createRequest(
          {
            adult: true,
            agree: true,
            approved: true,
            lines: approved,
            series,
            setting,
            timeZone: zone,
            shareVideo: share,
            sample: localSample,
            datesChecked: checked,
          },
          job.current,
        );
        props.created(links);
      }
      job.current = undefined;
    } catch (err) {
      setError(api.messageOf(err));
    } finally {
      props.busy(false);
      setSaving(false);
    }
  }

  const type = (
    <button disabled={saving} onClick={() => reset("type")}>
      Type instead
    </button>
  );
  const again = (
    <button disabled={saving} onClick={() => reset("consent")}>
      {step === "type" ? "Sign instead" : "Sign again"}
    </button>
  );
  const sampleButton = !decision && <button onClick={useSample}>Use sample</button>;
  const age = (
    <label className="check">
      <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
      I’m 18 or older.
    </label>
  );
  const facts = !decision && (
    <Facts
      series={series}
      setting={setting}
      zone={zone}
      listed={!!used}
      change={(value) => {
        setSeries(value);
        setFold(false);
        setChecked(false);
      }}
    />
  );
  return (
    <div ref={root} className="stack composer" data-step={step}>
      {step === "consent" ? (
        <>
          {!decision && (
            <fieldset>
              <legend>What is this for?</legend>
              <div className="settings">
                {(Object.keys(roles) as Setting[]).map((s) => (
                  <button key={s} aria-pressed={s === setting} onClick={() => setSetting(s)}>
                    {roles[s].name}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <p>Not for medical, legal, police or emergency use.</p>
          <div>
            {age}
            <label className="check">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I agree to
              send my video to Sign-Speak to be read.
            </label>
          </div>
          <small>{retention}</small>
          <div>
            <small>Up to 60 seconds and 4 MB. MP4 or WebM.</small>
            <div className="methods">
              <button
                className="primary"
                disabled={!adult || !agree || !available}
                onClick={async () => {
                  const id = generation.current;
                  try {
                    const config = await api.getConfig();
                    if (generation.current !== id) return;
                    if (!config.reading) {
                      setAvailable(false);
                      reset("error", "Reading signing is switched off.");
                    } else setStep("camera");
                  } catch {
                    if (generation.current === id)
                      reset("error", "Couldn’t check if reading is available. Try again.");
                  }
                }}
              >
                Agree and open camera
              </button>
              <button disabled={!adult || !agree || !available} onClick={() => input.current?.click()}>
                Agree and upload
              </button>
              <input
                type="file"
                hidden
                accept="video/webm,video/mp4"
                ref={input}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void read(file);
                }}
              />
              {type}
              {sampleButton}
            </div>
          </div>
        </>
      ) : step === "camera" ? (
        <Camera onDone={read} onError={(message) => reset("error", message)} type={() => reset("type")} />
      ) : step === "error" ? (
        <>
          <p role="alert">{error}</p>
          <div className="actions">
            {available && again}
            {type}
            {sampleButton}
          </div>
        </>
      ) : (
        <>
          <div className="compose-body">
            <section className="stack signing">
              {step === "reading" ? (
                <>
                  <div role="status">
                    <h3>Reading your signing</h3>
                    <p>
                      This can take a minute or more.
                      {!decision && " You can fill in the meeting details now."}
                    </p>
                  </div>
                  {clip && <Player source={clip} label="Your signing" />}
                  <div className="actions">
                    {again}
                    {type}
                  </div>
                </>
              ) : (
                <>
                  {clip && (
                    <Player
                      source={clip}
                      label="Your signing"
                      lines={lines}
                      onLine={setActive}
                      part={part}
                      generated={localSample}
                      autoPlay={!localSample}
                    />
                  )}
                  <div className="lines" ref={editor}>
                    {lines.map((line, i) => (
                      <div className="line" key={i}>
                        <label data-current={i === active}>
                          {clip
                            ? "English line " + (i + 1)
                            : decision
                              ? "Your answer"
                              : "Your request to the " + role.recipient}
                          <textarea
                            disabled={saving}
                            rows={clip ? 2 : 4}
                            maxLength={decision ? 2000 : 500}
                            value={line.text}
                            onChange={(e) => {
                              setChecked(false);
                              setLines(lines.map((l, n) => (n === i ? { ...l, text: e.target.value } : l)));
                            }}
                          />
                        </label>
                        {clip && lines.length > 1 && line.end > line.start && (
                          <button type="button" onClick={() => setPart({ start: line.start, end: line.end })}>
                            Watch line {i + 1}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {localSample && text !== sample.readBack && <small>IRIS 5 returned: {sample.readBack}</small>}
                  {clip && !decision && (
                    <label className="check">
                      <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
                      Share this video with the {role.recipient}
                    </label>
                  )}
                </>
              )}
            </section>
            {(offer || used) && (
              <div className="offer" ref={source} tabIndex={-1}>
                <div>
                  <strong>
                    {offer ? "Your signing says: " + offer.label : "From your signing: " + used}.
                  </strong>
                  <p>Check them. The reading can be wrong.</p>
                </div>
                {offer && (
                  <button
                    disabled={saving}
                    onClick={() => {
                      const { label, ...days } = offer;
                      setSeries({ ...series, ...days });
                      setChecked(false);
                      setUsed(label);
                    }}
                  >
                    Use these days
                  </button>
                )}
              </div>
            )}
            {fold && dates && !questions.length && (
              <button className="edit-facts" onClick={() => setFold(false)}>
                Review {dates.length} {dates.length === 1 ? "meeting" : "meetings"}
              </button>
            )}
            {facts}
          </div>
          {step !== "reading" && (
            <>
              {localSample && !decision && !props.privateOnly && (
                <Choice
                  label="Where this request goes"
                  options={["Try it on the sample board", "Make private links to send"]}
                  chosen={privateSample ? 1 : 0}
                  choose={(i) => setPrivateSample(i === 1)}
                />
              )}
              {needsConsent && (
                <div>
                  {age}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={saveConsent}
                      onChange={(e) => setSaveConsent(e.target.checked)}
                    />
                    I agree to save this request and create private links.
                  </label>
                </div>
              )}
              {!!questions.length && (
                <div className="mismatch" role="status">
                  {questions.map((q) => (
                    <p key={q}>{q}</p>
                  ))}
                  <small>Edit the English or the meeting details above.</small>
                  <label className="check">
                    <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                    I checked the difference. Use the listed meetings.
                  </label>
                </div>
              )}
              {blocked && <p role="alert">{blockedMessage}</p>}
              {text.length > 2000 && <p role="alert">Shorten the English to 2,000 characters.</p>}
              {error && <p role="alert">{error}</p>}
              <div className="actions approval-actions">
                <button className="primary" disabled={!canSubmit} onClick={submit}>
                  {saving
                    ? "Saving…"
                    : clip
                      ? "Approve this English"
                      : decision
                        ? "Send answer"
                        : "Approve request"}
                </button>
                {!(decision && props.local) && again}
                {clip && type}
                {!decision && !dates && (
                  <small>To approve, fill in the meeting name, place, days, dates and times.</small>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
