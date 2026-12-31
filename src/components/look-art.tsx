export const dates = [
  "Tue Jan 5",
  "Thu Jan 7",
  "Tue Jan 12",
  "Thu Jan 14",
  "Tue Jan 19",
  "Thu Jan 21",
  "Tue Jan 26",
  "Thu Jan 28",
];

type Mood = "asking" | "booked" | "decision" | "stopped";

type Motif =
  "ask" | "letter" | "reply" | "check" | "calendar" | "chair" | "choice";

const navy = "var(--ink)",
  sun = "var(--action)",
  gold = "var(--gold)",
  blue = "var(--band)",
  deep = "var(--deep)",
  sky = "var(--waiting)",
  white = "var(--white)";

export function Sticker({
  kind,
  className = "",
}: {
  kind: Motif;
  className?: string;
}) {
  return (
    <svg
      className={`land-art ${className}`}
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      {kind === "letter" ? (
        <>
          <rect x="1" y="11" width="98" height="78" rx="15" fill={white} />
          <rect x="6" y="16" width="88" height="68" rx="11" fill={gold} />
          <rect x="6" y="16" width="82" height="62" rx="10" fill={sun} />
          <path d="m10 72 30-25h20l27 25" stroke={gold} strokeWidth="4" />
          <path
            d="M8 26 44 54Q50 59 56 54L91 26"
            stroke={navy}
            strokeWidth="5"
          />
          <path d="M18 23H40" stroke={white} strokeWidth="4" />
        </>
      ) : kind === "check" ? (
        <>
          <rect x="1" y="1" width="98" height="98" rx="31" fill={white} />
          <rect x="7" y="7" width="86" height="86" rx="25" fill="var(--leaf)" />
          <rect
            x="7"
            y="7"
            width="80"
            height="80"
            rx="24"
            fill="var(--booked)"
          />
          <path d="m25 49 16 16 32-35" stroke={white} strokeWidth="11" />
        </>
      ) : kind === "calendar" ? (
        <>
          <rect x="1" y="10" width="98" height="85" rx="15" fill={white} />
          <rect x="6" y="15" width="88" height="75" rx="10" fill={deep} />
          <rect x="6" y="15" width="82" height="69" rx="10" fill={blue} />
          <path d="M6 37V25Q6 15 16 15H78Q88 15 88 25V37Z" fill={sun} />
          <path d="M25 9V24M68 9V24" stroke={navy} strokeWidth="8" />
          <path
            d="M18 51h9m15 0h9m15 0h9M18 68h9m15 0h9"
            stroke={white}
            strokeWidth="7"
          />
          <circle cx="70" cy="68" r="7" fill={sun} />
        </>
      ) : kind === "chair" ? (
        <>
          <path
            d="M29 65 20 92M70 65l9 27M41 37v24M59 37v24"
            stroke={navy}
            strokeWidth="7"
          />
          <rect x="17" y="5" width="66" height="43" rx="15" fill={gold} />
          <rect x="17" y="5" width="60" height="37" rx="13" fill={sun} />
          <rect x="10" y="55" width="80" height="18" rx="9" fill={gold} />
          <rect x="10" y="55" width="76" height="12" rx="6" fill={sun} />
          <path d="M26 21q0-7 8-7h10" stroke={white} strokeWidth="4" />
        </>
      ) : kind === "choice" ? (
        <>
          <rect x="9" y="12" width="82" height="79" rx="14" fill={deep} />
          <rect x="9" y="12" width="76" height="73" rx="12" fill={blue} />
          <circle cx="30" cy="34" r="10" fill={sun} />
          <circle cx="30" cy="63" r="8" stroke={white} strokeWidth="4" />
          <path d="M51 34h19M51 63h13" stroke={white} strokeWidth="6" />
        </>
      ) : (
        <>
          <path
            d="M27 4H73Q99 4 99 30V56Q99 82 73 82H47L12 99V79Q1 73 1 56V30Q1 4 27 4"
            fill={white}
          />
          <path
            d="M29 9H71Q94 9 94 32V54Q94 77 71 77H46L17 91V75Q6 70 6 54V32Q6 9 29 9"
            fill={kind === "ask" ? gold : deep}
          />
          <path
            d="M29 9H68Q87 9 87 30V50Q87 70 67 70H42L17 84V69Q6 64 6 50V32Q6 9 29 9"
            fill={kind === "ask" ? sun : blue}
          />
          <path d="M16 30q1-11 13-11" stroke={white} strokeWidth="4" />
          {kind === "ask" ? (
            <path
              d="M36 32c0-15 26-15 25 0 0 8-13 8-13 15m0 11v.1"
              stroke={navy}
              strokeWidth="8"
            />
          ) : (
            <path
              d="M28 42h.2M47 42h.2M66 42h.2"
              stroke={white}
              strokeWidth="10"
            />
          )}
        </>
      )}
    </svg>
  );
}

