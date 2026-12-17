import Link from "next/link";
import InlineScript from "@/components/home/InlineScript";
import Opening from "@/components/home/Opening";
import { OPENED_KEY } from "@/components/home/media";
import "./Room.css";
import RoomMenu from "./RoomMenu";

// The homepage's first screen: the debate room. Built to Qazi's two approved
// pictures (laptop 1344 x 756, phone 375 x 812); DESIGN.md has the numbers.
//
// Two photos, both pre-blurred in every small version (no live filter):
// - wide (1344 x 756) on wide screens,
// - tall (756 x 1344) on phones and any tall, narrow screen.
// The photo fills the whole screen. The switch to the tall photo happens on
// screens narrower than 9:10. DEBRIEF, its
// shadow and the button are placed in the photo's own pixels (Room.css).
// Its tokens and fonts come from app/globals.css and app/layout.tsx.
//
// The opening (components/home/Opening.tsx) plays over this screen once per
// visit. The small script under it decides, before the first paint, whether
// it plays, and fetches the pictures it needs. With scripting off, reduced
// motion or a signed-in coach, nothing happens and the screen is as approved.

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sample", label: "Sample debate" },
  { href: "/signin", label: "Sign in" },
];

const TALL = "(max-aspect-ratio: 9/10)";

// Runs while the page is read. Marks the room data-open="wait" (Room.css then
// holds the screen dark for at most 4.5 s, in case the page's script never
// arrives) and starts fetching the opening's pictures.
const OPENING_SCRIPT = `(function(){try{
var r=document.getElementById("room");if(!r||location.hash||window.scrollY>0)return;
if(!matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 30rem)").matches)return;
if(sessionStorage.getItem("${OPENED_KEY}"))return;
for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i)||"";if(k.indexOf("sb-")===0&&k.slice(-11)==="-auth-token")return;}
r.setAttribute("data-open","wait");
var keep=[];function get(u){var m=new Image();m.decoding="async";try{m.fetchPriority="high"}catch(e){}m.src=u;keep.push(m)}
if(matchMedia("${"(max-aspect-ratio: 9/10)"}").matches){get(devicePixelRatio>1.4?"/room/sharp-tall-756.webp":"/room/sharp-tall-480.webp")}
else{get("/room/walk/d/95.webp");for(var j=0;j<95;j+=4)get("/room/walk/d/"+(j<10?"0":"")+j+".webp")}
window.__lkOpen=keep;
}catch(e){}})();`;

export default function Room() {
  return (
    <div className="room" id="room">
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

        <Opening />

        {/* The darkening behind the menu and behind DEBRIEF */}
        <div className="room__dim" aria-hidden="true">
          <div className="room__top" />
          <div className="room__shade" />
        </div>

        <h1 id="room-title" className="room__title hairline">
          <span className="room__ink">Debrief</span>
        </h1>

        {/* Small, at the foot of the photo, on a soft shade */}
        <div className="room__foot">
          <p className="room__line">For World Schools debate coaches.</p>
        </div>

        {/* The button and the menu. On the homepage they fade and sink as the
            scroll starts (components/home/Story.tsx), and can't be used while
            faded. */}
        <div className="room__chrome">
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
        </div>
      </section>

      <InlineScript html={OPENING_SCRIPT} />
    </div>
  );
}
