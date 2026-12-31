import { advance, beginSigning, mostSigned, mostTries, newSigned, signedJob, signedView } from "../../../../server/clips.ts";
import { countUse, open, openRequest, Problem, reply, route, switches } from "../../../../server/http.ts";
import { signedFolder, store } from "../../../../server/store.ts";
import { gone } from "../../../../server/views.ts";

export const maxDuration = 50;

function asked(request: Request): string {
  if (!switches().replyAvatar) throw new Problem(403, "signed_off", "Signed replies are switched off. The written reply is still here.");
  const id = new URL(request.url).searchParams.get("reply") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Problem(404, "no_such_reply", "That reply is not in this request.");
  return id;
}

// Makes a signed version of the manager's exact words. Asking twice does not make it twice.
export const POST = route(async (request) => {
  const id = asked(request);
  const { saved, events, signed } = await open(request, "worker");
  const said = events.find((e) => e.id === id);
  if (said?.type !== "reply") throw new Problem(404, "no_such_reply", "That reply is not in this request.");
  const tries = signed.filter((job) => job.id.split("/").at(-2) === id);
  const last = tries.at(-1);
  if (last && last.state !== "failed") return reply(signedView(last));
  if (tries.length >= mostTries) return reply(signedView(last!));
  if ([...said.text].length > mostSigned) throw new Problem(422, "too_long", `Only replies up to ${mostSigned} characters are signed. The written reply is still here.`);

  const job = newSigned(signedFolder(saved.id, id, tries.length + 1), said.text);
  if (!(await store().createJob(job))) return reply({ state: "making" }, 202); // another tab was first
  try {
    await countUse(request, "signed");
  } catch (error) {
    await store().deleteJob(job.id);
    throw error;
  }
  const started = await beginSigning(job);
  if (started.state === "failed") throw gone(); // deleted while it was starting
  return reply(signedView(started), 202);
});

// Ask every few seconds while it runs: making, then checking, then ready or held back.
export const GET = route(async (request) => {
  const id = asked(request);
  const saved = await openRequest(request, "worker");
  const job = await signedJob(saved.id, id);
  if (!job) throw new Problem(404, "not_started", "There is no signed version yet.");
  return reply(signedView(await advance(job)));
});