export function Portrait({
  role,
  happy = false,
}: {
  happy?: boolean;
  role: "worker" | "employee" | "manager" | "interpreter";
}) {
  const manager = role === "manager",
    caseWorker = role === "employee",
    worker = role === "worker" || caseWorker;
  const skin = worker
    ? "var(--umber)"
    : manager
      ? "var(--peach)"
      : "var(--tan)";
  const shade = worker
    ? "var(--brown)"
    : manager
      ? "var(--rose)"
      : "var(--umber)";
  return (
    <svg
      className="land-person"
      data-role={role}
      viewBox="0 0 128 128"
      aria-hidden="true"
    >
      <circle cx="64" cy="64" r="61" fill={sky} />
      {worker && !caseWorker && (
        <path
          fill={navy}
          d="M25 90Q6 87 15 63Q7 41 29 32Q34 9 54 13Q72-6 88 13Q113 11 109 40Q101 62 95 92Z"
        />
      )}
      {!worker && !manager && (
        <rect x="24" y="8" width="80" height="92" rx="35" fill={navy} />
      )}
      <path
        d="M14 113Q18 80 62 80Q108 80 114 113Q62 132 14 113"
        fill={white}
        stroke={white}
        strokeWidth="8"
      />
      <path
        d="M14 113Q18 80 62 80Q108 80 114 113Q62 132 14 113"
        fill={manager ? gold : worker ? deep : "var(--leaf)"}
      />
      <path
        d="M14 113Q18 80 62 80Q95 80 102 115Q61 125 14 113"
        fill={manager ? sun : worker ? blue : "var(--booked)"}
      />
      <path d="M28 106Q30 99 38 96" stroke={white} strokeWidth="4" />
      <path d="M50 68v18q15 22 29 0V68" fill={shade} />
      <g transform={manager ? "translate(128 0) scale(-1 1)" : undefined}>
        <path
          d="M35 40Q35 13 66 13Q99 13 99 45V56Q99 84 72 84Q35 84 35 40"
          fill={shade}
        />
        <path
          d="M45 40Q45 13 68 13Q99 13 99 45V56Q99 79 73 79Q45 79 45 40"
          fill={skin}
        />
        <path
          d={
            caseWorker
              ? "M35 57Q15 37 32 22Q35 8 52 11Q67 0 80 10Q103 6 104 27Q98 41 83 34Q72 40 59 33L49 53Z"
              : manager
                ? "M34 63Q8 18 42 15Q61-4 83 10Q112 5 104 32Q89 41 58 29L47 54Z"
                : "M30 56Q21 16 61 9Q98 5 102 41Q83 39 74 24Q65 44 30 56"
          }
          fill={navy}
        />
        <path d="M63 51v3m25-3v3" stroke={navy} strokeWidth="5" />
        <path
          d={happy ? "M68 65q7 7 14-1" : "M69 66h12"}
          stroke={navy}
          strokeWidth="3"
        />
        {manager && (
          <g stroke={navy} strokeWidth="3">
            <circle cx="62" cy="52" r="10" />
            <circle cx="89" cy="52" r="10" />
            <path d="M72 51h7M52 50l-12-3" />
          </g>
        )}
      </g>
    </svg>
  );
}

export function Brand() {
  return (
    <div className="land-brand">
      <Mark />
      Still Asking
    </div>
  );
}

