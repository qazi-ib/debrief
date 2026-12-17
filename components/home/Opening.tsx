"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { Painter, WIDE_SET, boardY, boardZoom, getFrame, loadFrame, loadFrames, openingFrames } from "./frames";
import { OPENED_KEY, TALL_QUERY } from "./media";

// The homepage opening, once per visit, under 3 seconds.
//
// Laptops: a dark screen, close up on the blackboard (the walk's last frame).
// DEBRIEF is chalked on letter by letter. Then the frames play backwards: the
// camera pulls back down the aisle and DEBRIEF shrinks with the board into its
// place. The photo goes softly out of focus (the sharp frame fades into the
// first screen's blurred photo) and the button and menu fade in.
// Phones: the same, zooming out of the tall photo's blackboard.
//
// It runs only when the script in Room.tsx marked the room data-open="wait"
// before the first paint: not with reduced motion, not on a second visit in
// this tab, not for a signed-in coach (they go straight to Your rounds). A
// tap, a key or a scroll skips it. If the pictures aren't ready 1.5 seconds
// after the page started, it gives up and shows the first screen.

const READY_BY = 1500;
const OPEN = "inset(-40% -12% -40% -12%)";
const SHUT = "inset(-40% 100% -40% -12%)";

// The tall photo (756 x 1344): the middle of the blackboard, and its width
const TALL_PHOTO = { w: 756, h: 1344, boardX: 381, boardY: 616, boardW: 267 };

export default function Opening() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const overlay = ref.current;
    const room = overlay?.closest<HTMLElement>(".room");
    if (!overlay || !room || room.dataset.open !== "wait") return;
    return run(room, overlay);
  }, []);

  return (
    <div ref={ref} className="room__open" aria-hidden="true">
      <canvas className="room__open-canvas" />
      <div className="room__open-photo" />
    </div>
  );
}

