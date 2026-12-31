const ink = "var(--ink)",
  paper = "var(--paper)",
  aqua = "var(--band)";
const berry = "var(--berry)",
  pink = "var(--action)",
  sea = "var(--sea)";

export function Brand() {
  return (
    <div className="land-brand">
      <Mark />
      Still Asking
    </div>
  );
}

// The seat stays in place as the interpreter arrives.
function Seat({ empty = false }: { empty?: boolean }) {
  return (
    <g
      fill={empty ? "none" : sea}
      stroke={empty ? ink : "none"}
      strokeWidth="4"
      strokeDasharray={empty ? "8 9" : undefined}
    >
      <path
        d="M-34 132l-6 44m74-44 6 44"
        stroke={ink}
        strokeWidth={empty ? 4 : 7}
      />
      <rect x="-46" y="46" width="92" height="71" rx="22" />
      <rect
        x="-52"
        y="119"
        width="104"
        height="11"
        rx="7"
        fill={empty ? "none" : ink}
      />
    </g>
  );
}

function Person({
  role,
  waiting = false,
}: {
  role: "worker" | "manager" | "interpreter" | "employee";
  waiting?: boolean;
}) {
  const worker = role === "worker",
    manager = role === "manager";
  const skin =
    worker || role === "employee"
      ? "var(--brown)"
      : manager
        ? "var(--rose)"
        : "var(--tan)";
  const hair = manager ? "var(--hair)" : ink;
  return (
    <g>
      <path
        className="land-legs"
        d="M-22 114v45h-9m53-45v45h9"
        stroke={ink}
        fill="none"
        strokeWidth="14"
      />
      {worker && (
        <g fill={hair}>
          <circle cy="10" r="18" />
          <circle cx="-12" cy="13" r="12" />
          <circle cx="13" cy="14" r="12" />
          <rect x="-35" y="11" width="70" height="67" rx="32" />
          <path
            d="M-17 16q16-6 33 0"
            fill="none"
            stroke={pink}
            strokeWidth="5"
          />
        </g>
      )}
      <path
        d="M-41 118V99Q-41 68 0 68T41 99V118Z"
        fill={worker || role === "employee" ? berry : manager ? ink : sea}
      />
      <path
        d="M-41 112V99Q-41 68 0 68Q24 68 28 92V112Z"
        fill={worker || role === "employee" ? pink : manager ? sea : aqua}
      />
      <path d="M-32 94q1-8 8-11" stroke={paper} strokeWidth="4" fill="none" />
      <rect x="-10" y="54" width="20" height="25" rx="10" fill={skin} />
      <rect x="-28" y="18" width="56" height="50" rx="23" fill={skin} />
      {worker ? (
        <path
          fill={hair}
          d="M-32 48Q-11 43-5 25Q6 40 31 41L28 21L0 14L-28 21Z"
        />
      ) : manager ? (
        <path
          fill={hair}
          d="M-28 46Q-41 14-18 12C4 11 17 -5 29 9Q38 21 27 43L19 25Q9 33-20 31Z"
        />
      ) : (
        <g fill={hair}>
          {[-23, -12, 2, 16, 25].map((x, i) => (
            <circle key={x} cx={x} cy={[28, 18, 15, 18, 29][i]} r="12" />
          ))}
        </g>
      )}
      <g
        transform={
          worker ? "translate(5 0)" : manager ? "translate(-5 0)" : undefined
        }
        stroke={ink}
        fill="none"
      >
        {manager && (
          <path
            strokeWidth="2.5"
            d="M-19 40h16v6a8 8 0 0 1-16 0Zm22 0h16v6a8 8 0 0 1-16 0Zm-6 4h6"
          />
        )}
        <path d="M-11 44v2m22-2v2" strokeWidth="4" />
        <path d={waiting ? "M-5 57h11" : "M-5 55q5 6 11 0"} strokeWidth="2.8" />
      </g>
    </g>
  );
}

function Table({ width }: { width: number }) {
  return (
    <g fill={ink}>
      <path d={`M14 108v67m${width - 28} 0v-67`} stroke={ink} strokeWidth="9" />
      <rect y="100" width={width} height="14" rx="7" />
    </g>
  );
}

