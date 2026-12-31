// Local previews only. No uploads or calls to the signing service.
export function startCamera() {
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
}

// The sample link connects two tabs in this browser while the board is open.
// The channel name stays in the URL fragment. Only approved material crosses it.
import type { MeetingStatus, RecordEvent } from "@/lib/types";
import type { Entry } from "./series";

export type ManagerData = {
  text: string;
  video?: string | Blob;
  generated: boolean;
  states: Record<string, MeetingStatus>;
  events: RecordEvent[];
};
export type ManagerAction =
  | { type: "open" }
  | { type: "reply"; id: string; text: string }
  | { type: "post"; id: string; entry: Extract<Entry, { by: "manager" }> };

export function managerLink(key: string, id: string) {
  return location.origin + location.pathname + "#reply/" + key + "/" + id;
}

export function sharePreview(key: string, data: ManagerData, receive: (action: ManagerAction) => void) {
  const channel = new BroadcastChannel(key);
  channel.onmessage = ({ data: action }) => {
    if (action.type === "open") channel.postMessage(data);
    else if (action.type === "post" || action.type === "reply") receive(action);
  };
  channel.postMessage(data);
  return () => channel.close();
}

export function joinPreview(key: string, receive: (data: ManagerData) => void) {
  const channel = new BroadcastChannel(key);
  channel.onmessage = ({ data }) => {
    if (data.states) receive(data);
  };
  channel.postMessage({ type: "open" });
  return {
    post: (action: ManagerAction) => channel.postMessage(action),
    close: () => channel.close(),
  };
}
