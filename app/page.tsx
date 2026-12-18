import Room from "@/components/Room/Room";
import Story from "@/components/home/Story";
import "./home.css";

// The homepage: /. The first screen is the approved room (components/Room),
// with its opening. Below it, one full-screen picture and one short line per
// stop as you scroll (components/home/Story.tsx; DESIGN.md says how it works).
// The words come from WORDING.md. The made-up debate is tagged "Sample".
// A signed-in coach sees it too, with "Your rounds" and "New round" in the
// menu, and the upload button goes to /new (components/Room/RoomChrome.tsx).

export default function Home() {
  return <Story room={<Room />} />;
}
