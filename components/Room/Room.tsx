import Link from "next/link";
import "@fontsource/bungee-hairline/400.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "../tokens.css";
import "./Room.css";
import RoomMenu from "./RoomMenu";

// The homepage's first screen: the debate room. Built to Qazi's two approved
// pictures (laptop 1344 x 756, phone 375 x 812); DESIGN.md has the numbers.
//
// Two photos, both pre-blurred in every small version (no live filter):
// - wide (1344 x 756) on wide screens,
// - tall (756 x 1344) on phones and any tall, narrow screen.
// The switch happens where the two crop the same amount: when the first
// screen (90% of the height) is narrower than it is tall. DEBRIEF, its
// shadow and the button are placed in the photo's own pixels (Room.css).

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sample", label: "Sample debate" },
  { href: "/signin", label: "Sign in" },
];

const TALL = "(max-aspect-ratio: 9/10)";

export default function Room() {
  return (
    <div className="room">
      <section className="room__scene" aria-labelledby="room-title">
        <picture>
          <source media={TALL} type="image/avif" srcSet="/room/tall-480.avif 480w, /room/tall-756.avif 756w, /room/tall-1134.avif 1134w, /room/tall-1512.avif 1512w" sizes="110vw" />
          <source media={TALL} type="image/webp" srcSet="/room/tall-480.webp 480w, /room/tall-756.webp 756w, /room/tall-1134.webp 1134w, /room/tall-1512.webp 1512w" sizes="110vw" />
          <source media={TALL} srcSet="/room/tall-756.jpg 756w" sizes="110vw" />
          <source type="image/avif" srcSet="/room/wide-768.avif 768w, /room/wide-1344.avif 1344w, /room/wide-2016.avif 2016w" sizes="100vw" />
          <source type="image/webp" srcSet="/room/wide-768.webp 768w, /room/wide-1344.webp 1344w, /room/wide-2016.webp 2016w" sizes="100vw" />
          <img
            className="room__photo"
            src="/room/wide-1344.jpg"
            width={1344}
            height={756}
            alt="A wood-panelled debate room: Prop's blue chairs on the left, Opp's red chairs on the right, a blackboard between them and the judge's desk in front."
            fetchPriority="high"
            decoding="async"
          />
        </picture>

        <div className="room__top" aria-hidden="true" />
        <div className="room__shade" aria-hidden="true" />

        <h1 id="room-title" className="room__title hairline">
          Debrief
        </h1>

        <Link href="/signup" className="room__cta">
          Click to upload your debate
        </Link>

        {/* Wide screens: all four links. Phones: Menu and Sign up free. */}
        <nav className="room__nav" aria-label="Main">
          <div className="room__links">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
          </div>
          <RoomMenu links={LINKS} />
          <Link href="/signup" className="room__out">
            Sign up free
          </Link>
        </nav>
      </section>

      <p className="room__line">
        <span className="room__line-long">
          For World Schools debate coaches: upload a round, check Debrief&rsquo;s draft decision and feedback for every speaker, then download the PDF. <strong>Free for 2 rounds a month.</strong>
        </span>
        <span className="room__line-short">For World Schools debate coaches. Free for 2 rounds a month.</span>
      </p>
    </div>
  );
}
