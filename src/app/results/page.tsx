import type { Metadata } from "next";
import { Brand } from "@/components/look-art";
import "../landing.css";
import "./results.css";
import { NewTab } from "@/components/new-tab";

export const metadata: Metadata = { title: "What we tested | Askwith" };

const replies = [
  ["Asked the right kind of follow-up question", "31 of 40", "13 of 40"],
  ["Read a reply as “booked” when it wasn’t", "0", "2"],
  ["Marked a meeting booked from words alone", "0", "6"],
];

export default function Results() {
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
        <h1>What we tested</h1>
        <p className="results-lead">
          A signed request can be misread, and so can a manager’s reply. We checked what Askwith does when that happens.
        </p>
        <section>
          <h2>Words alone never book a meeting</h2>
          <p>We wrote 40 manager replies and labelled each one before the test.</p>
          <table>
            <thead>
              <tr>
                <th scope="col">40 manager replies</th>
                <th scope="col">Askwith</th>
                <th scope="col">A keyword rule</th>
              </tr>
            </thead>
            <tbody>
              {replies.map(([what, ours, rule]) => (
                <tr key={what}>
                  <th scope="row">{what}</th>
                  <td>{ours}</td>
                  <td>{rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>The keyword rule only looks for booking words, so it is easy to beat. Real replies may be harder than ours.</p>
        </section>
        <section>
          <h2>A changed date is held back</h2>
          <p>
            On December 30, 2026 we made six signed clips, and IRIS 5 read each one back. Four kept their meaning. Two didn’t, so the app doesn’t play them.
          </p>
          <dl>
            <div>
              <dt>The reply</dt>
              <dd>An ASL interpreter is booked for Tuesday, January 5 at 9.</dd>
            </div>
            <div>
              <dt>What IRIS 5 read</dt>
              <dd>ASL interpreters are booked for Tuesday, January 4 at 9 PM.</dd>
            </div>
          </dl>
          <p>We can’t tell if the signing or the reading was wrong. Either way, the worker gets the written reply.</p>
        </section>
        <section>
          <h2>The worker approves every request</h2>
          <p>
            We ran 14 clips of people signing and got 13 readings from IRIS 5. By our own comparison, the meaning changed in 5. The clips were signed from written English, so this isn’t a score for IRIS 5. It is why the manager sees nothing until the worker approves the English.
          </p>
          <p>
            <NewTab href="https://huggingface.co/datasets/facebook/2M-Flores-ASL">The clips, from 2M-Flores ASL</NewTab>
          </p>
        </section>
        <section>
          <h2>What we haven’t tested</h2>
          <ul>
            <li>A fluent signer hasn’t reviewed the app or these comparisons.</li>
            <li>We used recorded clips and desktop browsers, not a physical phone.</li>
            <li>We found no study showing that follow-up questions get interpreters booked, so we don’t promise that.</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
