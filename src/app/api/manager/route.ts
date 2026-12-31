import { open, reply, route, unchanged } from "@/server/http";
import { managerView } from "@/server/views";

export const GET = route(async (request) => {
  if (await unchanged(request, "manager")) return reply({ unchanged: true });
  return reply(managerView(await open(request, "manager")));
});
