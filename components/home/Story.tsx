"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import HomeBar from "./HomeBar";
import TextEmerge, { emerge } from "@/components/fx/TextEmerge";
import PlanCards, { land, tally } from "@/components/plans/PlanCards";
import SpeechTag from "@/components/ui/SpeechTag";
import { codeFor, sideOf } from "@/lib/positions";
import { Painter, TALL_SET, WIDE_SET, loadFrames, loadOrder } from "./frames";
import { MOTION_QUERY, TALL_QUERY } from "./media";
import Wave from "./Wave";
import { LINES, SAMPLE, SIGN_UP } from "./words";

// The homepage below the first screen: one full-screen picture and one short
// line per stop, as you scroll.
//
//   1. The first screen (components/Room), as approved.
//   2. The walk down the aisle (frames on a canvas). "Upload a debate."
//      One sound wave splits into the 8 speeches, Prop left, Opp right.
//   3. The blackboard fills the screen. "Get the decision." Proposition wins.
//   4. reasoning.png. "The reasoning." Prop's and Opp's sheets, a chalk ring.
//   5. desk.png. "Feedback for every speaker." Eight sheets fan out, one lifts.
//   6. The same desk. The two plans drop onto it.
//   7. evening.png. "You make the final call." Sign up free.
//
// The markup is the finished state of every stop, so the page reads in order
// for screen readers, with scripting off and with reduced motion: then each
// stop is one still picture with its line (app/home.css). With motion allowed,
// each scene is taller than the screen and its picture holds still (CSS
// sticky, never a scroll trap) while gsap ScrollTrigger plays its moment from
// the scroll position. Nothing changes how fast the page scrolls.

const FAN = [1, 3, 5, 8, 2, 4, 6, 7];
const FAN_SPREAD = 24;
// The first scene's scroll length, in screen heights x 100, and the first
// part of it, which clears the first screen and brings the photo into focus
const WALK_D = 510;
const CLEAR = 70 / WALK_D;
// On phones the fan is too narrow for 8 tags in one row, so each team gets a
// row of 4: Prop in front, Opp just behind it, with this much turn between sheets
const ROW_STEP = 6;

function Pic({
  name,
  widths,
  tall,
  className = "",
}: {
  name: string;
  widths: [number, number];
  /** A portrait copy for tall screens, so a phone isn't shown a few
   *  hundred pixels of a wide picture blown up. */
  tall?: [number, number];
  className?: string;
}) {
  const src = (ext: string, file = name, ws: number[] = widths) => ws.map((w) => `/room/${file}-${w}.${ext} ${w}w`).join(", ");
  // The picture covers the screen, so on a screen narrower than the picture
  // it is shown wider than the screen; ask for a copy that wide.
  const wideSizes = tall ? "(max-aspect-ratio: 16/9) 178vh, 100vw" : "100vw";
  return (
    <picture className={`stop__pic ${className}`}>
      {tall ? (
        <>
          <source media={TALL_QUERY} type="image/avif" srcSet={src("avif", `${name}-tall`, tall)} sizes="(min-aspect-ratio: 9/16) 100vw, 57vh" />
          <source media={TALL_QUERY} type="image/webp" srcSet={src("webp", `${name}-tall`, tall)} sizes="(min-aspect-ratio: 9/16) 100vw, 57vh" />
        </>
      ) : null}
      <source type="image/avif" srcSet={src("avif")} sizes={wideSizes} />
      <source type="image/webp" srcSet={src("webp")} sizes={wideSizes} />
      <img src={`/room/${name}-${widths[0]}.webp`} alt="" width={widths[1]} height={Math.round((widths[1] * 9) / 16)} loading="lazy" decoding="async" />
    </picture>
  );
}

