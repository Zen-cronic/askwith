export const dates = ["Tue Jan 5", "Thu Jan 7", "Tue Jan 12", "Thu Jan 14", "Tue Jan 19", "Thu Jan 21", "Tue Jan 26", "Thu Jan 28"];

type Mood = "asking" | "booked" | "decision" | "stopped";

export function Day({ mood = "asking", pose = 0, className = "" }: { mood?: Mood; pose?: number; className?: string }) {
  return (
    <svg aria-hidden="true" className={`land-day ${className}`} data-mood={mood} viewBox="0 0 64 68">
      <path className="land-legs" d={pose % 2 ? "M23 53v11h-6m24-11v11h6" : "M23 53l-3 10h-5m26-10 3 10h5"} stroke="var(--ink)" strokeWidth="4.5" />
      <rect x="6" y="8" width="56" height="50" rx="12" fill="var(--land-side)" />
      <rect x="2" y="6" width="55" height="49" rx="12" fill="var(--land-page)" />
      <path d="M8 20q0-7 5-8" stroke="var(--paper)" strokeWidth="3.6" />
      <path d="M19 3v8M41 3v8" stroke="var(--ink)" strokeWidth="5.6" />
      {mood === "booked" ? (
        <g stroke="var(--paper)" strokeWidth="3.5">
          <path d="M12 31q5-9 10 0m11 0q5-9 10 0M22 39q5 7 11 0" />
          <circle cx="51" cy="48" r="12" fill="var(--ink)" strokeWidth="2.5" />
          <path d="m45 48 4 4 8-9" />
        </g>
      ) : mood === "stopped" ? (
        <path d="M13 31h9m13 0h9m-19 9h8" stroke="var(--ink)" strokeWidth="3.6" />
      ) : (
        <g transform={mood === "decision" ? "translate(59 0) scale(-1 1)" : undefined}>
          <path d={pose % 3 === 1 ? "M16 21q4-5 10-3m11 1q5-3 10 1" : "M16 19q5-4 10-2m11 3q5-3 10 1"} stroke="var(--ink)" strokeWidth="3" />
          {[21, 42].map(x => (
            <g key={x}>
              <ellipse cx={x} cy="31" rx="7.5" ry="8.5" fill="var(--paper)" />
              <ellipse cx={x+3} cy="30" rx="4.7" ry="6.6" fill="var(--ink)" />
            </g>
          ))}
          <path d="M30 42q3 3 6 0" stroke="var(--ink)" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}

export function Brand() {
  return <div className="land-brand"><Mark />Still Asking</div>;
}

// People keep natural colours. Pink and green belong to the days and the page.
const people = {
  worker: { skin: "#a96b4c", shade: "#7e4a34", hair: "#2b1d18", top: "#4d6b87", fold: "#334d66" },
  manager: { skin: "#f1c8ad", shade: "#d19d80", hair: "#6a4531", top: "#555a61", fold: "#383c42" },
  employee: { skin: "#8a5539", shade: "#643a26", hair: "#1d1715", top: "#8d9299", fold: "#666b72" },
  interpreter: { skin: "#d39a76", shade: "#a86e50", hair: "#17171a", top: "#2a2c30", fold: "#121316" },
};

export function Portrait({ role, happy = false }: { happy?: boolean; role: keyof typeof people }) {
  const manager = role === "manager";
  const interpreter = role === "interpreter";
  const { skin, shade, hair, top, fold } = people[role];
  return (
    <svg aria-hidden="true" className="land-person" data-role={role} viewBox="0 0 164 174">
      <g transform={manager ? "translate(164 0) scale(-1 1)" : undefined}>
        <g fill={hair}>
          {manager ? <path d="M47 94C17 63 32 16 74 16c25 0 40 14 61 3 11 20-3 36-15 39Z"/> :
            interpreter ? <><circle cx="62" cy="26" r="25"/><rect x="30" y="23" width="99" height="120" rx="42"/></> :
            role === "employee" ? <>
              <circle cx="48" cy="54" r="21"/><circle cx="62" cy="35" r="22"/>
              <circle cx="88" cy="28" r="22"/><circle cx="113" cy="39" r="20"/><circle cx="124" cy="56" r="14"/>
            </> :
            <>
              <circle cx="36" cy="62" r="29"/><circle cx="55" cy="37" r="30"/>
              <circle cx="87" cy="31" r="28"/><circle cx="115" cy="48" r="25"/>
              <circle cx="40" cy="95" r="28"/><circle cx="67" cy="93" r="37"/>
            </>}
        </g>
        <path fill={fold} d="M6 161q6-50 73-50t79 50q2 11-10 11H17q-13 0-11-11"/>
        <path fill={top} d="M21 172q1-60 63-60t74 49q2 11-10 11Z"/>
        <path fill="var(--paper)" d="M49 118l19 30 14-14 14 14 17-30-29-10Z"/>
        <path fill={shade} d="M63 90h38v30l-19 14-19-14Z"/>
        <rect x="40" y="33" width="86" height="83" rx="37" fill={shade}/>
        <rect x="51" y="32" width="78" height="81" rx="35" fill={skin}/>
        <path fill={hair} d={manager ? "M40 72Q18 26 84 24l48 8q-1 27-68 18L52 74Z" :
          interpreter ? "M39 76Q24 15 90 26q39 0 40 36-28-1-39-24-11 24-52 38" :
          "M40 77Q29 28 75 26l56 14q-1 20-23 10-14 19-31 5-5 16-20 11l-4 13Z"}/>
        <g stroke="var(--ink)" strokeWidth="4">
          <path d={happy ? "M78 74v5m35-5v5M88 94q7 7 14-1" : "M78 74v5m35-5v5M89 95h12"}/>
          {manager && <path strokeWidth="3.5" d="M62 66h29v11a14.5 14.5 0 0 1-29 0Zm40 0h29v11a14.5 14.5 0 0 1-29 0ZM91 72h11M62 70l-14-5"/>}
          {!manager && <path strokeWidth="3" d="M72 67q5-4 10-2m24 0q6-2 10 2"/>}
        </g>
        <path d="M39 147q-5 5-6 12" stroke="var(--paper)" strokeWidth="5"/>
      </g>
    </svg>
  );
}

export function Message({ kind }: { kind: "note" | "reply" | "question" | "choice" }) {
  const reply = kind === "reply";
  return (
    <svg className="land-message" aria-hidden="true" viewBox="0 0 100 88">
      {kind === "note" ? (
        <>
          <rect x="6" y="15" width="90" height="62" rx="12" fill="var(--land-rose)"/>
          <rect x="3" y="11" width="89" height="60" rx="12" fill="var(--action)"/>
          <path d="m7 19 36 26q5 4 10 0l35-26" stroke="var(--ink)" strokeWidth="5"/>
          <path d="M19 17h14" stroke="var(--paper)" strokeWidth="4"/>
        </>
      ) : (
        <g transform={reply ? "translate(100 0) scale(-1 1)" : undefined}>
          <path fill="var(--land-green)" d="M6 31Q6 10 27 10h49q20 0 20 20v20q0 20-20 20H38L14 84V62Z"/>
          <path fill="var(--ink)" d="M3 26Q3 5 24 5h47q20 0 20 20v20q0 20-20 20H35L10 79V60q-7-5-7-15Z"/>
          <path d="M11 25q1-10 10-12" stroke="var(--paper)" strokeWidth="4"/>
          {reply ? <path d="M27 36h.1m19.9 0h.1m19.9 0h.1" stroke="var(--paper)" strokeWidth="10"/> :
            <path d={kind === "choice" ? "m29 35 12 12 23-26" : "M35 26c0-15 26-15 24 0-1 9-12 8-12 16m0 11h.1"} stroke="var(--paper)" strokeWidth="7"/>}
        </g>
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
  return <Day className="mark" />;
}

export function MeetingArt({ filled, state, pose }: { filled: boolean; state?: string; pose?: number }) {
  const mood = filled ? "booked"
    : state === "your_decision" ? "decision"
    : state === "stopped" || state === "past" || state === "agreed_other" ? "stopped"
    : "asking";
  return <Day className="meeting-art" mood={mood} pose={pose} />;
}

export function WorkerSeat() {
  return (
    <div className="worker-seat" aria-hidden="true">
      <Portrait role="worker" />
      <Day />
    </div>
  );
}

export function Room({ beat }: { beat: number }) {
  return (
    <div className="land-room" data-beat={beat} aria-hidden="true">
      <Portrait role="worker" happy={beat === 3} />
      <div className="land-wall" key={beat}>
        {beat === 3 ? (
          <div className="land-arrive"><Portrait role="interpreter" happy /></div>
        ) : (
          <>
            <svg className="land-window" viewBox="0 0 600 120" aria-hidden="true">
              <path d="M8 101Q300 -60 592 101" stroke="var(--ink)" strokeDasharray="4 13" strokeWidth="3"/>
            </svg>
            <div className="land-clock">
              <Message kind={beat === 0 ? "note" : beat === 1 ? "reply" : "question"} />
            </div>
          </>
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
        {!change && [4,3,2,1].map(n => (
          <div key={n} className="land-file"><Message kind="note" /></div>
        ))}
        <div className="land-top-sheet"><Message kind="note" /></div>
      </div>
      {change && <><Day className="land-plant" /><Message kind="question" /></>}
    </div>
  );
}
