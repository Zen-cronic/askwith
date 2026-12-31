"use client";

import { useEffect, useState } from "react";
import { ReplyPreview } from "@/components/manager";
import { Board } from "@/components/board";

export default function Home() {
  const [link, setLink] = useState<string[] | null>();
  useEffect(() => {
    function syncLink() {
      setLink(location.hash.startsWith("#reply/") ? location.hash.split("/") : null);
    }
    syncLink();
    window.addEventListener("hashchange", syncLink);
    return () => window.removeEventListener("hashchange", syncLink);
  }, []);
  if (link === undefined) return <main className="wrap" aria-busy="true" />;
  return link ? <ReplyPreview key={link[1]} linkKey={link[1]} initial={link[2]} /> : <Board />;
}
