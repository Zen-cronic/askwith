import { useEffect, useRef, useState } from "react";
import { sample, type Request } from "./series";
import { isBlockedSetting } from "./demo-engine";
import { startCamera } from "./api";

export function Player({
  source,
  generated = false,
  label,
}: {
  source: Blob | string;
  generated?: boolean;
  label: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    setFailed(false);
    el.src = url;
    return () => {
      el.pause();
      if (source instanceof Blob) URL.revokeObjectURL(url);
    };
  }, [source]);
  return (
    <div className="player" data-playing={playing}>
      <video
        ref={ref}
        muted
        playsInline
        preload="auto"
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
        onLoadedMetadata={(e) => {
          if (generated && !playing)
            e.currentTarget.currentTime = Math.min(1.5, e.currentTarget.duration / 2);
        }}
      />
      {failed ? (
        <p role="alert">Can’t play the video. Read the English instead.</p>
      ) : (
        <button
          onClick={() => {
            const v = ref.current!;
            if (playing) v.pause();
            else {
              if (v.dataset.started !== "yes" || v.ended) v.currentTime = 0;
              v.dataset.started = "yes";
              void v.play().catch(() => setFailed(true));
            }
          }}
        >
          {playing ? "Pause" : "Play"} ASL
        </button>
      )}
      {generated && <small>Computer-made signing. It may be wrong.</small>}
    </div>
  );
}

function Camera({ onDone, type }: { onDone: (file: Blob) => void; type: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [phase, setPhase] = useState<"waiting" | "ready" | "recording" | "error">("waiting");
  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    async function open() {
      try {
        stream = await startCamera();
        if (!active) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        const rec = new MediaRecorder(stream);
        recorder.current = rec;
        rec.ondataavailable = (e) => {
          if (active && e.data.size) onDone(e.data);
          else if (active) setPhase("error");
        };
        rec.onerror = () => setPhase("error");
        setPhase("ready");
      } catch {
        if (active) setPhase("error");
      }
    }
    void open();
    return () => {
      active = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onDone]);
  return (
    <>
      {phase === "error" ? (
        <p role="alert">Camera unavailable. Check camera access or type your message.</p>
      ) : (
        <video ref={video} muted autoPlay playsInline aria-label="Camera preview" />
      )}
      <div className="actions">
        {phase === "ready" && (
          <button
            className="primary"
            onClick={() => {
              recorder.current!.start();
              setPhase("recording");
            }}
          >
            Record
          </button>
        )}
        {phase === "recording" && (
          <button className="primary" onClick={() => recorder.current!.stop()}>
            Stop recording
          </button>
        )}
        <button onClick={type}>Type instead</button>
      </div>
    </>
  );
}

export function Composer({ approve, decision }: { approve: (request: Request) => void; decision?: boolean }) {
  const [step, setStep] = useState<"consent" | "camera" | "review">("consent");
  const [clip, setClip] = useState<Blob | "sample" | undefined>();
  const [text, setText] = useState("");
  const [share, setShare] = useState(false);
  const [adult, setAdult] = useState(false);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  function review(file?: Blob | "sample") {
    setClip(file);
    setShare(false);
    setText(file === "sample" ? sample.text : "");
    setStep("review");
  }
  const fileInput = useRef<HTMLInputElement>(null);
  if (step === "camera") return <Camera onDone={review} type={() => review()} />;
  if (step === "consent")
    return (
      <div className="stack">
        <h3>Record in this browser</h3>
        <p>Your video stays in this browser. Live translation is off.</p>
        <label className="check">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          I’m 18 or older.
        </label>
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I agree to use
          my video in this browser.
        </label>
        <small>
          <strong>If you use live translation</strong>
          <br />
          Sign-Speak may keep your video and train on it with no end date.
        </small>
        <div className="actions methods">
          <button className="primary" disabled={!adult || !agree} onClick={() => setStep("camera")}>
            Open camera
          </button>
          <button onClick={() => review()}>Type instead</button>
        </div>
        <div className="actions">
          <button disabled={!adult || !agree} onClick={() => fileInput.current?.click()}>
            Upload video
          </button>
          <input
            type="file"
            hidden
            accept="video/*"
            ref={fileInput}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file?.type.startsWith("video/")) review(file);
              else setError("Choose a video file.");
            }}
          />
          {!decision && <button onClick={() => review("sample")}>Use sample</button>}
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    );
  const source = clip === "sample" ? sample.shown && sample.video : clip;
  return (
    <div className="stack">
      {source && <Player source={source} generated={clip === "sample"} label="Review signing" />}
      {clip instanceof Blob && <p>Live translation is off. Type the English for this video.</p>}
      <label>
        {clip ? "Review the English" : decision ? "Your answer" : "Your request"}
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {!decision && isBlockedSetting(text) && (
        <p role="alert">
          This tool is for everyday meetings. Ask a person to arrange a qualified interpreter for this
          setting.
        </p>
      )}
      {!decision && (
        <p>This replaces the current board and record for all eight January team meetings in this tab.</p>
      )}
      {clip && !decision && (
        <label className="check">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          Share this video with the manager
        </label>
      )}
      <div className="actions">
        <button
          className="primary"
          disabled={!text.trim() || (!decision && isBlockedSetting(text))}
          onClick={() =>
            approve({
              text,
              signed: !!clip,
              video: clip instanceof Blob ? clip : undefined,
              sample: clip === "sample",
              share,
            })
          }
        >
          {decision ? "Approve answer" : "Approve request"}
        </button>
        <button onClick={() => setStep("consent")}>{clip ? "Redo" : "Sign instead"}</button>
        {clip && <button onClick={() => review()}>Type instead</button>}
      </div>
    </div>
  );
}
