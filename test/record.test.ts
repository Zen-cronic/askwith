import { describe, expect, it } from "vitest";
import { countsOf, recordAsCsv, statusOf, wentAheadWithout } from "../src/lib/record.ts";
import type { RecordEvent } from "../src/lib/types.ts";
import { all, ev, legalClaim, m1, m2, m3, reading, statuses } from "./helpers.ts";

const vague = () => ev.reply(reading("vague", { missing: ["confirmation"] }));
const offer = (about?: string[]) => ev.reply(reading("other_offer", { offer: "captions" }), "2027-01-04", about, "We can turn on captions.");

describe("R3 and R5 status of each meeting", () => {
  it("R3: a requested meeting with no reply is asked", () => {
    expect(statusOf("m1", [ev.request()])).toBe("asked");
  });

  it.each(["vague", "checking", "says_booked", "refused"] as const)("R6: a %s reply keeps the meeting still asking", (kind) => {
    expect(statusOf("m1", [ev.request(), ev.reply(reading(kind))])).toBe("still_asking");
  });

  it("R6: leaving after the question was asked keeps it still asking", () => {
    expect(statusOf("m1", [ev.request(), vague(), ev.question()])).toBe("still_asking");
  });

  it("R6: a promised answer date is not an answer", () => {
    expect(statusOf("m1", [ev.request(), ev.reply(reading("checking")), ev.question(), ev.promise("2027-01-08")])).toBe("still_asking");
  });

  it("R6 DERIVED: asking again after a vague reply keeps it still asking", () => {
    expect(statusOf("m1", [ev.request(), vague(), ev.followUp()])).toBe("still_asking");
  });

  it("R3: a reply about one meeting leaves the others asked", () => {
    const events = [ev.request(), ev.reply(reading("refused"), "2027-01-05", ["m1"])];
    expect(all.map((m) => statusOf(m.id, events))).toEqual(["still_asking", "asked", "asked"]);
  });

  it("R5: a confirmed booking makes the meeting booked", () => {
    expect(statusOf("m1", [ev.request(), vague(), ev.booking()])).toBe("booked");
  });

  it("R5: booking one date leaves the others alone", () => {
    const events = [ev.request(), vague(), ev.booking("2027-01-05", ["m2"])];
    expect(all.map((m) => statusOf(m.id, events))).toEqual(["still_asking", "booked", "still_asking"]);
  });

  it("R5: a cancellation reopens the meeting", () => {
    expect(statusOf("m1", [ev.request(), vague(), ev.booking(), ev.cancelled()])).toBe("still_asking");
  });

  it("R5: cancelling one date leaves the other bookings alone", () => {
    const events = [ev.request(), vague(), ev.booking(), ev.cancelled("2027-01-06", ["m3"])];
    expect(all.map((m) => statusOf(m.id, events))).toEqual(["booked", "booked", "still_asking"]);
  });

  it("R5: a new booking after a cancellation counts", () => {
    expect(statusOf("m1", [ev.request(), ev.booking(), ev.cancelled(), ev.booking("2027-01-07")])).toBe("booked");
  });

  it("R5 DERIVED: a later vague reply does not undo a confirmed booking", () => {
    expect(statusOf("m1", [ev.request(), ev.booking(), ev.reply(reading("vague"), "2027-01-06")])).toBe("booked");
  });

  it("R9: a meeting the worker stopped asking about is stopped", () => {
    expect(statusOf("m1", [ev.request(), vague(), ev.stopped()])).toBe("stopped");
    expect(statusOf("m1", [ev.request(), ev.stopped()])).toBe("stopped");
  });

  it("R9: stopping one meeting leaves the others going", () => {
    const events = [ev.request(), vague(), ev.stopped("2027-01-06", ["m1"])];
    expect(all.map((m) => statusOf(m.id, events))).toEqual(["stopped", "still_asking", "still_asking"]);
  });

  it("R9 DERIVED: a booked meeting stays booked when the worker stops asking", () => {
    expect(statusOf("m1", [ev.request(), ev.booking(), ev.stopped()])).toBe("booked");
  });

  it("R3 DERIVED: an event about an unknown meeting changes nothing", () => {
    expect(statusOf("m1", [ev.request(), ev.booking("2027-01-05", ["other"])])).toBe("asked");
  });

  it("R10 DERIVED: working out a status does not change the record", () => {
    const events = [ev.request(), vague(), ev.booking()];
    const before = structuredClone(events);
    expect(statuses).toContain(statusOf("m1", events));
    countsOf(all, events);
    recordAsCsv(all, events);
    expect(events).toEqual(before);
  });
});