function Message({ beat }: { beat: number }) {
  return (
    <g className="land-message" key={beat}>
      <path
        d="M-46 0h58q17 0 17 17v21q0 15-17 15h-34l-19 13V53h-5q-16 0-16-15V17Q-62 0-46 0Z"
        transform={
          beat % 2 ? "translate(-16 0) scale(-1 1)" : "translate(16 0)"
        }
        fill={beat === 3 ? ink : paper}
      />
      {beat === 0 && (
        <path stroke={ink} strokeWidth="5" d="M-23 20h46m-46 13h31" />
      )}
      {beat === 1 &&
        [-18, 0, 18].map((x) => (
          <circle key={x} cx={x} cy="26" r="5" fill={ink} />
        ))}
      {beat === 2 && (
        <path
          stroke={ink}
          strokeWidth="5"
          fill="none"
          d="M-10 19c0-14 22-14 20 0q0 6-7 9l-3 4m0 9v.1"
        />
      )}
      {beat === 3 && (
        <path
          stroke={paper}
          strokeWidth="6"
          fill="none"
          d="M-15 26l10 10 21-22"
        />
      )}
    </g>
  );
}

export function Room({ beat }: { beat: number }) {
  return (
    <svg
      className="land-room"
      data-beat={beat}
      viewBox="0 0 810 254"
      aria-hidden="true"
    >
      <g className="land-wall">
        <g className="land-window">
          <rect x="628" y="18" width="152" height="142" rx="8" fill={paper} />
          <path d="M636 26h136v126H636Z" fill="var(--sky)" />
          <path
            d="M660 75q0-11 14-12q6-26 27-11q14-4 19 12q16-1 16 11Z"
            fill={paper}
          />
          <path d="M636 151v-46h26V91h23v34h45V94h26v18h16v39Z" fill={aqua} />
          <path
            stroke={paper}
            strokeWidth="7"
            d="M704 24v130m-73-68h144m-151 73h160"
          />
        </g>
        <g className="land-clock">
          <circle cx="176" cy="52" r="34" fill={sea} />
          <circle cx="176" cy="52" r="28" fill={paper} />
          <path stroke={ink} strokeWidth="5" d="M176 35v17l13 7" fill="none" />
        </g>
        <g className="land-plant" transform="translate(74 182)">
          <path
            d="M0 5Q-5-68 29-106M0 4Q-10-54-36-75M0 4Q12-32 45-45"
            stroke={ink}
            strokeWidth="5"
            fill="none"
          />
          <path
            d="M-15-42Q-63-48-59-99Q-7-87-15-42M4-61Q-2-118 49-129Q49-75 4-61"
            fill={sea}
          />
          <path
            d="M12-16Q28-62 67-55Q57-12 12-16M-6-12Q-41-9-54-39Q-18-43-6-12"
            fill={ink}
          />
          <path d="M-34 0h68l-8 50q-1 9-10 9h-32q-9 0-10-9Z" fill={berry} />
          <path d="M-34 0h53l-8 51q-1 8-10 8h-17q-9 0-10-9Z" fill={pink} />
          <path d="M-21 13l2 13" stroke={paper} strokeWidth="5" />
        </g>
      </g>
      <path d="M-49 243H859" stroke={sea} strokeWidth="4" />
      <g transform="translate(0 65)">
        <g transform="translate(258 0)">
          <Seat />
          <Person role="worker" waiting={beat === 1 || beat === 2} />
        </g>
        <g transform="translate(405 0)">
          <Seat empty={beat !== 3} />
          {beat === 3 && (
            <g className="land-arrive">
              <Person role="interpreter" />
            </g>
          )}
        </g>
        <g transform="translate(552 0)">
          <Seat />
          <Person role="manager" />
        </g>
        <path
          d="M184 79h-6q-18 14 6 16"
          fill="none"
          stroke={ink}
          strokeWidth="4"
        />
        <rect x="182" y="73" width="28" height="28" rx="5" fill={ink} />
        <path d="M189 80v7" stroke={paper} strokeWidth="3" />
        <path d="M291 96h48" stroke={paper} strokeWidth="8" />
        <path d="M302 90h30" stroke={sea} strokeWidth="4" />
        <rect x="506" y="72" width="92" height="29" rx="6" fill={ink} />
        <circle cx="552" cy="86" r="5" fill={aqua} />
        <g transform="translate(135 0)">
          <Table width={540} />
        </g>
      </g>
      <g transform="translate(405 7)">
        <Message key={beat} beat={beat} />
      </g>
    </svg>
  );
}

const dates = [
  "Tue Jan 5",
  "Thu Jan 7",
  "Tue Jan 12",
  "Thu Jan 14",
  "Tue Jan 19",
  "Thu Jan 21",
  "Tue Jan 26",
  "Thu Jan 28",
];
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
            <MeetingArt filled={filled} />
            {filled ? "Booked" : "Still asking"}
          </li>
        );
      })}
    </ul>
  );
}

