import { randomUUID } from "node:crypto";
import { dayAt, isTimeZone } from "../../../lib/dates.ts";
import { conflicts } from "../../../lib/facts.ts";
import type { Setting } from "../../../lib/types.ts";
import { dropJob, refuseBlocked, rememberUpload } from "../../../server/clips.ts";
import { countUse, hash, jsonBody, newToken, Problem, reply, route, tokenHash } from "../../../server/http.ts";
import { linesOf, mustBeTrue, seriesOf } from "../../../server/input.ts";
import { mostDays } from "../../../server/files.ts";
import { daysUntil, lastDayOf, readingFolder, requestFolder, store, type StoredRequest } from "../../../server/store.ts";

export const maxDuration = 50;

// Saves an approved request and gives back the two private links. Send the reading's token when the words came from a clip.
export const POST = route(async (request) => {
  const body = await jsonBody(request);
  mustBeTrue(body.adult, "Please confirm that you are 18 or older.");
  mustBeTrue(body.agree, "Please agree before sending your request.");
  mustBeTrue(body.approved, "Please approve the English first.");
  const { series, meetings } = seriesOf(body.series);
  const lines = linesOf(body.lines);
  const words = lines.map((l) => l.text).join(" ");
  const setting = (["work", "school", "public"] as Setting[]).find((s) => s === body.setting);
  if (!setting) throw new Problem(400, "check_input", "Pick a setting: work, school or public.");
  if (!isTimeZone(body.timeZone)) throw new Problem(400, "check_input", "The time zone is missing.");
  refuseBlocked(series.name, series.place, words);
  const at = new Date().toISOString();
  if (meetings.at(-1)!.date < dayAt(at, body.timeZone)) throw new Problem(400, "check_input", "All of these meetings are in the past.");
  if (daysUntil(lastDayOf({ meetings })) > mostDays) throw new Problem(400, "check_input", "The last meeting is too far ahead. Pick a last date within the next 23 months.");
  const questions = conflicts(words, series);
  if (questions.length && body.datesChecked !== true) {
    throw new Problem(409, "check_dates", "The words and the typed dates or times differ.", { questions });
  }

  const reading = request.headers.has("authorization") ? await store().getJob(readingFolder(tokenHash(request))) : null;
  if (request.headers.has("authorization") && (reading?.kind !== "reading" || reading.state !== "done")) {
    throw new Problem(409, "reading_not_ready", "The reading is not ready. Wait for it, or type instead.");
  }
  await countUse(request, "request");

  const share = body.shareVideo === true;
  const [worker, manager] = [newToken(), newToken()];
  const id = hash(worker);
  const clip = share && reading ? await store().getVideo(reading.id) : null;
  const saved: StoredRequest = {
    id,
    managerHash: hash(manager),
    setting,
    series,
    meetings,
    timeZone: body.timeZone,
    lines,
    video: clip ? reading!.type : share && body.sample === true ? "sample" : "none",
    first: { id: randomUUID(), at, meetingIds: meetings.map((m) => m.id), type: "request", by: "worker", text: words, signed: !!reading || body.sample === true },
  };
  if (clip) await store().putVideo(requestFolder(id), clip, lastDayOf(saved));
  if (reading) await rememberUpload(saved, reading);
  await store().createRequest(saved);
  if (reading) await dropJob(reading); // the raw reading and the unshared clip go now
  return reply({ worker, manager }, 201);
});