describe("R8 the worker decides on an offer", () => {
  it("R8: an offer waits for the worker", () => {
    expect(statusOf("m1", [ev.request(), offer()])).toBe("your_decision");
  });

  it("R8 DERIVED: an offer still waits after the manager writes again", () => {
    expect(statusOf("m1", [ev.request(), offer(), ev.reply(reading("vague"), "2027-01-05")])).toBe("your_decision");
  });

  it("R8: accepting makes it agreed to something else, not booked", () => {
    expect(statusOf("m1", [ev.request(), offer(), ev.decision(true)])).toBe("agreed_other");
  });

  it("R8: turning the offer down keeps asking", () => {
    expect(statusOf("m1", [ev.request(), offer(), ev.decision(false)])).toBe("still_asking");
  });

  it("R8: accepting for one meeting does not accept for the others", () => {
    const events = [ev.request(), offer(), ev.decision(true, "2027-01-05", ["m1"])];
    expect(all.map((m) => statusOf(m.id, events))).toEqual(["agreed_other", "your_decision", "your_decision"]);
  });

  it("R8 DERIVED: a second offer after a refusal waits for the worker again", () => {
    expect(statusOf("m1", [ev.request(), offer(), ev.decision(false), offer()])).toBe("your_decision");
  });

  it("R5 DERIVED: a real booking after an accepted offer counts as booked", () => {
    expect(statusOf("m1", [ev.request(), offer(), ev.decision(true), ev.booking("2027-01-06")])).toBe("booked");
  });
});

describe("R11 numbers on the board", () => {
  it("R11: counts booked meetings and meetings still without an interpreter", () => {
    expect(countsOf(all, [ev.request(), vague(), ev.booking("2027-01-05", ["m1"])])).toMatchObject({ booked: 1, without: 2 });
  });

  it("R11: a meeting agreed to something else is still without an interpreter", () => {
    const events = [ev.request(), offer(), ev.decision(true, "2027-01-05", ["m1"]), ev.booking("2027-01-05", ["m2"])];
    expect(countsOf(all, events)).toMatchObject({ booked: 1, without: 2 });
    expect(statusOf("m1", events)).toBe("agreed_other");
  });

  it("R11: asked, refused, undecided and stopped meetings are all still without", () => {
    const events = [ev.request(), ev.reply(reading("refused"), "2027-01-05", ["m1"]), offer(["m2"]), ev.stopped("2027-01-06", ["m3"])];
    expect(countsOf(all, events)).toMatchObject({ booked: 0, without: 3 });
  });

  it("R11: a cancelled booking goes back to without", () => {
    expect(countsOf(all, [ev.request(), ev.booking(), ev.cancelled("2027-01-06", ["m1"])])).toMatchObject({ booked: 2, without: 1 });
  });

  it("R11: times asked counts requests, questions and follow-ups, once each", () => {
    const events = [ev.request(), vague(), ev.question(), ev.promise("2027-01-08"), ev.followUp(), ev.followUp("2027-01-08", undefined, false), ev.decision(false), ev.booking()];
    expect(countsOf(all, events).timesAsked).toBe(4);
  });

  it("R11: messages saved counts app questions and planned follow-ups only", () => {
    const events = [ev.request(), vague(), ev.question(), ev.question(), ev.followUp(), ev.followUp("2027-01-08", undefined, false)];
    expect(countsOf(all, events).messagesSaved).toBe(3);
  });

  it("R11: an empty record counts nothing and leaves every meeting without", () => {
    expect(countsOf(all, [])).toEqual({ booked: 0, without: 3, timesAsked: 0, messagesSaved: 0 });
    expect(countsOf([], [])).toEqual({ booked: 0, without: 0, timesAsked: 0, messagesSaved: 0 });
  });

  it("R11 DERIVED: booking the same meeting twice counts it once", () => {
    expect(countsOf(all, [ev.request(), ev.booking("2027-01-05", ["m1"]), ev.booking("2027-01-06", ["m1"])])).toMatchObject({ booked: 1, without: 2 });
  });
});

describe("R11 meetings that went ahead with no interpreter booked", () => {
  // m1 is on 2027-01-19.
  const after = "2027-01-20";

  it.each<[string, () => RecordEvent[]]>([
    ["was never answered", () => [ev.request()]],
    ["got a vague reply", () => [ev.request(), vague()]],
    ["was agreed to something else", () => [ev.request(), offer(), ev.decision(true)]],
    ["lost its booking", () => [ev.request(), ev.booking(), ev.cancelled()]],
    ["was only booked for another date", () => [ev.request(), ev.booking("2027-01-05", ["m2"])]],
    ["was stopped by the worker", () => [ev.request(), vague(), ev.stopped()]],
  ])("R11: a past meeting that %s went ahead without one", (_what, events) => {
    expect(wentAheadWithout(m1, events(), after)).toBe(true);
  });

  it("R11: a past meeting with a confirmed booking did not", () => {
    expect(wentAheadWithout(m1, [ev.request(), vague(), ev.booking()], after)).toBe(false);
  });

  it.each(["2027-01-18", "2027-01-19"])("R11: a meeting that has not passed yet did not (today is %s)", (today) => {
    expect(wentAheadWithout(m1, [ev.request(), offer(), ev.decision(true)], today)).toBe(false);
  });
});

