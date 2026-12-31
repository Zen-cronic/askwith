import type { Metadata } from "next";
import { Brand } from "@/components/look-art";
import "../landing.css";
import "../results/results.css";
import { NewTab } from "@/components/new-tab";

export const metadata: Metadata = { title: "Privacy | Askwith" };

export default function Privacy() {
  return (
    <div className="land-page results">
      <header className="land-header">
        <a href="/">
          <Brand />
        </a>
        <a className="land-action" href="/demo">
          Try the demo
        </a>
      </header>
      <main>
        <h1>Privacy</h1>
        <p className="results-lead">The sample in the demo stays in your browser. This page is about requests you sign or type yourself.</p>
        <section>
          <h2>What we keep</h2>
          <ul>
            <li>Your request, the meeting dates, the replies and the record.</li>
            <li>Your video, when you sign your request.</li>
          </ul>
          <p>We keep these in a private store on Vercel. We use no advertising or tracking cookies.</p>
          <p>We delete a request 14 days after its last meeting. Download the record before then if you need it.</p>
        </section>
        <section>
          <h2>Who can see it</h2>
          <p>
            The worker and the manager each get a private link. Anyone with a link can open that page, so share it with care. The manager sees nothing until the worker approves the English.
          </p>
        </section>
        <section>
          <h2>What goes to Sign-Speak</h2>
          <ul>
            <li>Your video, so IRIS 5 can read it. We ask first.</li>
            <li>The manager’s words, if the worker asks for a signed version.</li>
          </ul>
          <p>
            We delete your video at Sign-Speak once it has been read. Sign-Speak keeps deleted files for up to 14 days, and readings and signed clips for 30 days. Its terms let it keep and train on what you send, with no end date.
          </p>
          <p>
            <NewTab href="https://www.sign-speak.com/legal/commercial">Sign-Speak’s terms</NewTab>
          </p>
        </section>
        <section>
          <h2>How to delete a request</h2>
          <p>
            Open the worker’s private link and choose Delete everything. It removes the request, our copy of the video and the record. Both links stop working, and we ask Sign-Speak to delete any upload that is left.
          </p>
        </section>
      </main>
    </div>
  );
}
