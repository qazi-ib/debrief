"use client";

// The still photo behind every page but the homepage (DESIGN.md,
// "Backdrops"). One fixed layer behind the page, never
// background-attachment: fixed, which breaks on iPhones. The photo is picked
// here by the page's address, so the pages themselves don't change.
//
// The blur and a base darkening are baked into the files
// (media/make-backdrops.py). On top sits a plain dark layer: heavier under
// busy pages (the review page, admin), and a soft dark fade from the top so
// the menu reads.
//
// Movement: when a page opens, a tiny out-of-focus copy shows first and the
// photo comes softly into focus over it (a cross-fade, never a live blur),
// in under a second. Moving to a page with another photo cross-fades the
// two. With reduced motion, or with scripting off, the photo is simply there.
// Its styles are in app/globals.css ("The photo behind every page").

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Photo = "room" | "reasoning" | "desk" | "evening" | "board";
type Pick = { photo: Photo; dense: boolean };

/** The photo for a page, or null on the homepage, which has its own. */
export function pickBackdrop(path: string): Pick | null {
  if (path === "/") return null;
  if (path === "/new" || path.startsWith("/new/")) return { photo: "reasoning", dense: false };
  if (path === "/rounds") return { photo: "desk", dense: false };
  if (/^\/rounds\/[^/]+\/review(\/|$)/.test(path)) return { photo: "board", dense: true };
  if (path.startsWith("/rounds/")) return { photo: "board", dense: false };
  if (path === "/coach" || path.startsWith("/coach/")) return { photo: "evening", dense: false };
  if (path === "/admin" || path.startsWith("/admin/")) return { photo: "room", dense: true };
  // News, Drills, Pricing, Privacy, Sign in, Sign up, Sample and anything else
  return { photo: "room", dense: false };
}

// Phones and any tall, narrow screen: the tall crops. The same line as the
// homepage (components/home/media.ts).
const TALL = "(max-aspect-ratio: 9/10)";

function PhotoLayer({ photo, leaving }: { photo: Photo; leaving: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const set = (ext: string, shape: "wide" | "tall", ws: number[]) =>
    ws.map((w) => `/room/bd/${photo}-${shape}-${w}.${ext} ${w}w`).join(", ");

  return (
    <div className="bd__layer" data-leaving={leaving ? "true" : undefined}>
      <picture>
        <source media={TALL} srcSet={`/room/bd/${photo}-tall-soft.webp`} />
        <img className="bd__soft" src={`/room/bd/${photo}-wide-soft.webp`} alt="" decoding="async" />
      </picture>
      <picture>
        <source media={TALL} type="image/avif" srcSet={set("avif", "tall", [480, 720])} sizes="100vw" />
        <source media={TALL} type="image/webp" srcSet={set("webp", "tall", [480, 720])} sizes="100vw" />
        <source type="image/avif" srcSet={set("avif", "wide", [768, 1280])} sizes="100vw" />
        <source type="image/webp" srcSet={set("webp", "wide", [768, 1280])} sizes="100vw" />
        <img
          className="bd__photo"
          src={`/room/bd/${photo}-wide-1280.webp`}
          alt=""
          decoding="async"
          fetchPriority="high"
          data-loaded={loaded ? "true" : undefined}
          // A photo already in the cache can finish before the page's script
          // runs, so check once it is on the page as well as on load.
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0 && !loaded) setLoaded(true);
          }}
          onLoad={() => setLoaded(true)}
        />
      </picture>
    </div>
  );
}

type Layer = { key: string; photo: Photo };

export default function Backdrop() {
  const path = usePathname() ?? "/";
  const pick = pickBackdrop(path);

  // One layer per page visit, so the photo comes into focus each time a page
  // opens. The page before stays underneath for a moment and fades away.
  const [layers, setLayers] = useState<Layer[]>(() => (pick ? [{ key: path, photo: pick.photo }] : []));
  const [shown, setShown] = useState(path);
  if (shown !== path) {
    setShown(path);
    setLayers((was) => (pick ? [...was.slice(-1), { key: path, photo: pick.photo }] : []));
  }

  // Drop the old layer once the new one has covered it
  useEffect(() => {
    if (layers.length < 2) return;
    const t = window.setTimeout(() => setLayers((was) => was.slice(-1)), 1000);
    return () => window.clearTimeout(t);
  }, [layers]);

  if (!pick) return null;

  return (
    <div className="bd" aria-hidden="true" data-photo={pick.photo} data-dense={pick.dense ? "true" : undefined}>
      {layers.map((l, i) => (
        <PhotoLayer key={l.key} photo={l.photo} leaving={i < layers.length - 1} />
      ))}
      <div className="bd__dim" />
      <div className="bd__top" />
    </div>
  );
}
