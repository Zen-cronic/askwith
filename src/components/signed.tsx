import { useEffect, useState } from "react";
import * as api from "./api";
import { Player } from "./media";
import { factsIn } from "@/lib/facts";
import { heldBooking, replyClip } from "./series";

export function Held({ asked, back }: { asked: string; back: string }) {
  return (
    <section className="held">
      <strong>The read-back didn't match, so we're showing the text only.</strong>
      <dl>
        <dt>The reply</dt>
        <dd>{asked}</dd>
        <dt>What came back</dt>
        <dd className="rejected">{back}</dd>
      </dl>
    </section>
  );
}

export function BookingCheck() {
  return <Held asked={heldBooking.text} back={heldBooking.readBack} />;
}

export function Signed({
  token,
  id,
  text,
  initial,
  remember,
  watch = "Watch reply in ASL",
}: {
  token?: string;
  id: string;
  text: string;
  initial?: api.SignedReply;
  remember: (job: api.SignedReply) => void;
  watch?: string;
}) {
  const clip = token ? undefined : replyClip(text);
  const [job, update] = useState(initial);
  function setJob(next: api.SignedReply) {
    remember(next);
    update(next);
  }
  const [video, setVideo] = useState<Blob>();
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState(false);
  const [enabled, setEnabled] = useState<boolean>();
  useEffect(() => {
    if (!token) return;
    let active = true;
    api.getConfig().then(
      (config) => {
        if (active) setEnabled(config.replyAvatar);
      },
      () => {
        if (active) setError("Couldn’t check if signing is available.");
      },
    );
    return () => {
      active = false;
    };
  }, [token]);
  useEffect(() => {
    if (!token || !enabled || !job || !["making", "checking"].includes(job.state)) return;
    let active = true;
    const timer = setTimeout(() => {
      api.getSigned(token, id).then(
        (result) => {
          if (active) setJob(result);
        },
        (err) => {
          if (active) setError(api.messageOf(err));
        },
      );
    }, 3000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [job, token, id, enabled]);

  async function request() {
    setPending(true);
    setError("");
    try {
      if (token) {
        if (job?.state === "ready") setVideo(await api.signedVideo(token, id));
        else {
          setJob(await api.makeSigned(token, id));
          return;
        }
      }
      setShow(true);
    } catch (err) {
      setError(api.messageOf(err));
    } finally {
      setPending(false);
    }
  }

  if (clip && !clip.shown) return <Held asked={clip.text} back={clip.readBack} />;
  if (job?.state === "held")
    return (
      <Held
        asked={job.missing?.join(", ") || text}
        back={job.added?.join(", ") || "The requested details were missing."}
      />
    );
  if (token && enabled === false) return null;
  if (!token && !clip?.video) return <small>No checked signing is available for these words.</small>;
  if ([...text].length > 240) return <small>Only replies up to 240 characters can be signed.</small>;
  const ready = job?.state === "ready" || !!clip?.video;
  const source = clip?.video || video;
  return (
    <div className="sign-action" role="status">
      {error && <p role="alert">{error}</p>}
      {job?.state === "failed" && <p>{job.message}</p>}
      {job?.state === "making" || job?.state === "checking" ? (
        error ? (
          <button
            onClick={() => {
              setError("");
              setJob({ ...job });
            }}
          >
            Check again
          </button>
        ) : (
          <strong>
            {job.state === "making" ? "Making the signed reply…" : "Checking the signed reply…"}
          </strong>
        )
      ) : show && source ? (
        <Player source={source} generated autoPlay label="Signed reply" />
      ) : (
        (ready || enabled) && (
          <>
            <button onClick={request} disabled={pending}>
              {pending ? "Please wait…" : ready ? watch : "Ask for a signed reply"}
            </button>
            {token && ready && <small>Computer-made signing. It may be wrong.</small>}
            {token && !ready && <small>This sends the reply to Sign-Speak.</small>}
          </>
        )
      )}
      {ready && !factsIn(text).length && <small>No dates or numbers to check in these words.</small>}
    </div>
  );
}
