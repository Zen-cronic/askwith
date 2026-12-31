import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SignSpeakError } from "./sign-speak.ts";
import { store, type Loaded, type StoredRequest } from "./store.ts";

export class Problem extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly more: object = {}) {
    super(message);
  }
}

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
export const reply = (body: object, status = 200) => Response.json(body, { status, headers });
export const file = (body: Buffer | string, type: string, name?: string) =>
  new Response(typeof body === "string" ? body : new Uint8Array(body), {
    headers: { ...headers, "Content-Type": type, ...(name && { "Content-Disposition": `attachment; filename="${name}"` }) },
  });

// Writes must come from our own pages.
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  try {
    if (origin && new URL(origin).host === request.headers.get("host")) return;
  } catch {
    // Not a web address. Refused below.
  }
  throw new Problem(403, "other_site", "This request did not come from Still Asking.");
}

// Wraps every route: checks the origin on writes and turns problems into plain messages. Logs never hold anyone's words.
export function route(run: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    try {
      if (request.method !== "GET") sameOrigin(request);
      return await run(request);
    } catch (error) {
      if (error instanceof Problem) return reply({ error: { code: error.code, message: error.message }, ...error.more }, error.status);
      if (error instanceof SignSpeakError) {
        console.error(error.message);
        return reply({ error: { code: "sign_speak", message: "Sign-Speak is not answering right now. You can type instead." } }, 502);
      }
      console.error("Unexpected error:", error instanceof Error ? error.name : "unknown");
      return reply({ error: { code: "unexpected", message: "Something went wrong. Please try again." } }, 500);
    }
  };
}

function sizeOf(request: Request, most: number, message: string) {
  const size = Number(request.headers.get("content-length"));
  if (!size) throw new Problem(411, "no_size", "The request has no size.");
  if (size > most) throw new Problem(413, "too_big", message);
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new Problem(415, "not_json", "Send JSON.");
  sizeOf(request, 64 * 1024, "That is too much text.");
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Problem(400, "not_json", "Send JSON.");
  return body as Record<string, unknown>;
}

export async function formBody(request: Request, most: number, message: string): Promise<FormData> {
  sizeOf(request, most + 100 * 1024, message); // a little room for the form around the file
  return request.formData().catch(() => { throw new Problem(400, "not_a_form", "Send the clip as a form."); });
}

export const newToken = () => randomBytes(32).toString("base64url");
export const hash = (token: string) => createHash("sha256").update(token).digest("hex");

// Tokens travel in the Authorization header, so they stay out of web addresses and server logs.
export function tokenHash(request: Request): string {
  const token = /^Bearer ([\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new Problem(404, "no_such_link", "This link doesn't work. It may have been deleted.");
  return hash(token);
}

type Role = "worker" | "manager";
export const gone = () => new Problem(404, "no_such_link", "This link doesn't work. It may have been deleted.");

function check(request: Request, role: Role, saved: StoredRequest | undefined | null): StoredRequest {
  const expected = role === "worker" ? saved?.id : saved?.managerHash;
  if (!saved || !expected || !timingSafeEqual(Buffer.from(tokenHash(request)), Buffer.from(expected))) throw gone();
  return saved;
}

async function requestId(request: Request, role: Role): Promise<string> {
  const id = role === "worker" ? tokenHash(request) : await store().requestIdFor(tokenHash(request));
  if (!id) throw gone();
  return id;
}

// The request and its whole record.
export async function open(request: Request, role: Role): Promise<Loaded> {
  const found = await store().load(await requestId(request, role));
  check(request, role, found?.saved);
  return found!;
}

// Only the request, for steps that don't need the record. Costs no listing.
export async function openRequest(request: Request, role: Role): Promise<StoredRequest> {
  return check(request, role, await store().getRequest(await requestId(request, role)));
}

// The last look before something private is given out, for steps that took a while.
export async function stillThere(id: string) {
  if (!(await store().getRequest(id))) throw gone();
}

// A page that already has a version asks "anything new?" and gets a tiny answer when there is not.
export async function unchanged(request: Request, role: Role): Promise<boolean> {
  const since = new URL(request.url).searchParams.get("since") ?? "";
  return /^\d{1,4}$/.test(since) && !(await store().hasNews(await requestId(request, role), Number(since)));
}

const processSalt = randomBytes(32).toString("hex");
const whole = (value: string | undefined, fallback: number) => (/^\d{1,6}$/.test(value ?? "") ? Number(value) : fallback);

// Counts one use for this visitor and for everyone. The address is hashed with a salt that changes each day, and never stored.
export async function countUse(request: Request, what: "reading" | "signed" | "request") {
  const day = new Date().toISOString().slice(0, 10);
  const address = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const visitor = createHmac("sha256", `${process.env.VISITOR_SALT || processSalt}:${day}`).update(address).digest("hex").slice(0, 32);
  const live = what !== "request";
  const limits = live
    ? { visitor: whole(process.env.SIGNSPEAK_VISITOR_DAILY, 3), everyone: whole(process.env.SIGNSPEAK_DAILY, 20) }
    : { visitor: 10, everyone: 100 };
  const thing = { reading: "live sign readings", signed: "signed replies", request: "new requests" }[what];
  const instead = { reading: "You can type instead, or use the sample.", signed: "The written reply is still here.", request: "Please come back tomorrow." }[what];
  const over = await store().countUse(what, visitor, limits);
  if (over === "visitor") throw new Problem(429, "your_limit", `You have used today's ${limits.visitor} ${thing}. ${instead}`);
  if (over === "everyone") throw new Problem(429, "daily_limit", `Today's ${thing} for all visitors are used up. ${instead}`);
}

// Each part of the Sign-Speak work is on unless its switch is set to 0.
const on = (name: string) => process.env[name] !== "0";
export const switches = () => ({
  reading: on("SIGNSPEAK_READING"),
  captions: on("SIGNSPEAK_CAPTIONS"),
  replyAvatar: on("SIGNSPEAK_REPLY_AVATAR"),
});
