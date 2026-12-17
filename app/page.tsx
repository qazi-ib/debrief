import Room from "@/components/Room/Room";
import Story from "@/components/home/Story";
import SignedInRedirect from "./SignedInRedirect";
import "./home.css";

// The homepage: /. The first screen is the approved room (components/Room),
// with its opening. Below it, one full-screen picture and one short line per
// stop as you scroll (components/home/Story.tsx; DESIGN.md says how it works).
// The words come from WORDING.md. The made-up debate is tagged "Sample".
// A coach who is already signed in goes straight to Your rounds.

export default function Home() {
  return (
    <>
      <SignedInRedirect />
      <Story room={<Room />} />
    </>
  );
}
