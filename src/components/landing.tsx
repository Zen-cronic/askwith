"use client";

import { useEffect, useState, useRef } from "react";
import { Brand, ImpactArt, Meetings, Room, Sticker } from "./look-art";
import "@/app/landing.css";
import { NewTab } from "./new-tab";

const captions = [
  "You sign one request for every meeting.",
  'The manager says "We\'ll see what we can do."',
  'Askwith asks back: "Is an interpreter booked for Tuesday?"',
  "Booked. The other seven stay open.",
];
const facts = [
  "IRIS 5 turns the worker's signing into English. The worker approves it.",
  "The manager's reply can come back in ASL. IRIS 5 reads it back first.",
  "Only a confirmed human interpreter counts as booked.",
];

function Impact() {
  const reason = useRef<HTMLElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          reason.current?.classList.add("land-seen");
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(reason.current!.querySelector("svg")!);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <section className="land-impact land-reason" ref={reason}>
        <div>
          <h2>
            He kept asking. <span>FedEx delayed for nearly two years.</span>
          </h2>
          <p>
            A deaf worker asked again and again for ASL interpreters at required
            meetings. A jury found against FedEx in 2006.
          </p>
          <NewTab href="https://www.eeoc.gov/newsroom/supreme-court-denies-fedex-bid-review-punitive-damages-award-under-disabilities-act-0">
            EEOC on the FedEx case
          </NewTab>
          <p className="land-study">
            <strong>“It felt like having a second job”</strong>
            The title of a 2022 study of 17 Deaf professionals and their access
            to interpreters at work.
          </p>
          <NewTab href="https://nsuworks.nova.edu/jadara/vol55/iss1/2/">
            Read about the 2022 study
          </NewTab>
        </div>
        <ImpactArt />
      </section>
      <section className="land-impact land-change">
        <ImpactArt change />
        <div>
          <h2>Now the manager's page does the asking.</h2>
          <ol>
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ol>
          <DemoLink />
        </div>
      </section>
    </>
  );
}

function Story() {
  const [beat, setBeat] = useState(0);
  const [running, setRunning] = useState(true);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    function sync() {
      setReduced(preference.matches);
      if (preference.matches) setBeat(3);
    }
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!running || beat === 3 || reduced) return;
    const timer = setTimeout(() => setBeat(beat + 1), 4300);
    return () => clearTimeout(timer);
  }, [beat, running, reduced]);
  const ending = beat === 3;
  return (
    <section className="land-story" data-frame={beat} data-paused={!running}>
      <div className="land-stage">
        <Sticker kind="calendar" className="land-prop land-calendar" />
        <Sticker kind="chair" className="land-prop land-chair" />
        <div className="land-picture">
          <Room beat={beat} />
          {reduced ? (
            <ol className="land-captions">
              {captions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          ) : (
            <p className="land-caption" aria-live="polite">
              {captions[beat]}
            </p>
          )}
        </div>
        <Meetings dated booked={ending} />
      </div>
      {!reduced && (
        <div className="land-controls">
          <button
            className="land-toggle"
            onClick={() => {
              if (ending) {
                setBeat(0);
                setRunning(true);
              } else setRunning(!running);
            }}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {ending ? (
                <path
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  d="M3 3v6h6M3 9a7 7 0 1 1 1 6"
                />
              ) : (
                <path
                  fill="currentColor"
                  d={running ? "M4 3h4v14H4Zm8 0h4v14h-4Z" : "M5 2v16l12-8Z"}
                />
              )}
            </svg>
            {ending ? "Play again" : running ? "Pause" : "Play"}
          </button>
          {captions.map((line, i) => (
            <button
              key={line}
              aria-label={`Show part ${i + 1} of 4`}
              aria-pressed={beat === i}
              onClick={() => {
                setBeat(i);
                setRunning(true);
              }}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function DemoLink() {
  return (
    <a className="land-action" href="/demo">
      Try the demo
    </a>
  );
}

export default function Landing() {
  return (
    <div className="land-page">
      <header className="land-header">
        <Brand />
        <DemoLink />
      </header>
      <main>
        <div className="land-intro">
          <h1>
            <span>Sign once.</span> Your request stays open until an interpreter
            is booked.
          </h1>
          <p>
            For Deaf workers who need an ASL interpreter at regular meetings.
          </p>
          <DemoLink />
        </div>
        <Story />
        <Impact />
      </main>
    </div>
  );
}
