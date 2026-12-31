import type { Counts, Meeting, MeetingStatus, RecordEvent, ReplyReading, Series, Setting } from "@/lib/types";

export type Line = { start: number; end: number; text: string };
export type Config = {
  reading: boolean;
  captions: boolean;
  replyAvatar: boolean;
  limits: { seconds: number; bytes: number; signedCharacters: number; meetings: number };
};
export type Consent = { adult: true; agree: true };
export type ReadingInput = Consent & { clip: Blob };
export type ReadingStarted = { reading: string; state: "working" };
export type Reading = {
  state: "working" | "done" | "failed";
  lines: Line[];
  message?: string;
  blocked?: boolean;
};
export type DeleteResult = { deleted: true; deletedAtSignSpeak: boolean };
export type CreateInput = Consent & {
  approved: true;
  series: Series;
  setting: Setting;
  timeZone: string;
  lines: Line[];
  shareVideo: boolean;
  sample: boolean;
  datesChecked: boolean;
};
export type Links = { worker: string; manager: string };
export type SignedReply =
  | { state: "making" | "checking" }
  | { state: "ready"; label: string }
  | { state: "held"; message: string; missing?: string[]; added?: string[] }
  | { state: "failed"; message?: string };
export type Slot = Meeting & { status: MeetingStatus; wentAheadWithout: boolean };
type View = {
  version: number;
  setting: Setting;
  series: Series;
  timeZone: string;
  today: string;
  meetings: Slot[];
  counts: Pick<Counts, "booked" | "without">;
};
export type ManagerEvent = Pick<RecordEvent, "id" | "at" | "type" | "by" | "meetingIds"> & {
  text?: string;
  provider?: string;
  answerBy?: string;
  accept?: boolean;
};
export type ManagerView = View & {
  request: { text: string; video: string | null; captions: Line[] };
  events: ManagerEvent[];
};
export type Plan = { afterWeekdays: number; words: string };
export type FollowUp = { due: string; ready: boolean; meetingIds: string[]; text: string };
export type WorkerView = View & {
  counts: Counts;
  request: { lines: Line[]; video: string | null; videoShared: boolean };
  plan: Partial<Plan> | null;
  followUps: FollowUp[];
  signedReplies: Record<string, SignedReply>;
  events: RecordEvent[];
};
type Unchanged = { unchanged: true };
type Dates = { meetingIds: string[] };
export type BookingInput = Dates & { humanInterpreter: true; provider: string };
export type CancellationInput = Dates & { text: string };
export type PromiseInput = Dates & { answerBy: string };
export type ReplyInput = Dates & { text: string };
export type ReplyResult = Pick<ReplyReading, "kind" | "missing"> & {
  question: string | null;
  meetingId: string | null;
  suggestedDate: string | null;
  view: ManagerView;
};
export type DecisionInput = Dates & { reply: string; accept: boolean; text: string; reading?: string };
// One submission id per message, so sending the same one again records it once.
export type FollowUpInput = Dates & { submission: string; planned: true; text: string };
export type Problem = { error: { code: string; message: string }; questions?: string[]; view?: WorkerView | ManagerView };

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public questions?: string[],
    public view?: WorkerView | ManagerView,
  ) {
    super(message);
  }
}

export function messageOf(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Couldn’t reach Still Asking. Check your connection and try again.";
}

async function call<T>(
  path: string,
  token?: string,
  method = "GET",
  body?: object,
  binary = false,
): Promise<T> {
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/" + path, {
    method,
    headers,
    cache: "no-store",
    referrerPolicy: "no-referrer",
    body: body instanceof FormData ? body : JSON.stringify(body),
    keepalive: method === "DELETE",
  });
  if (!response.ok) {
    const problem: Problem | null = await response.json().catch(() => null);
    if (problem?.error?.message)
      throw new ApiError(problem.error.code, problem.error.message, problem.questions, problem.view);
    if (response.status === 413 && path === "readings")
      throw new ApiError("too_big", "This clip is larger than 4 MB.");
    throw new ApiError("unexpected", "Something went wrong. Please try again.");
  }
  return binary ? ((await response.blob()) as T) : await response.json();
}

export const getConfig = () => call<Config>("config");
export function startReading(input: ReadingInput) {
  const form = new FormData();
  form.append("adult", String(input.adult));
  form.append("agree", String(input.agree));
  form.append("clip", input.clip, input.clip.type.includes("mp4") ? "clip.mp4" : "clip.webm");
  return call<ReadingStarted>("readings", undefined, "POST", form);
}
export const getReading = (token: string) => call<Reading>("readings", token);
export const dropReading = (token: string) => call<DeleteResult>("readings", token, "DELETE");
export const createRequest = (body: CreateInput, reading?: string) =>
  call<Links>("requests", reading, "POST", body);