function run(room: HTMLElement, overlay: HTMLElement) {
  const scene = room.querySelector<HTMLElement>(".room__scene");
  const ink = room.querySelector<HTMLElement>(".room__ink");
  const canvas = overlay.querySelector<HTMLCanvasElement>(".room__open-canvas");
  const photoBox = overlay.querySelector<HTMLElement>(".room__open-photo");
  const ui = Array.from(
    room.querySelectorAll<HTMLElement>(".room__top, .room__shade, .room__cta, .room__nav, .room__line"),
  );
  const text = ink?.firstChild;

  let finished = false;
  const tweens: gsap.core.Animation[] = [];
  let img: HTMLImageElement | null = null;
  let timer = 0;

  const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
  const skip = () => finish();
  const onHidden = () => {
    if (document.hidden) finish();
  };

  function finish() {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    tweens.forEach((t) => t.kill());
    const touched = [overlay, ink, canvas, photoBox, ...ui].filter(Boolean) as HTMLElement[];
    gsap.killTweensOf(touched);
    gsap.set(touched, { clearProps: "all" });
    img?.remove();
    delete room.dataset.open;
    events.forEach((e) => window.removeEventListener(e, skip));
    document.removeEventListener("visibilitychange", onHidden);
  }

  // Too late, or nothing to work with: show the first screen as it is.
  if (!scene || !ink || !canvas || !photoBox || !text || performance.now() > READY_BY + 100 || window.scrollY > 0) {
    finish();
    return finish;
  }

  // Take over from the script's safety hold (Room.css), hidden the same way.
  gsap.set(ui, { autoAlpha: 0 });
  gsap.set(ink, { clipPath: SHUT });
  room.dataset.open = "run";
  try {
    sessionStorage.setItem(OPENED_KEY, "1");
  } catch {
    // Private mode: it may play again on the next visit, which is fine.
  }
  events.forEach((e) => window.addEventListener(e, skip, { passive: true }));
  document.addEventListener("visibilitychange", onHidden);

  const W = scene.clientWidth;
  const H = scene.clientHeight;
  const deadline = new Promise<"late">((res) => {
    timer = window.setTimeout(() => res("late"), Math.max(0, READY_BY - performance.now()));
  });

  // Where each letter ends, as a share of the word's width
  const range = document.createRange();
  const box = ink.getBoundingClientRect();
  const edges: number[] = [];
  for (let i = 1; i <= (text.textContent ?? "").length; i++) {
    range.setStart(text, 0);
    range.setEnd(text, i);
    edges.push((range.getBoundingClientRect().right - box.left) / box.width);
  }

  // DEBRIEF chalked on, letter by letter (about 0.9 s)
  const chalk = () => {
    const tl = gsap.timeline();
    edges.forEach((edge, i) => {
      const right = i === edges.length - 1 ? -12 : Math.max(0, (1 - edge) * 100);
      tl.to(ink, { clipPath: `inset(-40% ${right}% -40% -12%)`, duration: 0.1, ease: "none" }, i * 0.125);
    });
    return tl;
  };

  // The photo goes softly out of focus; the button and menu fade in.
  const reveal = () =>
    gsap
      .timeline({ onComplete: finish })
      .to(overlay, { autoAlpha: 0, duration: 0.55, ease: "power1.inOut" }, 0)
      .to(ui, { autoAlpha: 1, duration: 0.45, ease: "power1.out", stagger: 0.04 }, 0.15);

  // Not ready in time: a quick, soft cut to the first screen
  const soft = () => {
    if (finished) return;
    tweens.forEach((t) => t.kill());
    const tl = gsap
      .timeline({ onComplete: finish })
      .to(ink, { scale: 1, y: 0, clipPath: OPEN, duration: 0.35, ease: "power2.out" }, 0)
      .to(overlay, { autoAlpha: 0, duration: 0.35 }, 0)
      .to(ui, { autoAlpha: 1, duration: 0.35 }, 0.1);
    tweens.push(tl);
  };

  const tall = window.matchMedia(TALL_QUERY).matches;
  const titleW = ink.offsetWidth;

  if (!tall) {
    // ----- Laptops: the walk's frames, backwards -----
    const set = WIDE_SET;
    const last = set.count - 1;
    const need = openingFrames(set);
    const painter = new Painter(canvas, set, 1.0125);
    const framesReady = loadFrames(set, need, true).then(() =>
      need.every((i) => getFrame(set, i)) ? ("ok" as const) : ("late" as const),
    );

    // Close up, DEBRIEF fills most of the width. It rides on the middle of
    // the blackboard as the camera pulls back, and shrinks with the board
    // once the board is smaller than the word.
    const cover = Math.max(W / set.w, H / set.h) * 1.0125;
    const S0 = Math.max(1, (0.78 * W) / titleW);
    const setTitle = (pos: number) => {
      gsap.set(ink, {
        scale: Math.min(S0, boardZoom(set, pos)),
        y: (boardY(set, pos) - boardY(set, 0)) * cover,
      });
    };

    (async () => {
      const first = await Promise.race([loadFrame(set, last, true), deadline]);
      if (finished) return;
      if (!first || first === "late") return soft();
      painter.resize();
      painter.draw(last);
      setTitle(last);
      gsap.set(canvas, { autoAlpha: 0 });
      const intro = gsap
        .timeline()
        .to(canvas, { autoAlpha: 1, duration: 0.3, ease: "power1.out" }, 0)
        .add(chalk(), 0.12);
      tweens.push(intro);

      const ok = await Promise.race([framesReady, deadline]);
      if (finished) return;
      if (ok !== "ok") return soft();
      await intro;
      if (finished) return;

      const cam = { f: last };
      const pull = gsap
        .timeline()
        .to(cam, {
          f: 0,
          duration: 1.15,
          ease: "power2.inOut",
          onUpdate: () => {
            painter.draw(cam.f);
            setTitle(cam.f);
          },
        })
        .add(reveal());
      tweens.push(pull);
    })();
  } else {
    // ----- Phones: zoom out of the tall photo's blackboard -----
    img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.className = "room__open-img";
    img.src = window.devicePixelRatio > 1.4 ? "/room/sharp-tall-756.webp" : "/room/sharp-tall-480.webp";
    photoBox.appendChild(img);
    canvas.style.display = "none";

    // object-fit: cover in the scene, before the first screen's 2% zoom
    const P = TALL_PHOTO;
    const s = Math.max(W / P.w, H / P.h);
    const ox = W / 2 + (P.boardX - P.w / 2) * s;
    const oy = H / 2 + (P.boardY - P.h / 2) * s;
    const Z = Math.max(1, (1.1 * W) / (P.boardW * s * 1.02));
    const St0 = Math.max(1, Math.min((0.88 * W) / titleW, Z));
    const photo = img;

    (async () => {
      const got = await Promise.race([photo.decode().then(() => "ok" as const, () => "late" as const), deadline]);
      if (finished) return;
      if (got !== "ok") return soft();
      gsap.set(photo, { transformOrigin: `${ox}px ${oy}px`, scale: Z, autoAlpha: 0 });
      gsap.set(ink, { scale: St0 });
      const cam = { z: Z };
      const tl = gsap
        .timeline()
        .to(photo, { autoAlpha: 1, duration: 0.3, ease: "power1.out" }, 0)
        .add(chalk(), 0.12)
        .to(
          cam,
          {
            z: 1,
            duration: 1.2,
            ease: "power2.inOut",
            onUpdate: () => {
              gsap.set(photo, { scale: cam.z });
              gsap.set(ink, { scale: Math.min(St0, cam.z) });
            },
          },
          ">",
        )
        .add(reveal());
      tweens.push(tl);
    })();
  }

  return finish;
}
