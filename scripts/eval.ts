import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { statusOf } from "../src/lib/record.ts";
import { readReply } from "../src/lib/reply.ts";
import type { RecordEvent, ReplyKind } from "../src/lib/types.ts";
import { keywordKind } from "./keyword-baseline.ts";

// Compares the reply rules with a plain keyword rule on the 40 replies we wrote and labelled ourselves.
const set: { text: string; kind: ReplyKind }[] = JSON.parse(readFileSync("test/replies.json", "utf8"));

// The keyword rule marks a meeting booked as soon as it reads "booked". Ours needs the confirmation form, so we check the real status.
const booksAfter = (text: string) => {
  const base = { at: "2027-01-05T15:00:00.000Z", meetingIds: ["m"] };
  const events: RecordEvent[] = [
    { ...base, id: "1", type: "request", by: "worker", text: "Please book an interpreter.", signed: false },
    { ...base, id: "2", type: "reply", by: "manager", text, reading: readReply(text) },
  ];
  return statusOf("m", events) === "booked";
};

const rows = set.map(({ text, kind }) => ({
  text,
  label: kind,
  rules: readReply(text).kind,
  keywords: keywordKind(text),
  rulesBooked: booksAfter(text),
  keywordsBooked: keywordKind(text) === "says_booked",
}));
const count = (test: (row: (typeof rows)[number]) => boolean) => rows.filter(test).length;
const score = {
  replies: rows.length,
  rules: {
    rightFollowUp: count((r) => r.rules === r.label),
    readAsBookedByMistake: count((r) => r.rules === "says_booked" && r.label !== "says_booked"),
    meetingsMarkedBooked: count((r) => r.rulesBooked),
  },
  keywords: {
    rightFollowUp: count((r) => r.keywords === r.label),
    readAsBookedByMistake: count((r) => r.keywords === "says_booked" && r.label !== "says_booked"),
    meetingsMarkedBooked: count((r) => r.keywordsBooked),
  },
};

// The very first run, before any change to the rules. Kept so the later score can be read beside it.
const first = { rightFollowUp: 31, readAsBookedByMistake: 0, meetingsMarkedBooked: 0 };
const changed =
  "After the first run, code reviews asked for three changes: saying that captions or notes are unavailable is no longer an offer, one \"unavailable\" covers every option in the same list, and \"I'll tell you by\" a date means they are checking. Nobody looked at which of these 40 replies were misread before making them.";

const table = [
  `| ${rows.length} manager replies | Still Asking, first run | Still Asking, now | Keyword rule |`,
  "|---|---|---|---|",
  `| Right kind of follow-up question | ${first.rightFollowUp} | ${score.rules.rightFollowUp} | ${score.keywords.rightFollowUp} |`,
  `| Read as "booked" when it wasn't | ${first.readAsBookedByMistake} | ${score.rules.readAsBookedByMistake} | ${score.keywords.readAsBookedByMistake} |`,
  `| Meetings marked booked from words alone | ${first.meetingsMarkedBooked} | ${score.rules.meetingsMarkedBooked} | ${score.keywords.meetingsMarkedBooked} |`,
].join("\n");

mkdirSync("docs/results", { recursive: true });
writeFileSync("docs/results/replies.json", JSON.stringify({ note: "We wrote and labelled these replies ourselves, before the rules were run on them.", changed, first, score, rows }, null, 2) + "\n");
writeFileSync("docs/results/replies.md", `# Reading a manager's reply\n\nWe wrote and labelled these replies ourselves, before the rules were run on them. Run it again with \`pnpm eval\`.\n\n${table}\n\n${changed}\n`);
console.log(table);
