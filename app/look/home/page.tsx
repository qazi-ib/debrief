import type { Metadata } from "next";
import Link from "next/link";
import "./home.css";

export const metadata: Metadata = {
  title: "Debrief: homepage proposal",
  description:
    "For World Schools debate coaches: upload a round, check Debrief's draft decision and feedback for every speaker, then download the PDF.",
};

// The approved first screen. The photo is pre-blurred (3 px at 1344 wide, scaled
// with the width) in every small version, so there is no live filter. DEBRIEF,
// its shadow and the button are placed in the photo's own pixels (see home.css).
export default function LookHome() {
  return (
    <main className="lk-home">
      <section className="hm" aria-labelledby="hm-title">
        <picture>
          <source
            media="(max-aspect-ratio: 3/4)"
            type="image/avif"
            srcSet="/room/tall-448.avif 448w, /room/tall-672.avif 672w"
            sizes="130vw"
          />
          <source
            media="(max-aspect-ratio: 3/4)"
            type="image/webp"
            srcSet="/room/tall-448.webp 448w, /room/tall-672.webp 672w"
            sizes="130vw"
          />
          <source
            type="image/avif"
            srcSet="/room/wide-768.avif 768w, /room/wide-1344.avif 1344w, /room/wide-2016.avif 2016w"
            sizes="100vw"
          />
          <source
            type="image/webp"
            srcSet="/room/wide-768.webp 768w, /room/wide-1344.webp 1344w, /room/wide-2016.webp 2016w"
            sizes="100vw"
          />
          <img
            className="hm__photo"
            src="/room/wide-1344.jpg"
            width={1344}
            height={756}
            alt="A wood-panelled debate room: Prop's blue chairs on the left, Opp's red chairs on the right, a blackboard between them and the judge's desk in front."
            fetchPriority="high"
            decoding="async"
          />
        </picture>

        <div className="hm__top" aria-hidden="true" />
        <div className="hm__shade" aria-hidden="true" />

        <h1 id="hm-title" className="hm__title hairline">
          Debrief
        </h1>

        <Link href="/signup" className="hm__cta">
          Click to upload your debate
        </Link>

        <nav className="hm__nav" aria-label="Main">
          <Link href="/pricing">Pricing</Link>
          <Link href="/sample">Sample debate</Link>
          <Link href="/signin">Sign in</Link>
          <Link href="/signup" className="hm__nav-out">
            Sign up free
          </Link>
        </nav>
      </section>

      <p className="hm__line">
        For World Schools debate coaches: upload a round, check Debrief&rsquo;s draft decision and feedback for every speaker, then download the PDF. <strong>Free for 2 rounds a month.</strong>
      </p>
    </main>
  );
}
