"use client";

import { Mark } from "./look-art";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, messageOf, getVideo } from "./api";

// A write can finish while a refresh is in flight. Never roll back a newer record.
export function usePrivateView<T extends { version: number; today: string }>(
  token: string,
  load: (token: string, version?: number) => Promise<T | { unchanged: true }>,
) {
  const [view, set] = useState<T>();
  const [error, setError] = useState("");
  const version = useRef<number>(undefined);
  function update(next: T) {
    if (next.version < (version.current ?? 0)) return;
    version.current = next.version;
    set(next);
    setError("");
  }
  useEffect(() => {
    let active = true;
    let timer: number;
    async function refresh() {
      try {
        const data = await load(token, version.current);
        if (!active) return;
        if ("unchanged" in data) setError("");
        else update(data);
      } catch (err) {
        if (!active) return;
        setError(messageOf(err));
        if (err instanceof ApiError && err.code === "no_such_link") {
          set(undefined);
          return;
        }
      }
      timer = window.setTimeout(refresh, 5000);
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [load, token]);
  return { view, update, error };
}

// The secret comes after # in the link, so it is never sent to a server. It stays in the address bar, so a reload works.
export function PrivateLink({ children }: { children: (token: string) => ReactNode }) {
  const [token, setToken] = useState<string>();
  useEffect(() => {
    const read = () => setToken(location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (token === undefined) return <Opening error="" />;
  if (!token) return <Opening error="Part of this link is missing. Copy the whole link and open it again." />;
  return children(token);
}

export function useSharedVideo(
  role: "manager" | "worker",
  token: string | undefined,
  shared: boolean,
  sampleUrl?: string | null,
) {
  const [clip, setClip] = useState<Blob>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!token || !shared || sampleUrl) return;
    let active = true;
    getVideo(role, token).then(
      (blob) => {
        if (active) setClip(blob);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [role, token, shared, sampleUrl]);
  return { source: shared ? sampleUrl || clip : undefined, failed };
}

export function Opening({ error }: { error: string }) {
  return (
    <main className="preview opening">
      <h1 className="brand"><Mark/>Still Asking</h1>
      <p role="status">{error || "Opening the request…"}</p>
    </main>
  );
}
