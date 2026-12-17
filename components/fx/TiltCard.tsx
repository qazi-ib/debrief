"use client";

// Tilt card, from 21st.dev (be-ui-tilt-card), rewritten for Debrief. Kept from
// the original: the card leans towards the pointer, with a soft follow, only
// on screens with a real pointer and only when the reader allows motion.
// Changed: gsap instead of motion, no clsx or tailwind-merge, at most 6 degrees
// (not 12), no glare, square paper corners (our .home-plan card, not rounded
// 2xl), and no tilt at all on phones: there the card just lies on the desk.

import { useEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";

const CAN_TILT = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (min-width: 48rem)";

export default function TiltCard({
  children,
  max = 6,
  className = "",
}: {
  children: ReactNode;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mq = window.matchMedia(CAN_TILT);
    let off: (() => void) | null = null;

    const on = () => {
      off?.();
      off = null;
      if (!mq.matches) {
        gsap.set(el, { clearProps: "transform" });
        return;
      }
      const limit = Math.min(max, 6);
      gsap.set(el, { transformPerspective: 900 });
      const rx = gsap.quickTo(el, "rotationX", { duration: 0.5, ease: "power3.out" });
      const ry = gsap.quickTo(el, "rotationY", { duration: 0.5, ease: "power3.out" });
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        ry((px - 0.5) * limit);
        rx((0.5 - py) * limit);
      };
      const leave = () => {
        rx(0);
        ry(0);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      off = () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", leave);
        gsap.killTweensOf(el);
        gsap.set(el, { clearProps: "transform" });
      };
    };

    on();
    mq.addEventListener("change", on);
    return () => {
      mq.removeEventListener("change", on);
      off?.();
    };
  }, [max]);

  return (
    <div ref={ref} className={`tilt ${className}`}>
      {children}
    </div>
  );
}
