import { useEffect, useRef, useState } from "react";
import { lineAt } from "@/lib/captions";
import { startCamera, type Line } from "./api";

export const generatedLabel = "Computer-made signing. It may be wrong.";
export const maxBytes = 4 * 1024 * 1024;
export const tooLarge = "This clip is larger than 4 MB. Try a smaller video.";
export const tooLong = "This clip is longer than 60 seconds. Try a shorter video.";
export const unreadable = "We couldn’t read this clip. Try signing again or type instead.";

export function Player({
  source,
  generated,
  label,
  lines,
  onLine,
  part,
  autoPlay,
  fallback,
}: {
  source: Blob | string;
  generated?: boolean;
  label: string;
  lines?: Line[];
  onLine?: (index: number) => void;
  // Plays from start to end, then pauses. A new object plays it again.
  part?: { start: number; end: number };
  autoPlay?: boolean;
  fallback?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const stopAt = useRef<number>(undefined);
  const showCaptions = !!lines?.length && !onLine;
  useEffect(() => {
    const el = ref.current!;
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    setFailed(false);
    setStarted(false);
    setEnded(false);
    el.src = url;
    return () => {
      el.pause();
      if (source instanceof Blob) URL.revokeObjectURL(url);
    };
  }, [source]);

  useEffect(() => {
    if (!part) return;
    const el = ref.current!;
    stopAt.current = part.end;
    setStarted(true);
    setEnded(false);
    el.currentTime = part.start;
    void el.play().catch(() => {});
  }, [part]);

  useEffect(() => {
    const el = ref.current!;
    let frame = 0;
    function sync() {
      const time = el.currentTime;
      if (stopAt.current !== undefined && time >= stopAt.current && !el.seeking) {
        stopAt.current = undefined;
        el.pause();
      }
      setPosition(time);
      const active = lines ? lineAt(lines, time) : -1;
      setIndex(active);
      onLine?.(active);
    }
    function tick() {
      sync();
      if (!el.paused) frame = requestAnimationFrame(tick);
    }
    if (playing) tick();
    el.addEventListener("seeked", sync);
    el.addEventListener("timeupdate", sync);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("seeked", sync);
      el.removeEventListener("timeupdate", sync);
    };
  }, [playing, lines, onLine]);

  return (
    <div className="player" data-playing={playing}>
      <video
        ref={ref}
        muted
        playsInline
        preload="auto"
        aria-label={label}
        onPlay={() => {
          setPlaying(true);
          setStarted(true);
          setEnded(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          stopAt.current = undefined;
          setEnded(true);
        }}
        onError={() => setFailed(true)}
        onLoadedMetadata={(e) => {
          const video = e.currentTarget;
          setDuration(video.duration);
          if (autoPlay && !matchMedia("(prefers-reduced-motion: reduce)").matches)
            void video.play().catch(() => {});
          else if (generated && stopAt.current === undefined) video.currentTime = Math.min(1.5, video.duration / 2);
        }}
      />
      {showCaptions && (
        <p className="caption" aria-label="Approved English">
          {failed || ended ? fallback : !started ? lines[0].text : lines[index]?.text}
        </p>
      )}
      {failed ? (
        <p role="alert">Can’t play the video. Read the English instead.</p>
      ) : (
        <div className="controls">
          <button
            type="button"
            onClick={() => {
              const v = ref.current!;
              stopAt.current = undefined;
              if (playing) v.pause();
              else {
                if (!started || v.ended) v.currentTime = 0;
                void v.play().catch(() => setFailed(true));
              }
            }}
          >
            {playing ? "Pause" : ended ? "Replay" : "Play"} ASL
          </button>
          {lines && Number.isFinite(duration) && duration > 0 && (
            <input
              type="range"
              min={0}
              max={duration}
              step="0.01"
              aria-label="Video position"
              aria-valuetext={Math.round(position) + " seconds"}
              value={started ? position : 0}
              onChange={(e) => {
                stopAt.current = undefined;
                setStarted(true);
                setEnded(false);
                ref.current!.currentTime = Number(e.target.value);
              }}
            />
          )}
        </div>
      )}
      {generated && <small>{generatedLabel}</small>}
    </div>
  );
}

export function Camera({
  onDone,
  onError,
  type,
}: {
  onDone: (file: Blob) => void;
  onError: (error: string) => void;
  type: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [phase, setPhase] = useState<"waiting" | "ready" | "recording" | "stopping">("waiting");
  const [seconds, setSeconds] = useState(60);
  const callbacks = useRef({ onDone, onError });
  callbacks.current = { onDone, onError };
  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let timeout: number, counter: number;
    const chunks: Blob[] = [];
    let size = 0;
    const fail = () => {
      if (active) callbacks.current.onError("Camera unavailable. Check access or upload a video.");
    };
    async function open() {
      try {
        stream = await startCamera();
        if (!active) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        const rec = new MediaRecorder(stream, {
          mimeType: ["video/mp4;codecs=avc1.42E01E", "video/mp4"].find((type) => MediaRecorder.isTypeSupported(type)), // plays on more phones
          videoBitsPerSecond: 500000,
        });
        recorder.current = rec;
        rec.onstart = () => {
          const start = performance.now();
          counter = window.setInterval(
            () => setSeconds(Math.max(0, 60 - Math.floor((performance.now() - start) / 1000))),
            250,
          );
          timeout = window.setTimeout(() => {
            if (rec.state === "recording") rec.stop();
          }, 59900);
        };
        rec.ondataavailable = (e) => {
          if (!active || !e.data.size) return;
          size += e.data.size;
          if (size <= maxBytes) chunks.push(e.data);
          else if (rec.state === "recording") rec.stop();
        };
        rec.onerror = fail;
        rec.onstop = () => {
          if (!active) return;
          if (size > maxBytes || !size) callbacks.current.onError(size ? tooLarge : unreadable);
          else callbacks.current.onDone(new Blob(chunks, { type: chunks[0].type || rec.mimeType }));
        };
        setPhase("ready");
      } catch {
        fail();
      }
    }
    void open();
    return () => {
      active = false;
      clearTimeout(timeout);
      clearInterval(counter);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <div className="stack">
      <video ref={video} muted autoPlay playsInline aria-label="Camera preview" />
      <p>
        {phase === "recording"
          ? seconds + " seconds left"
          : "Keep your hands and face in view. Up to 60 seconds, without sound."}
      </p>
      <div className="actions">
        {phase === "ready" && (
          <button
            className="primary"
            onClick={() => {
              try {
                recorder.current!.start(500);
                setPhase("recording");
              } catch {
                onError(unreadable);
              }
            }}
          >
            Record
          </button>
        )}
        {phase === "recording" && (
          <button
            className="primary"
            onClick={() => {
              setPhase("stopping");
              if (recorder.current?.state === "recording") recorder.current.stop();
            }}
          >
            Stop recording
          </button>
        )}
        <button onClick={type}>Type instead</button>
      </div>
    </div>
  );
}

// Some browser-made WebM files have no duration header. Seeking to the end
// asks the decoder for the last timestamp before any upload is allowed.
export function durationOf(clip: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(clip);
    const timer = setTimeout(() => finish(NaN), 10000);
    function finish(seconds: number) {
      clearTimeout(timer);
      v.onloadedmetadata = v.onseeked = v.onerror = null;
      URL.revokeObjectURL(url);
      if (Number.isFinite(seconds) && seconds > 0) resolve(seconds);
      else reject(new Error(unreadable));
    }
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration)) return finish(v.duration);
      v.onseeked = () => finish(Number.isFinite(v.duration) ? v.duration : v.currentTime);
      v.currentTime = 1e6;
    };
    v.onerror = () => finish(NaN);
    v.src = url;
  });
}
