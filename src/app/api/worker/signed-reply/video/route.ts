import { file, openRequest, Problem, route, switches } from "@/server/http";
import { signedFolder, store } from "@/server/store";

// Only a clip whose read-back matched.
export const GET = route(async (request) => {
  const saved = await openRequest(request, "worker");
  const id = new URL(request.url).searchParams.get("reply") ?? "";
  const folder = signedFolder(saved.id, id);
  const job = switches().replyAvatar && /^[0-9a-f-]{36}$/.test(id) ? await store().getJob(folder) : null;
  const video = job?.state === "done" ? await store().getVideo(folder) : null;
  if (!video) throw new Problem(404, "no_video", "There is no signed version to show.");
  return file(video, "video/mp4");
});