export function Message({
  kind,
}: {
  kind: "note" | "reply" | "question" | "choice";
}) {
  return (
    <Sticker
      className="land-message"
      kind={kind === "note" ? "letter" : kind === "question" ? "ask" : kind}
    />
  );
}
export function Day({
  mood = "asking",
  className = "",
}: {
  mood?: Mood;
  pose?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={`land-day ${className}`}
      data-mood={mood}
      viewBox="0 0 76 58"
    >
      {mood === "booked" ? (
        <>
          <rect
            x="1"
            y="1"
            width="74"
            height="56"
            rx="17"
            fill="var(--white)"
          />
          <rect x="5" y="5" width="66" height="48" rx="13" fill="var(--leaf)" />
          <rect
            x="5"
            y="5"
            width="62"
            height="44"
            rx="12"
            fill="var(--booked)"
          />
          <path d="m22 27 10 10 19-20" stroke="var(--white)" strokeWidth="7" />
        </>
      ) : (
        <>
          <rect
            className="land-legs"
            x="2"
            y="2"
            width="72"
            height="54"
            rx="12"
            fill="var(--land-page)"
            stroke="var(--land-side)"
            strokeDasharray={mood === "asking" ? "7 7" : undefined}
            strokeWidth="2.5"
          />
          {mood === "decision" && (
            <path
              d="M30 23c0-11 18-11 16 0 0 5-8 5-8 10m0 8v.1"
              stroke={navy}
              strokeWidth="5"
            />
          )}
          {mood === "stopped" && (
            <path d="M25 29h26" stroke={navy} strokeWidth="5" />
          )}
        </>
      )}
    </svg>
  );
}
export function Meetings({
  booked,
  dated = false,
}: {
  booked: boolean;
  dated?: boolean;
}) {
  return (
    <ul className={dated ? "land-meetings land-dated" : "land-meetings"}>
      {dates.map((date, i) => {
        const filled = booked && i === 0;
        return (
          <li key={date} className={filled ? "land-filled" : "land-open"}>
            {dated && <strong>{date}</strong>}
            <MeetingArt filled={filled} pose={i} />
            {filled ? "Booked" : "Still asking"}
          </li>
        );
      })}
    </ul>
  );
}

export function Mark() {
  return <Sticker kind="ask" className="land-day mark" />;
}

export function MeetingArt({
  filled,
  state,
  pose,
}: {
  filled: boolean;
  state?: string;
  pose?: number;
}) {
  const mood = filled
    ? "booked"
    : state === "your_decision"
      ? "decision"
      : state === "stopped" || state === "past" || state === "agreed_other"
        ? "stopped"
        : "asking";
  return <Day className="meeting-art" mood={mood} pose={pose} />;
}

export function WorkerSeat() {
  return (
    <div className="worker-seat" aria-hidden="true">
      <Portrait role="worker" />
      <Sticker kind="calendar" className="land-day" />
    </div>
  );
}

export function Room({ beat }: { beat: number }) {
  return (
    <div className="land-room" data-beat={beat} aria-hidden="true">
      <Portrait role="worker" happy={beat === 3} />
      <div className="land-wall" key={beat}>
        <svg
          className="land-window"
          viewBox="0 0 600 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M4 12Q300 136 596 12"
            stroke="var(--line)"
            strokeDasharray="4 10"
            strokeWidth="3"
          />
        </svg>
        {beat === 3 ? (
          <div className="land-arrive">
            <Portrait role="interpreter" happy />
          </div>
        ) : (
          <div className="land-clock">
            <Message
              kind={beat === 0 ? "note" : beat === 1 ? "reply" : "question"}
            />
          </div>
        )}
      </div>
      <Portrait role="manager" happy={beat === 3} />
    </div>
  );
}

export function ImpactArt({ change = false }: { change?: boolean }) {
  return (
    <div className="land-impact-art" aria-hidden="true">
      <Portrait role={change ? "worker" : "employee"} />
      <Portrait role="manager" />
      <div className="land-desk" />
      <div className="land-pile">
        {!change &&
          [4, 3, 2, 1].map((n) => (
            <div key={n} className="land-file">
              <Message kind="note" />
            </div>
          ))}
        <div className="land-top-sheet">
          <Message kind="note" />
        </div>
      </div>
      {change && (
        <>
          <Sticker kind="calendar" className="land-day land-plant" />
          <Message kind="question" />
        </>
      )}
    </div>
  );
}
export function Rings() {
  return (
    <div className="land-rings" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
