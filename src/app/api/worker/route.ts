import { forgetUpload } from "@/server/clips";
import { open, reply, route, unchanged } from "@/server/http";
import { store } from "@/server/store";
import { workerView } from "@/server/views";

export const maxDuration = 50;

export const GET = route(async (request) => {
  if (await unchanged(request, "worker")) return reply({ unchanged: true });
  return reply(workerView(await open(request, "worker")));
});

// Deletes the request, the video, the record and both links, and any upload still at Sign-Speak.
export const DELETE = route(async (request) => {
  const { saved, signed } = await open(request, "worker");
  await store().deleteAll(saved.id);
  const gone = await Promise.all(signed.map((job) => forgetUpload(job.fileId)));
  return reply({ deleted: true, deletedAtSignSpeak: gone.every(Boolean) });
});
