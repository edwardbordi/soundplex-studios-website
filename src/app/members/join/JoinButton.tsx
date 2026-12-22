"use client";

import { useState } from "react";
import { claimInvite } from "../../../lib/members/join-actions";

export default function JoinButton({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    const res = await claimInvite(token);
    if (res.ok) {
      window.location.assign(res.url);
      return;
    }
    setBusy(false);
    setError(
      res.error === "expired"
        ? "This invitation link has expired. Ask George or the SoundPlex team for a new one."
        : "We couldn’t set up your account just now. Try again in a minute, or let the SoundPlex team know.",
    );
  };
  return (
    <div className="mt-8">
      <button type="button" onClick={() => void go()} disabled={busy} className="evp__btn group inline-flex disabled:opacity-60">
        {busy ? "Setting up…" : "Set up my account"}
      </button>
      {error && (
        <p role="alert" className="mt-4 text-[15px] text-white/70">
          {error}
        </p>
      )}
    </div>
  );
}
