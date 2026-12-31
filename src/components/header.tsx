function Brand({ home }: { home?: boolean }) {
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
          <button onClick={() => open("plan")} aria-label="Follow-up plan" title="Follow-up plan">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M7 3v4M17 3v4M3 10h18M8 15h4" />
            </svg>
            <span>Follow-up plan</span>
          </button>
          <button onClick={() => open("record")} aria-label="Record" title="Request record">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="3" width="14" height="18" rx="2" />
              <path d="M9 8h6M9 12h6M9 16h4" />
            </svg>
            <span>Record</span>
          </button>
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
