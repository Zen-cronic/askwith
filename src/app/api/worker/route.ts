import { forgetUpload } from "../../../server/clips.ts";
import { gone, open, reply, route, tokenHash, unchanged } from "../../../server/http.ts";
import { store } from "../../../server/store.ts";
import { workerView } from "../../../server/views.ts";

export const maxDuration = 50;

export const GET = route(async (request) => {
  if (await unchanged(request, "worker")) return reply({ unchanged: true });
  return reply(workerView(await open(request, "worker")));
});

// Deletes the request, the video, the record and both links, and any upload still at Sign-Speak. Ask again if it was interrupted.
export const DELETE = route(async (request) => {
  const done = await store().deleteAll(tokenHash(request), async (jobs) =>
    (await Promise.all(jobs.map(async (job) => (await forgetUpload(job.fileId)) && !job.maybeLeft))).every(Boolean));
  if (!done) throw gone();
  return reply({ deleted: true, deletedAtSignSpeak: done.allGone });
});