const since = (version?: number) => (version === undefined ? "" : "?since=" + version);
export const getManager = (token: string, version?: number) =>
  call<ManagerView | Unchanged>("manager" + since(version), token);
export const getWorker = (token: string, version?: number) =>
  call<WorkerView | Unchanged>("worker" + since(version), token);
export const getVideo = (role: "worker" | "manager", token: string) =>
  call<Blob>(role + "/video", token, "GET", undefined, true);
export const sendReply = (token: string, body: ReplyInput) =>
  call<ReplyResult>("manager/reply", token, "POST", body);
export const book = (token: string, body: BookingInput) =>
  call<ManagerView>("manager/booking", token, "POST", body);
export const cancelBooking = (token: string, body: CancellationInput) =>
  call<ManagerView>("manager/cancel", token, "POST", body);
export const promiseDate = (token: string, body: PromiseInput) =>
  call<ManagerView>("manager/promise", token, "POST", body);
export const decide = (token: string, body: DecisionInput) =>
  call<WorkerView>("worker/decision", token, "POST", body);
export const savePlan = (token: string, body: Plan) => call<WorkerView>("worker/plan", token, "POST", body);
export const followUp = (token: string, body: FollowUpInput) =>
  call<WorkerView>("worker/follow-up", token, "POST", body);
export const stop = (token: string, body: Partial<Dates>) =>
  call<WorkerView>("worker/stop", token, "POST", body);
export const downloadRecord = (token: string) => call<Blob>("worker/record", token, "GET", undefined, true);
export const deleteEverything = (token: string) => call<DeleteResult>("worker", token, "DELETE");
const signed = (reply: string, video = false) =>
  "worker/signed-reply" + (video ? "/video" : "") + "?reply=" + encodeURIComponent(reply);
export const makeSigned = (token: string, reply: string) => call<SignedReply>(signed(reply), token, "POST");
export const getSigned = (token: string, reply: string) => call<SignedReply>(signed(reply), token);
export const signedVideo = (token: string, reply: string) =>
  call<Blob>(signed(reply, true), token, "GET", undefined, true);

export function startCamera() {
  return navigator.mediaDevices.getUserMedia({
    video: { width: { exact: 640 }, height: { exact: 480 }, facingMode: "user" },
    audio: false,
  });
}

// The sample link stays in this browser. A closed or deleted board ends the preview.
export type ManagerAction =
  | { type: "booking"; provider: string; meetingIds: string[] }
  | { type: "booking_cancelled"; text: string }
  | { type: "promise"; answerBy: string }
  | { type: "reply"; text: string };
export function managerLink(key: string, id: string) {
  if (typeof location === "undefined") return "";
  return location.origin + "/demo#reply/" + key + "/" + id;
}
export function sharePreview(
  key: string,
  data: ManagerView,
  receive: (id: string, action: ManagerAction) => void,
) {
  const channel = new BroadcastChannel(key);
  channel.onmessage = ({ data: message }) => {
    if (message.open) channel.postMessage({ view: data });
    else if (message.action) {
      try {
        receive(message.id, message.action);
        channel.postMessage({ sent: message.sent });
      } catch (error) {
        channel.postMessage({ sent: message.sent, problem: messageOf(error), view: data });
      }
    }
  };
  channel.postMessage({ view: data });
  return () => channel.close();
}
export function endPreview(key: string) {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(key);
  channel.postMessage({ closed: true });
  channel.close();
}
export function joinPreview(key: string, receive: (data?: ManagerView) => void) {
  const channel = new BroadcastChannel(key);
  const waiting = new Map<string, (problem?: string) => void>();
  channel.onmessage = ({ data }) => {
    if (data.view || data.closed) receive(data.view);
    waiting.get(data.sent)?.(data.problem);
  };
  channel.postMessage({ open: true });
  return {
    // Waits for the board's answer, because the meeting may have changed there. A closed board never answers,
    // so nothing was recorded.
    post: (id: string, action: ManagerAction) =>
      new Promise<void>((resolve, reject) => {
        const sent = crypto.randomUUID();
        const timer = setTimeout(
          () => waiting.get(sent)?.("The board didn't answer. Keep it open in its tab, then try again."),
          2500,
        );
        waiting.set(sent, (problem) => {
          clearTimeout(timer);
          waiting.delete(sent);
          if (problem) reject(new ApiError("refused", problem));
          else resolve();
        });
        channel.postMessage({ id, action, sent });
      }),
    close: () => channel.close(),
  };
}
