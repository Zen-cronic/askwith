import { advance, dropJob, mostBytes, mostSeconds, readingView, startReading, tidy, tooBig, tooLong, videoType } from "../../../server/clips.ts";
import { countUse, formBody, hash, newToken, Problem, reply, route, switches, tokenHash } from "../../../server/http.ts";
import { mustBeTrue } from "../../../server/input.ts";
import { readingFolder, store } from "../../../server/store.ts";
import { withLength } from "../../../server/webm.ts";

export const maxDuration = 50;

async function mine(request: Request) {
  const job = await store().getJob(readingFolder(tokenHash(request)));
  if (job?.kind !== "reading") throw new Problem(404, "no_such_reading", "This reading is gone. Record again, or type instead.");
  return job;
}

// Send a clip. Gives back a token to ask how the reading is going.
export const POST = route(async (request) => {
  if (!switches().reading) throw new Problem(403, "reading_off", "Reading signing is switched off. Please type instead.");
  const form = await formBody(request, mostBytes, tooBig);
  mustBeTrue(form.get("adult"), "Please confirm that you are 18 or older.");
  mustBeTrue(form.get("agree"), "Please agree before sending a video.");
  const clip = form.get("clip");
  if (!(clip instanceof File) || !clip.size) throw new Problem(400, "no_clip", "The clip is missing.");
  if (clip.size > mostBytes) throw new Problem(413, "too_big", tooBig);
  let bytes = Buffer.from(await clip.arrayBuffer());
  const type = videoType(bytes);
  if (!type) throw new Problem(415, "wrong_type", "Use an MP4 or WebM video.");
  if (type === "video/webm") {
    const measured = withLength(bytes);
    if (measured.seconds === null) throw new Problem(415, "wrong_type", "This recording could not be opened. Try again, or type instead.");
    if (measured.seconds > mostSeconds + 1) throw new Problem(413, "too_long", tooLong);
    bytes = Buffer.from(measured.bytes);
  }
  await countUse(request, "reading");
  await tidy();
  const reading = newToken();
  await startReading(readingFolder(hash(reading)), { bytes, type });
  return reply({ reading, state: "working" }, 202);
});

export const GET = route(async (request) => reply(readingView(await advance(await mine(request)))));

// Redo or type instead: drop the clip, the reading and the upload.
export const DELETE = route(async (request) => reply({ deleted: true, deletedAtSignSpeak: await dropJob(await mine(request)) }));