export default function Story({ room }: { room: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const motion = window.matchMedia(MOTION_QUERY);
    const tall = window.matchMedia(TALL_QUERY);
    let undo: (() => void) | null = null;
    const build = () => {
      undo?.();
      undo = motion.matches ? play(root, tall.matches) : null;
    };
    build();
    motion.addEventListener("change", build);
    tall.addEventListener("change", build);
    return () => {
      motion.removeEventListener("change", build);
      tall.removeEventListener("change", build);
      undo?.();
    };
  }, []);

  return (
    <main ref={ref} className="home">
      <HomeBar />
      {/* ----- 1 to 3: the first screen, then the walk to the blackboard ----- */}
      {/* One shot: the first screen stays still while it clears and comes
          into focus, then the same scroll walks down the aisle. */}
      <div className="scene scene--walk" style={{ "--d": WALK_D } as CSSProperties}>
        <div className="scene__stage">
          <div className="scene__room">{room}</div>

          {/* Under the first screen's blurred photo: the same view, sharp.
              Wide screens: the walk's own first frame, framed like the canvas,
              so focus and walk meet without a jump. Phones: tall.png, sharp. */}
          <div className="scene__media" aria-hidden="true">
            <canvas className="walk__canvas" />
            <div className="walk__start">
              <picture>
                <source media={TALL_QUERY} type="image/avif" srcSet="/room/sharp-tall-480.avif 480w, /room/sharp-tall-756.avif 756w" sizes="100vw" />
                <source media={TALL_QUERY} type="image/webp" srcSet="/room/sharp-tall-480.webp 480w, /room/sharp-tall-756.webp 756w" sizes="100vw" />
                <img src="/room/walk/d/00.webp" alt="" width={1280} height={720} decoding="async" />
              </picture>
            </div>
          </div>

          <section className="stop stop--upload" aria-labelledby="home-upload">
            <Pic name="aisle" widths={[768, 1280]} className="stop__pic--still" />
            <div className="stop__inner">
              <TextEmerge id="home-upload" className="home-line" text={LINES.upload} />
              <Wave />
            </div>
          </section>

          <section className="stop stop--decision" aria-labelledby="home-decision">
            <Pic name="board" widths={[768, 1280]} className="stop__pic--still" />
            <div className="stop__inner">
              <TextEmerge id="home-decision" className="home-line" text={LINES.decision} />
              <div className="verdict">
                <p className="verdict__words hairline">
                  {LINES.verdict.map((w, i) => (
                    <span key={w}>
                      <span className="verdict__word">{w}</span>
                      {i < LINES.verdict.length - 1 ? " " : null}
                    </span>
                  ))}
                </p>
                <svg className="verdict__line" viewBox="0 0 600 24" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength={1} d="M6 15 C 120 9, 250 12, 360 10 S 540 13, 594 8" />
                </svg>
                <span className="sample-tag">Sample</span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* ----- 4: the reasoning ----- */}
      <div className="scene scene--reasoning" style={{ "--d": 200 } as CSSProperties}>
        <div className="scene__stage">
          <section className="stop stop--reasoning" aria-labelledby="home-reasoning">
            <Pic name="reasoning" widths={[768, 1344]} className="stop__pic--pan" />
            <div className="stop__inner">
              <TextEmerge id="home-reasoning" className="home-line" text={LINES.reasoning} />
              <div className="sheets">
                <span className="sample-tag sheets__tag">Sample</span>
                <div className="sheet sheet--prop">
                  <p className="sheet__side side-prop">Prop</p>
                  <p className="sheet__text">{SAMPLE.prop}</p>
                  <span className="sr-only">{SAMPLE.stronger}</span>
                  <svg className="sheet__ring" viewBox="0 0 440 200" preserveAspectRatio="none" aria-hidden="true">
                    <path
                      pathLength={1}
                      d="M150 6 C 250 2, 360 3, 404 8 C 428 11, 435 24, 436 50 C 438 100, 437 140, 432 170 C 428 190, 410 195, 380 196 C 280 199, 150 198, 60 194 C 30 193, 8 186, 6 160 C 3 120, 4 70, 8 36 C 11 14, 26 7, 60 6 C 100 4, 140 5, 200 7"
                    />
                  </svg>
                </div>
                <div className="sheet sheet--opp">
                  <p className="sheet__side side-opp">Opp</p>
                  <p className="sheet__text">{SAMPLE.opp}</p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* ----- 5 and 6: feedback, then the plans, on the same desk ----- */}
      <div className="scene scene--desk" style={{ "--d": 360 } as CSSProperties}>
        <div className="scene__stage">
          <section className="stop stop--feedback" aria-labelledby="home-feedback">
            <Pic name="desk" widths={[1344, 2016]} tall={[756, 1134]} />
            <div className="stop__inner">
              <TextEmerge id="home-feedback" className="home-line" text={LINES.feedback} />
              <div className="moment">
                <ol className="fan" aria-label="The 8 speeches">
                  {FAN.map((pos, k) => (
                    <li
                      key={pos}
                      className={`fan__card fan__card--${sideOf(pos)}`}
                      data-pos={pos}
                      style={
                        {
                          "--a": `${-FAN_SPREAD + (k * 2 * FAN_SPREAD) / (FAN.length - 1)}deg`,
                          "--a2": `${((k % 4) - 1.5) * ROW_STEP}deg`,
                        } as CSSProperties
                      }
                    >
                      <span className={`fan__tag side-${sideOf(pos)}`}>
                        {pos}
                        {"\u202f·\u202f"}
                        {codeFor(pos)}
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="lift card card-flat">
                  <div className="lift__head">
                    <SpeechTag position={SAMPLE.feedbackPosition} inline />
                    <span className="sample-tag">Sample</span>
                  </div>
                  <p className="lift__text">{SAMPLE.feedback}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="stop stop--plans" aria-labelledby="home-plans">
            <Pic name="desk" widths={[1344, 2016]} tall={[756, 1134]} className="stop__pic--still" />
            <div className="stop__inner">
              <h2 id="home-plans" className="sr-only">
                {LINES.plans}
              </h2>
              <PlanCards />
            </div>
          </section>
        </div>
      </div>

      {/* ----- 7: you make the final call ----- */}
      <div className="scene scene--final" style={{ "--d": 70 } as CSSProperties}>
        <div className="scene__stage">
          <section className="stop stop--final" aria-labelledby="home-final">
            <Pic name="evening" widths={[768, 1344]} />
            <div className="stop__inner">
              <TextEmerge id="home-final" className="home-line" text={LINES.final} />
              <Link href="/signup" className="btn btn-primary final__btn">
                {SIGN_UP}
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// The moving page. Returns a function that undoes all of it.

function play(root: HTMLElement, tall: boolean): () => void {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  const offs: (() => void)[] = [];
  let alive = true;

  const ctx = gsap.context(() => {
    const $ = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) =>
      scope.querySelector<T>(sel) as T;
    const $$ = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) =>
      Array.from(scope.querySelectorAll<T>(sel));

    // A point partway through a scene, for things that play once (not scrub)
    const at = (trigger: HTMLElement, frac: number) => () =>
      `top+=${Math.round((trigger.offsetHeight - window.innerHeight) * frac)} top`;

    // A big line emerges when its stop arrives, and goes back if you scroll
    // back above it.
    const lineAt = (line: Element, trigger: HTMLElement, start: string | (() => string)) => {
      // The trigger owns the animation, so a re-measure (fonts, resize) puts
      // the words back in their starting state instead of wiping it.
      ScrollTrigger.create({
        trigger,
        start,
        animation: emerge(line),
        toggleActions: "play none none reverse",
      });
    };

    // Something you can tab to inside a scrubbed scene: when it takes focus
    // before its moment has played, jump to where it is on show.
    const showOnFocus = (el: HTMLElement, st: ScrollTrigger | undefined, frac: number) => {
      if (!st) return;
      const onFocus = () => {
        const y = st.start + (st.end - st.start) * frac;
        if (window.scrollY < y - 2) window.scrollTo({ top: y, behavior: "instant" });
      };
      el.addEventListener("focusin", onFocus);
      offs.push(() => el.removeEventListener("focusin", onFocus));
    };

    // One tween per item, spaced by gap. (A staggered fromTo in a scrubbed
    // timeline only sets the first item's starting state.)
    const each = (
      tl: gsap.core.Timeline,
      items: Element[],
      from: gsap.TweenVars,
      to: gsap.TweenVars,
      at: number,
      gap: number,
    ) => items.forEach((el, i) => tl.fromTo(el, { ...from }, { ...to }, at + i * gap));

    const scrub = (trigger: HTMLElement) => ({
      trigger,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.6,
      invalidateOnRefresh: true,
    });

    // ----- The walk -----
    const walk = $(".scene--walk");
    const canvas = $<HTMLCanvasElement>(".walk__canvas", walk);
    const start = $(".walk__start", walk);
    const set = tall ? TALL_SET : WIDE_SET;
    // Wide screens: framed like the first screen's photo (1.25% larger), so
    // the photo, the sharp first frame and the walk all line up
    const painter = new Painter(canvas, set, tall ? 1 : 1.0125);
    const cam = { f: 0 };

    // The frames load after the first screen's photo
    const roomPhoto = walk.querySelector<HTMLImageElement>(".room__photo");
    let loadingStarted = false;
    const loadAll = () => {
      if (loadingStarted || !alive) return;
      loadingStarted = true;
      loadFrames(set, loadOrder(set.count), false, 4, () => alive && painter.redraw(), () => !alive);
    };
    if (!roomPhoto || roomPhoto.complete) loadAll();
    else {
      roomPhoto.addEventListener("load", loadAll, { once: true });
      const t = window.setTimeout(loadAll, 2500);
      offs.push(() => {
        roomPhoto.removeEventListener("load", loadAll);
        window.clearTimeout(t);
      });
    }

    const sizer = new ResizeObserver(() => {
      painter.resize();
      painter.redraw();
    });
    sizer.observe(canvas);
    offs.push(() => sizer.disconnect());

    const upInner = $(".stop--upload .stop__inner", walk);
    const field = $(".wave__field", walk);
    const segs = $$(".wave__seg", walk);
    const labels = $$(".wave__label", walk);
    const words = $$(".verdict__word", walk);
    const underline = $<SVGPathElement>(".verdict__line path", walk);
    const verdictTag = $(".verdict .sample-tag", walk);

    // Where each piece of the wave sits while it is still one line
    const line = (seg: HTMLElement) => {
      const fw = field.clientWidth;
      const segW = Math.min(fw * 0.9, 760) / 8;
      const order = Number(seg.dataset.order);
      const w = seg.offsetWidth;
      const barH = (w * 40) / 110;
      return {
        x: fw / 2 + (order - 3.5) * segW - (seg.offsetLeft + w / 2),
        y: field.clientHeight * 0.34 - (seg.offsetTop + barH / 2),
        scale: segW / w,
        origin: `50% ${barH / 2}px`,
      };
    };

    // First the first screen clears, on the same still photo: DEBRIEF drifts
    // apart and is wiped off left to right, the button, menu and line fade and
    // sink, and the blurred photo fades away over the sharp one under it.
    // (No fromTo here touches what the opening animates.)
    const title = $(".room__title", walk);
    const A = CLEAR;
    const walkTl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: scrub(walk) });
    walkTl
      .fromTo(title, { "--wipe": "-30%" }, { "--wipe": "100%", duration: A * 0.6 }, 0)
      .fromTo(title, { "--lk-track": "0.007em" }, { "--lk-track": "0.12em", duration: A * 0.6, ease: "power1.out" }, 0)
      .fromTo($(".room__dim", walk), { opacity: 1 }, { opacity: 0, duration: A * 0.6 }, A * 0.05)
      // autoAlpha: once faded, the button and menu can't be clicked or tabbed to
      .fromTo($(".room__chrome", walk), { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: 18, duration: A * 0.45, ease: "power1.in" }, 0)
      .fromTo($(".room__foot", walk), { opacity: 1, y: 0 }, { opacity: 0, y: 14, duration: A * 0.45, ease: "power1.in" }, 0)
      .fromTo(roomPhoto, { opacity: 1 }, { opacity: 0, duration: A * 0.9, ease: "power1.inOut" }, A * 0.1);

    // Then the same scroll walks down the aisle. This part is laid out on its
    // own 0 to 1 and fitted into the rest of the scene.
    const w = gsap.timeline({ defaults: { ease: "none" } });
    w
      .to(cam, { f: set.count - 1, duration: 0.6, onUpdate: () => painter.draw(cam.f) }, 0)
      .fromTo(start, { opacity: 1 }, { opacity: 0, duration: 0.07 }, 0)
      .fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: 0.07 }, 0);

    segs.forEach((seg) => {
      const order = Number(seg.dataset.order);
      const bars = seg.querySelector(".wave__barbox");
      w
        .fromTo(
          seg,
          {
            x: () => line(seg).x,
            y: () => line(seg).y,
            scale: () => line(seg).scale,
            transformOrigin: () => line(seg).origin,
            opacity: 0,
          },
          { opacity: 1, duration: 0.03 },
          0.04 + order * 0.008,
        )
        .fromTo(bars, { scaleY: 0.12 }, { scaleY: 1, duration: 0.05, ease: "power2.out" }, 0.04 + order * 0.008)
        .to(seg, { x: 0, y: 0, scale: 1, duration: 0.13, ease: "power2.inOut" }, 0.19 + order * 0.012);
    });
    w.fromTo($(".wave__shade", walk), { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0.02);
    each(w, labels, { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.35, 0.006);
    w.fromTo(upInner, { opacity: 1, y: 0 }, { opacity: 0, y: -24, duration: 0.07 }, 0.5);
    each(
      w,
      words,
      { clipPath: "inset(-30% 100% -30% -6%)" },
      { clipPath: "inset(-30% -6% -30% -6%)", duration: 0.07 },
      0.67,
      0.075,
    );
    w
      .fromTo(underline, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.06, ease: "power1.inOut" }, 0.82)
      .fromTo(verdictTag, { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.86)
      .set({}, {}, 1);

    walkTl.add(w.timeScale(1 / (1 - A)), A).set({}, {}, 1);

    // "Upload a debate." only once the walk has begun
    lineAt($(".stop--upload .home-line", walk), walk, at(walk, A + 0.02 * (1 - A)));
    lineAt($(".stop--decision .home-line", walk), walk, at(walk, A + 0.6 * (1 - A)));

    // ----- The reasoning -----
    const reasoning = $(".scene--reasoning");
    lineAt($(".home-line", reasoning), reasoning, "top 40%");
    const rTl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: scrub(reasoning) });
    rTl
      .fromTo($(".sheet--prop", reasoning), { xPercent: -140, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.26, ease: "power2.out" }, 0.04)
      .fromTo($(".sheets__tag", reasoning), { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.2)
      .fromTo($(".sheet--opp", reasoning), { xPercent: 140, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.26, ease: "power2.out" }, 0.32)
      .fromTo($(".sheet__ring path", reasoning), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.2, ease: "power1.inOut" }, 0.66)
      .set({}, {}, 1);
    if (tall) {
      // Phones: the picture is wider than the screen. It starts on Prop's
      // blue chair and moves to Opp's red one as Opp's sheet comes in.
      const pan = $(".stop__pic--pan img", reasoning);
      const stage = $(".scene__stage", reasoning);
      rTl.fromTo(
        pan,
        { x: 0 },
        { x: () => Math.min(0, stage.clientWidth - pan.offsetWidth), duration: 0.3, ease: "power1.inOut" },
        0.28,
      );
    }

    // ----- Feedback, then the plans -----
    const desk = $(".scene--desk");
    lineAt($(".stop--feedback .home-line", desk), desk, "top 40%");
    const fan = $(".fan", desk);
    const cards = $$(".fan__card", desk);
    const pick = $(`.fan__card[data-pos="${SAMPLE.feedbackPosition}"]`, desk);
    const lift = $(".lift", desk);

    // Where the picked sheet sits in the fan, so the paper lifts out of it
    const fanVar = (el: HTMLElement, name: string) => parseFloat(getComputedStyle(el).getPropertyValue(name));
    const angleOf = (card: HTMLElement) =>
      fanVar(fan, "--fan-rows") === 2 ? fanVar(card, "--a2") || 0 : (fanVar(card, "--a") || 0) * (fanVar(fan, "--fan-k") || 1);
    const fromCard = () => {
      const a = (angleOf(pick) * Math.PI) / 180;
      const h = pick.offsetHeight;
      const d = (9 - 0.5) * h; // the fan turns about a point 9 sheet heights down
      const cx = fan.offsetLeft + pick.offsetLeft + pick.offsetWidth / 2 + d * Math.sin(a);
      const cy = fan.offsetTop + pick.offsetTop + h / 2 + d * (1 - Math.cos(a));
      return {
        x: cx - (lift.offsetLeft + lift.offsetWidth / 2),
        y: cy - (lift.offsetTop + lift.offsetHeight / 2),
        rotation: (a * 180) / Math.PI,
        scale: pick.offsetWidth / lift.offsetWidth,
      };
    };

    const dTl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: scrub(desk) });
    // The sheets start as one pile and fan out to their angle (--a in the CSS)
    cards.forEach((card, i) => {
      dTl.fromTo(
        card,
        { rotation: 0, y: 60, opacity: 0 },
        { rotation: () => angleOf(card), y: 0, opacity: 1, duration: 0.2, ease: "power2.out" },
        0.04 + i * 0.01,
      );
    });
    dTl
      .fromTo(
        lift,
        {
          x: () => fromCard().x,
          y: () => fromCard().y,
          rotation: () => fromCard().rotation,
          scale: () => fromCard().scale,
          opacity: 0,
        },
        { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.15, ease: "power2.out" },
        0.3,
      )
      .to(pick, { opacity: 0, duration: 0.03 }, 0.3)
      .fromTo($(".stop--feedback .stop__inner", desk), { opacity: 1, y: 0 }, { opacity: 0, y: -40, duration: 0.07 }, 0.57);

    // The plans drop onto the desk one after the other, with a little weight
    // and a tiny turn, their shadows tightening (land() in PlanCards). Each
    // card's tally marks are drawn once it has landed.
    $$(".plan", desk).forEach((plan, i) => {
      const t = 0.64 + i * 0.06;
      const fall = land(plan, i, () => -window.innerHeight * 1.05);
      dTl.add(fall.timeScale(fall.duration() / 0.17), t);
      ScrollTrigger.create({
        trigger: desk,
        start: at(desk, t + 0.11),
        animation: tally(plan).delay(0.3),
        toggleActions: "play none none reverse",
      });
    });
    dTl
      .fromTo($(".plans__note", desk), { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0.84)
      .set({}, {}, 1);
    showOnFocus($(".stop--plans", desk), dTl.scrollTrigger, 0.92);

    // ----- The final call -----
    const final = $(".scene--final");
    lineAt($(".home-line", final), final, "top 45%");
    const fTl = gsap.timeline({ scrollTrigger: scrub(final) });
    fTl.fromTo($(".final__btn", final), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.4, ease: "power1.out" }, 0.05).set({}, {}, 1);
    showOnFocus($(".stop--final", final), fTl.scrollTrigger, 0.6);
  }, root);

  // Fonts change line lengths; measure again once they are in
  document.fonts?.ready.then(() => alive && ScrollTrigger.refresh());

  // Nothing moves in a hidden tab
  const onVisible = () => (document.hidden ? gsap.globalTimeline.pause() : gsap.globalTimeline.resume());
  document.addEventListener("visibilitychange", onVisible);
  offs.push(() => document.removeEventListener("visibilitychange", onVisible));

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ctx.revert();
  };
}
