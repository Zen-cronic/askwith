"use client";

import { useEffect, useState } from "react";
import { ReplyPreview } from "@/components/manager";
import { Board } from "@/components/board";

// /demo shows one step at a time. /demo#board is the full board, with whatever was done in the steps.
export default function Demo() {
  const [hash, setHash] = useState<string>();
  useEffect(() => {
    const sync = () => setHash(location.hash);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  if (hash === undefined) return null;
  const [kind, key, meeting] = hash.split("/");
  if (kind === "#reply") return <ReplyPreview key={key} linkKey={key} initial={meeting} />;
  return <Board guided={hash !== "#board"} />;
}