// Standard CSV: quoted cells, doubled quotes, line breaks inside quotes.
function parse(csv: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const text = csv.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

const lines = (events: RecordEvent[]) => parse(recordAsCsv(all, events)).slice(1).map((cells) => cells.join(" | "));

describe("R10 the record as a file", () => {
  const history = () => [
    ev.request("2027-01-04", ["m1"], "Please book an interpreter."),
    ev.reply(reading("vague"), "2027-01-05", ["m1"], "We'll see what we can do."),
    ev.question("2027-01-06", ["m1"], "Is an interpreter booked?"),
    ev.promise("2027-01-15", "2027-01-07", ["m1"]),
    ev.followUp("2027-01-08", ["m1"], true, "Asking again."),
    ev.reply(reading("other_offer"), "2027-01-09", ["m1"], "Captions?"),
    ev.decision(false, "2027-01-10", ["m1"], "No thank you."),
    ev.booking("2027-01-11", ["m1"], "Example Interpreting Agency"),
    ev.cancelled("2027-01-12", ["m1"], "They are ill."),
    ev.stopped("2027-01-13", ["m1"]),
  ];

  it("R10: has a heading row, then one row for each event, in order", () => {
    const events = history();
    const rows = parse(recordAsCsv(all, events));
    expect(rows).toHaveLength(events.length + 1);
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    events.forEach((_, i) => {
      const day = i + 4;
      const pad = String(day).padStart(2, "0");
      expect(rows[i + 1].join(" | ")).toMatch(new RegExp(`2027-01-${pad}|Jan(uary)? ${day}\\b|\\b${day} Jan(uary)?`));
    });
  });

  it("R10: keeps the exact words of every request, reply, question and answer", () => {
    const events = history();
    const rows = lines(events);
    events.forEach((e, i) => {
      if ("text" in e) expect(rows[i]).toContain(e.text);
    });
  });

  it("R10: says who wrote each entry", () => {
    const who = { worker: /worker/i, manager: /manager/i, app: /\bapp\b|still asking/i };
    const events = history();
    const rows = lines(events);
    events.forEach((e, i) => expect(rows[i]).toMatch(who[e.by]));
  });

  it("R10: names who is providing the interpreter and the promised date", () => {
    const rows = lines(history());
    expect(rows[7]).toContain("Example Interpreting Agency");
    expect(rows[3]).toMatch(/2027-01-15|Jan(uary)? 15\b|\b15 Jan(uary)?/);
  });

  it("R10 DERIVED: shows which meeting an entry is about by its date", () => {
    expect(lines([ev.booking("2027-01-05", ["m2"])])[0]).toMatch(/2027-01-26|Jan(uary)? 26\b|\b26 Jan(uary)?/);
  });

  it("R10: keeps commas, quotes and line breaks inside one cell", () => {
    const text = 'Well, "maybe", he said.\nThen: no, not yet.';
    const rows = parse(recordAsCsv(all, [ev.reply(reading("vague"), "2027-01-05", ["m1"], text)]));
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain(text);
  });

  it.each(["=1+1", '=HYPERLINK("https://example.invalid","open")', "+15550100", "-2+3", "@SUM(A1)", "\t=1+1", "\r=1+1"])(
    "R10: text a spreadsheet could run as a formula is made harmless: %j",
    (text) => {
      const rows = parse(recordAsCsv(all, [ev.reply(reading("vague"), "2027-01-05", ["m1"], text), ev.booking("2027-01-06", ["m1"], text)]));
      for (const cell of rows.flat()) expect(cell).not.toMatch(/^[=+\-@\t\r]/);
      // The words are still there to read.
      const words = text.trim();
      expect(rows[1].some((cell) => cell.includes(words))).toBe(true);
      expect(rows[2].some((cell) => cell.includes(words))).toBe(true);
    },
  );

  it("R10 DERIVED: an empty record is only the heading row", () => {
    expect(parse(recordAsCsv(all, []))).toHaveLength(1);
  });

  it("R10: draws no legal conclusion", () => {
    expect(recordAsCsv([m1, m2, m3], history())).not.toMatch(legalClaim);
  });
});
