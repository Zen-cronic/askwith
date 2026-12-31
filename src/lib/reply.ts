import { dayInWords } from "./dates.ts";
import type { Meeting, ReplyReading } from "./types.ts";

// Plain rules, no language model. The kind only picks the next question. It can never book anything.

const negated = /\b(not|no|never|nothing|none|nobody|neither|nor|without|unable|cannot|cant|dont|wont|isnt|hasnt|havent)\b|n't\b/;

// A coworker or relative who signs, in place of an interpreter
const signers = [
  /\b(knows?|knew|learned|learnt|learning|learns|studied|took|takes|does|uses?|speaks?|understands?) (\w+ ){0,3}(sign|asl|signing)\b(?! (off|up|the|in|on)\b)/,
  /\b(who|can|could|that|he|she|they|someone|somebody) (also )?signs?\b(?! (off|up|the|in|on|it|a|this)\b)|\bsigns (a (bit|little)|some|fluently|well)\b/,
  /\b(coworker|co-worker|colleague|teammate|team mate|friend|son|daughter|wife|husband|sister|brother|cousin|family member|relative|classmate) (\w+ ){0,6}(sign|signs|signing|interpret|asl)\b/,
];
const captions = "captions?|captioning|closed caption\\w*|subtitles?|cart services?|transcripts?|transcription|speech[- ]to[- ]text|voice[- ]to[- ]text|dictation";
const notes = "notes|note[- ]?takers?|summary|summaries|recap|write[- ]?up|slides|recording|recorded|meeting minutes|the minutes";
const offers = [
  ...signers,
  new RegExp(`\\b(${captions})\\b`),
  new RegExp(`\\b(${notes})\\b`),
  /\b(lip[- ]?read\w*|whiteboard|write (it|things|everything|that|stuff) down|(type|typing) (it|things|everything|in|into)|in the chat|(translation|interpreting|sign language) app)\b/,
  /\b(sit|seat|seated) (\w+ ){0,3}(front|near|next to|close|beside)\b|\b(speak|talk) (\w+ )?(slowly|slower|clearly)\b/,
  /\b(skip|miss|sit out) (this|that|the|it)\b|\b(don't|do not) (have|need) to (come|attend|be there|join)\b|\bfill you in\b|\bcatch you up\b/,
  /\binstead\b|\brather than an? (asl )?interpreter\b/,
];

const done = "booked|reserved|confirmed|arranged|scheduled|secured|sorted|hired|organi[sz]ed|lined up|all set|taken care of|done|found (one|an interpreter|someone)|got (you )?(one|an interpreter)";
const isDone = new RegExp(`\\b(${done})\\b`);
const notDoneYet = new RegExp(
  `(\\b(will|shall|to be|to get|to have|going to|be|get|getting|gets|once|when|if|until|unless|should|hope|hoping|trying|need|needs|could|can|might|may|would|want|almost|nearly|before)|'ll)\\b( [\\w']+){0,4} (${done})\\b`,
);
const coming = /\binterpreter (\w+ )?(will be|is going to be|is|'ll be) (there|here|coming|attending|joining|on site)\b/;
const otherThing = /\b(room|projector|venue|flight|hotel|catering|car|table|(meeting|call|session|time) (is|has been|was))\b/;

const refusals = [
  /\b(can't|cannot|cant|can not|won't|wont|will not|unable to|not able to|not going to|not willing to|aren't going to|isn't going to|don't|do not|couldn't) (\w+ ){0,3}(provide|afford|pay|do|offer|approve|fund|cover|justify|book|hire|get|arrange|accommodate|support|have|supply|spend|authori[sz]e|organi[sz]e|bring|make)\b/,
  /\b(no|not|isn't|not enough|out of|over|don't have|haven't|lack) (\w+ ){0,4}(budget|money|funds|funding)\b|\bbudget (is|was|has been) (\w+ )?(spent|gone|used|frozen|tight|maxed)\b/,
  /\b(denied|declined|rejected|refused|turned (it |this |that )?down|said no|says no)\b/,
  /\btoo (expensive|costly|much money|pricey)\b|\bcosts? too much\b/,
  /\b(not|isn't|don't think it's|don't think that's) (\w+ )?(possible|necessary|needed|required|feasible|an option|happening|something we|in the cards|reasonable)\b/,
  /\b(don't|doesn't|do not|does not) (\w+ )?(need|see (the|a) need)\b/,
  /\bnot (this|at this) time\b|\bout of the question\b|\bno can do\b/,
  /^(sorry,? |unfortunately,? |i'm afraid,? )*(no|nope|nah)\b(?! (problem|problems|worries|worry|doubt|idea|update|updates|news|need to|rush|issue|issues|one\b))/,
];
// Sounds like a refusal, but only means "I don't know yet".
const unsure = /\b(can't|cannot|couldn't|don't) (\w+ )?(say|tell|promise|confirm|guarantee|know|see why not|wait)\b|\b(might|may) not\b|\b(probably|maybe|perhaps)\b/;

const checks = [
  /\b(checking|looking into|look into|looking at|looking for|working on|asking|waiting|reviewing|finding out|figuring|contacting|chasing|in progress|in the works|in process|under review|pending|on it)\b/,
  /\b(let me|i'll|we'll|i will|we will|i need to|we need to|i have to|we have to|going to|need to|gonna|should|can) (\w+ ){0,2}(check|ask|find out|get back|look into|talk to|speak to|speak with|talk with|confirm|follow up|reach out|contact|email|call|raise|run (it|this)|book|arrange|request|order|hire|organi[sz]e|answer|update|see if|have an answer|know (more|by|on|after|soon))\b/,
  /\b(i'll|we'll|you'll|i will|we will|you will|i can|we can|you should) (\w+ ){0,3}(tell you|answer|reply|respond|decide|know|hear( from (me|us))?|decision|news) (\w+ ){0,2}(by|on|before|after|today|tomorrow|tonight|soon|next|this)\b/,
  /\b(get back to you|let you know|keep you (posted|updated)|be in touch|circle back|hear back|haven't heard|find out)\b(?! if (that|this|it|anything|things|something) changes?)/,
  /\b(asked|emailed|contacted|called|messaged|forwarded|passed|sent|submitted|requested) (\w+ ){0,4}(hr|finance|agency|agencies|boss|director|admin|office|facilities|request|quote|approval|on to|along)\b/,
  /\b(needs?|requires?|awaiting|subject to) (\w+ ){0,3}(approval|sign[- ]off|permission|authori[sz]ation)\b/,
  /(\b(not|nothing|nobody|no interpreter)|n't) (\w+ ){0,4}(booked|confirmed|arranged|scheduled|sorted|reserved|found)\b|\bnot yet\b/,
  /\btrying to (find|get|book|arrange|line up|hire)\b/,
];

const reasons = /\b(because|since|due to|budget|money|funds?|funding|costs?|costly|expensive|policy|short notice|too late|too short|not enough|available|availability|only (\w+ )?(minutes|meeting|short|informal)|informal|optional|necessary|needed)\b/;
const deciders =
  /\b(hr|human resources|finance|head office|leadership|the board|the director|my (boss|manager|director)|our (boss|manager|director)|the principal|the district|admin|upper management) (\w+ )?(said|says|decided|decides|declined|denied|rejected|refused|turned|won't|will not|makes?|has|have)\b|\b(my decision|i decided|i decide|it's up to|decision is|decided by|(declined|denied|rejected|refused) by)\b/;
const namedProvider =
  /\b([Ff]rom|[Tt]hrough|[Ww]ith|[Bb]y|[Vv]ia|[Pp]rovider is|[Nn]ame is|[Cc]alled) (?!(?:HR|ASL|I|The|Our|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)\b)[A-Z][\w&'-]+/;

const sentencesOf = (text: string) => text.split(/(?<=[.!?;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const clausesOf = (sentence: string) => sentence.split(/,?\s+(?:but|however|though|although|so)\s+|[,;:\u2014]\s*/).filter(Boolean);
const lower = (text: string) => text.replace(/[\u2018\u2019]/g, "'").toLowerCase();

function booked(sentence: string): boolean {
  if (sentence.endsWith("?")) return false;
  return clausesOf(sentence).some(
    (c) => ((isDone.test(c) && !notDoneYet.test(c)) || coming.test(c)) && !negated.test(c) && (/\binterpreter/.test(c) || !otherThing.test(c)),
  );
}

// "Captions are unavailable", "captions won't work"
const notAvailable = /^(?: (?!(?:if|when|because|since|as|unless|until|and|where)\b)[\w-]+){0,3} (?:unavailable|impossible|no longer|out of the question|not|(?:are|is|was|were|wo|ca|do|does|could|would)n't|cannot)\b/;

// "Captions, notes and a transcript" is one list, and one "unavailable" or "can't" covers all of it. So only its first name is kept.
// Up to three words may describe each one ("automatic transcripts"), but not words that start a new offer ("we can send notes").
const starts = "i|we|you|he|she|they|it|there|this|that|someone|somebody|people|is|are|was|were|be|not|but|so|if|can|could|will|would|may|might|should|do|does|have|has|send|share|give|take|takes|make|provide|offer|use|get|write|turn|try";
const thing = `(?:(?!(?:${starts})\\b)[\\w-]+\\s+){0,3}(?:${captions}|${notes})`;
const listed = new RegExp(`\\b(${captions}|${notes})(?:(?:\\s*,\\s*(?:(?:and|or|nor)\\s+)?|\\s+(?:and|or|nor)\\s+)${thing}\\b)+`, "g");

// "We can't do captions" is not an offer. "You don't have to come" is.
const offered = (sentence: string) =>
  clausesOf(sentence.replace(listed, "$1")).some((clause) => offers.some((words) => {
    const match = words.exec(clause);
    return match !== null && !negated.test(clause.slice(0, match.index)) && !notAvailable.test(clause.slice(match.index + match[0].length));
  }));

export function readReply(text: string): ReplyReading {
  const sentences = sentencesOf(text);
  const read = sentences.map(lower);

  // An interpreter who is booked, with captions as well, is not an offer of something else.
  const interpreterBooked = read.some((s) => booked(s) && /\binterpreters?\b/.test(s) && !/\b(instead|rather than)\b/.test(s) && !signers.some((o) => o.test(s)));
  const offer = sentences.find((_, i) => offered(read[i]));
  if (offer && !interpreterBooked) return { kind: "other_offer", missing: [], offer };

  // When a reply both refuses and says it is checking, the later part is where things stand.
  let last: "refused" | "checking" | undefined;
  for (const sentence of read) {
    for (const clause of clausesOf(sentence)) {
      if (refusals.some((r) => r.test(clause)) && !unsure.test(clause)) last = "refused";
      else if (!sentence.endsWith("?") && checks.some((c) => c.test(clause))) last = "checking";
    }
  }
  if (last !== "refused" && read.some(booked)) {
    return { kind: "says_booked", missing: namedProvider.test(text) ? ["confirmation"] : ["confirmation", "provider"] };
  }
  if (last === "refused") {
    const all = read.join(" ");
    const missing: ReplyReading["missing"] = [];
    if (!reasons.test(all)) missing.push("reason");
    if (!deciders.test(all)) missing.push("who_decides");
    return { kind: "refused", missing };
  }
  // A date typed here still has to be picked and confirmed, so it stays missing.
  if (last === "checking") return { kind: "checking", missing: ["answer_date"] };
  return { kind: "vague", missing: ["confirmation"] };
}

// One specific question for the manager, about one meeting.
export function nextQuestion(reading: ReplyReading, meeting: Meeting): string {
  const day = dayInWords(meeting.date);
  const needs = (what: ReplyReading["missing"][number]) => reading.missing.includes(what);
  switch (reading.kind) {
    case "says_booked":
      return needs("provider")
        ? `Who is providing the ASL interpreter for ${day}? Please confirm the name or the agency.`
        : `Can you confirm that a human ASL interpreter is booked for ${day}, and who is providing them?`;
    case "checking":
      return `When will you have an answer about the interpreter for ${day}? Please pick the date you will answer by.`;
    case "refused":
      if (needs("reason") && needs("who_decides")) return `Why can't an ASL interpreter be booked for ${day}, and who makes that decision?`;
      if (needs("who_decides")) return `Who makes the decision about an ASL interpreter for ${day}?`;
      if (needs("reason")) return `What is the reason an ASL interpreter can't be booked for ${day}?`;
      return `Will you ask the person who decides to look again at an ASL interpreter for ${day}?`;
    case "other_offer":
      return `The person who asked will decide about this offer. Until then, can an ASL interpreter still be booked for ${day}?`;
    case "vague":
      return `Is an ASL interpreter booked for ${day}?`;
  }
}
