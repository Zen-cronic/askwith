import { signedJob } from "../../../../../server/clips.ts";
import { file, openRequest, Problem, route, stillThere, switches } from "../../../../../server/http.ts";
import { store } from "../../../../../server/store.ts";

// Only a clip whose read-back matched.
export const GET = route(async (request) => {
  const saved = await openRequest(request, "worker");
  const id = new URL(request.url).searchParams.get("reply") ?? "";
  const job = switches().replyAvatar && /^[0-9a-f-]{36}$/.test(id) ? await signedJob(saved.id, id) : null;
  const video = job?.state === "done" ? await store().getVideo(job.id) : null;
  if (!video) throw new Problem(404, "no_video", "There is no signed version to show.");
  await stillThere(saved.id);
  return file(video, "video/mp4");
});
