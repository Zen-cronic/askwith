"use client";

import { usePathname } from "next/navigation";
import { Mark } from "./look-art";
import "./footer.css";
import { NewTab } from "./new-tab";

const groups = [
  {
    title: "Product",
    links: [
      ["How it works", "/"],
      ["Try the demo", "/demo"],
      ["Full board", "/demo#board"],
    ],
  },
  {
    title: "Resources",
    links: [
      ["What we tested", "/results"],
      ["The FedEx case", "https://www.eeoc.gov/newsroom/supreme-court-denies-fedex-bid-review-punitive-damages-award-under-disabilities-act-0"],
      ["The 2022 study", "https://nsuworks.nova.edu/jadara/vol55/iss1/2/"],
    ],
  },
  {
    title: "About",
    links: [
      ["Privacy", "/privacy"],
      ["Sign-Speak", "https://www.sign-speak.com"],
    ],
  },
];

export function Footer() {
  const path = usePathname();
  const isPrivate = path === "/w" || path === "/r";

  // Pages where someone is working get one short row, so the footer never competes with the task.
  if (isPrivate || path === "/demo") {
    // A private page opens these in a new tab, so nobody loses it before saving the link.
    const Link = isPrivate ? NewTab : "a";
    return (
      <footer className="wrap foot-row">
        <nav aria-label="Footer">
          {!isPrivate && <a href="/">How it works</a>}
          <Link href="/results">What we tested</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
        <small>© 2026 Askwith</small>
      </footer>
    );
  }

  return (
    <footer className="foot">
      <div className="foot-in">
        <div className="foot-about">
          <a className="foot-brand" href="/">
            <Mark />
            Askwith
          </a>
          <p>Sign once. Your request stays open until an interpreter is booked.</p>
        </div>
        <nav aria-label="Footer">
          {groups.map(({ title, links }) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([name, href]) => (
                  <li key={name}>
                    {href.startsWith("http") ? <NewTab href={href}>{name}</NewTab> : <a href={href}>{name}</a>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="foot-end">
          <small>© 2026 Askwith</small>
          <small>Built with Sign-Speak IRIS 5</small>
        </div>
      </div>
    </footer>
  );
}