function FileStack({ single }: { single: boolean }) {
  return (
    <g>
      {Array.from({ length: single ? 1 : 13 }, (_, i) => (
        <g key={i} transform={`translate(${[0, 5, -4, 3][i % 4]} ${-10 * i})`}>
          <g className="land-file" style={{ animationDelay: `${i * 85}ms` }}>
            <rect
              x="-52"
              y="-12"
              width="104"
              height="12"
              rx="4"
              fill={i % 3 === 0 ? ink : sea}
            />
            <path d="M-46-7h73" stroke={paper} strokeWidth="5" />
          </g>
        </g>
      ))}
      <g transform={single ? "translate(0 -74)" : "translate(0 -194)"}>
        <g className="land-top-sheet">
          <rect x="-44" width="88" height="63" rx="7" fill={ink} />
          <rect x="-40" y="4" width="80" height="54" rx="4" fill={paper} />
          <path
            d="M-26 19h52m-52 12h52m-52 12h30"
            stroke={sea}
            strokeWidth="5"
          />
        </g>
      </g>
    </g>
  );
}

export function ImpactArt({ change = false }: { change?: boolean }) {
  return (
    <svg className="land-impact-art" viewBox="0 0 344 230" aria-hidden="true">
      <path d="M14 214H330" stroke={sea} strokeWidth="4" />
      <g transform="translate(74 35)">
        <Seat />
        <Person role="employee" waiting={!change} />
      </g>
      {change ? (
        <g>
          <g transform="translate(270 35)">
            <Seat />
            <Person role="manager" />
          </g>
          <g transform="translate(201 12) scale(.8)">
            <Message beat={2} />
          </g>
          <rect x="226" y="108" width="88" height="28" rx="5" fill={ink} />
          <circle cx="270" cy="122" r="5" fill={aqua} />
        </g>
      ) : (
        <g transform="translate(270 35)">
          <Seat empty />
        </g>
      )}
      <g transform="translate(153 135) scale(.56)">
        <FileStack single={change} />
      </g>
      <g transform="translate(12 35)">
        <Table width={320} />
      </g>
    </svg>
  );
}

export function Mark() {
  return (
    <svg className="mark" aria-hidden="true" viewBox="0 0 40 40">
      <path stroke={ink} strokeWidth="5" d="M10 26 8 37m22-11 2 11" />
      <rect x="5" y="1" width="30" height="25" rx="9" fill={ink} />
      <path d="M12 11q0-4 5-4" stroke={paper} strokeWidth="3" fill="none" />
      <rect x="1" y="20" width="38" height="10" rx="5" fill={ink} />
      <rect x="4" y="22" width="32" height="5" rx="2.5" fill={aqua} />
    </svg>
  );
}
export function MeetingArt({ filled }: { filled: boolean }) {
  return (
    <svg className="meeting-art" viewBox="0 0 110 64" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="4">
        <path d="M10 42v17m90 0V42M19 49h20m-17 0v8m14-8v8" />
      </g>
      <g fill="currentColor">
        <rect x="11" y="14" width="36" height="25" rx="7" />
      </g>
      <g
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="3"
        strokeDasharray={filled ? undefined : "5 5"}
      >
        <rect x="64" y="14" width="34" height="23" rx="6" />
        <path d="M73 49v8m16 0V49M70 49h22" />
      </g>
      <g transform="translate(29 5) scale(.34)">
        <Person role="worker" waiting={!filled} />
      </g>
      {filled && (
        <g transform="translate(81 5) scale(.34)">
          <Person role="interpreter" />
        </g>
      )}
      <path d="M7 43h96" stroke="currentColor" strokeWidth="5" />
    </svg>
  );
}

export function WorkerSeat() {
  return (
    <svg className="worker-seat" aria-hidden="true" viewBox="0 0 244 192">
      <g transform="translate(59 9)">
        <circle r="18" cy="12" fill={ink} />
        <rect x="-32" y="18" width="64" height="60" rx="28" fill={ink} />
        <path d="M-44 118V98q0-38 44-38t44 38v20Z" fill={berry} />
        <path d="M-44 109V98q0-38 44-38t31 49Z" fill={pink} />
        <path stroke={paper} strokeWidth="5" d="M-32 87q2-8 10-11" />
        <g transform="translate(0 27) scale(.88)">
          <Seat />
        </g>
      </g>
      <g transform="translate(184 9)">
        <Seat empty />
      </g>
    </svg>
  );
}
