import { file, openRequest, Problem, route, stillThere } from "../../../../server/http.ts";
import { requestFolder, store } from "../../../../server/store.ts";

// Only a clip the worker chose to share.
export const GET = route(async (request) => {
  const { id, video: type } = await openRequest(request, "manager");
  const video = type.startsWith("video/") ? await store().getVideo(requestFolder(id)) : null;
  if (!video) throw new Problem(404, "no_video", "The worker did not share a video.");
  await stillThere(id);
  return file(video, type);
});
