"use client";

// The plan-limit message after a 402 from /api/start, with "Upgrade to Coach"
// (supabase.rpc('upgrade_to_coach'), test mode, no payment). Used on /new and
// /rounds/[id]. After a good upgrade it calls onUpgraded; the page then shows
// its own Start judging button for the round that is already saved.

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { limitMessage } from "@/lib/start";

// TODO: wording. Placeholders until WORDING.md.
const UPGRADE = "Upgrade to Coach";
const UPGRADING = "Upgrading…";
const TEST_MODE = "Test mode: no payment is taken.";
const UPGRADE_FAILED = "Couldn't upgrade. Nothing was charged. Try again.";
const UPGRADED = "You're on the Coach plan now. Press Start judging.";

export default function PlanLimitBox({
  used,
  limit,
  resetsOn,
  upgraded,
  onUpgraded,
}: {
  used: number | null;
  limit: number | null;
  resetsOn: string | null;
  upgraded: boolean;
  onUpgraded: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const busyRef = useRef(false);

  async function upgrade() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await supabase.rpc("upgrade_to_coach");
      if (error) {
        console.error("Upgrade failed:", error.message);
        setFailed(true);
      } else {
        onUpgraded();
      }
    } catch (err) {
      console.error("Upgrade failed:", err);
      setFailed(true);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded border-2 border-black p-3">
      <p>{limitMessage({ used, limit, resetsOn })}</p>
      {upgraded ? (
        <p className="font-semibold">{UPGRADED}</p>
      ) : (
        <>
          <button
            type="button"
            onClick={upgrade}
            disabled={busy}
            className="rounded bg-black px-4 py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? UPGRADING : UPGRADE}
          </button>
          <p className="text-sm text-gray-700">{TEST_MODE}</p>
          {failed && <p className="text-sm text-red-700">{UPGRADE_FAILED}</p>}
        </>
      )}
    </div>
  );
}
