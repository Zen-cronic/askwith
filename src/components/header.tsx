import { Mark } from "./look-art";
export function Brand({ home }: { home?: boolean }) {
  const name = (
    <>
      <Mark />
      Still Asking
    </>
  );
  return home ? (
    <a className="brand" href="/">
      {name}
    </a>
  ) : (
    <div className="brand">{name}</div>
  );
}

export function GuideHeader() {
  return (
    <header className="mast">
      <div className="wrap">
        <Brand home />
        <nav>
          <a className="button" href="#board">
            Skip to the full board
          </a>
        </nav>
      </div>
    </header>
  );
}

// A private board has no link home, so nobody leaves it before saving the link.
export function Header({
  open,
  home,
}: {
  open: (panel: "record" | "plan" | "new") => void;
  home?: boolean;
}) {
  return (
    <header className="mast">
      <div className="wrap">
        <Brand home={home} />
        <nav>
          <button onClick={() => open("new")} aria-label="New request">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v16M4 12h16" />
            </svg>
            <span>New request</span>
            <b className="compact-only">New</b>
          </button>
        </nav>
      </div>
    </header>
  );
}
export function BoardTools({
  open,
}: {
  open: (panel: "record" | "plan") => void;
}) {
  return (
    <nav>
      {" "}
      <button
        onClick={() => open("plan")}
        aria-label="Follow-up plan"
        title="Follow-up plan"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 3v4M17 3v4M3 10h18M8 15h4" />
        </svg>
        <span>Follow-up plan</span>
      </button>
      <button
        onClick={() => open("record")}
        aria-label="Record"
        title="Request record"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>
        <span>Record</span>
      </button>
    </nav>
  );
}
