"use client";

// The plan-limit message after a 402 from /api/start, with "Upgrade to Coach"
// (supabase.rpc('upgrade_to_coach'), test mode, no payment). Used on /new and
// /rounds/[id]. After a good upgrade it calls onUpgraded; the page then shows
// its own Start judging button for the round that is already saved.

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { limitMessage } from "@/lib/start";
import Warning from "@/components/ui/Warning";

// Umair's wording (WORDING.md, "Over the plan limit" and "Your rounds").
const UPGRADE = "Upgrade to Coach";
// The browser's own confirm box shows its own OK and Cancel buttons.
const UPGRADE_CONFIRM =
  "Move to the Coach plan: 12 rounds a month. This is test mode, so no payment is taken.";
const UPGRADED = "You're on the Coach plan.";
// TODO: wording. Not in WORDING.md.
const UPGRADING = "Upgrading…";
const UPGRADE_FAILED = "Couldn't upgrade. Nothing was charged. Try again.";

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
    <Warning role="alert">
      <div className="flex flex-col items-start gap-3">
        <p>{limitMessage({ used, limit, resetsOn })}</p>
        {upgraded ? (
          <p className="font-bold text-fg">{UPGRADED}</p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(UPGRADE_CONFIRM)) upgrade();
              }}
              disabled={busy}
              className="btn btn-primary"
            >
              {busy ? UPGRADING : UPGRADE}
            </button>
            {failed && <p className="text-fg">{UPGRADE_FAILED}</p>}
          </>
        )}
      </div>
    </Warning>
  );
}
