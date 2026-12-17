import type { Metadata } from "next";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";

export const metadata: Metadata = {
  title: "Privacy · Debrief",
};

export default function PrivacyPage() {
  return (
    <>
      <PublicMenu />
      <Board width="read">
        <h1 className="page-title">Privacy</h1>
        <p className="lead mt-4 mb-10">
          Debrief is for coaches. Students don&apos;t have accounts. This page says what happens to
          your recordings, the text and the feedback.
        </p>

        <div className="paper">
          <section className="mb-8">
            <h2 className="item-title mb-3">Before you upload</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li>
                You must have permission to record the speakers. Debrief asks you to confirm this
                before every round, and saves the time you confirmed.
              </li>
              <li>Use first names only.</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="item-title mb-3">Where the audio goes</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li>
                Your audio files go to our storage (Supabase), in a folder only your account can
                open.
              </li>
              <li>
                To turn speech into text, we send each file to AssemblyAI. Once we have the text, we
                ask AssemblyAI to delete its copy.
              </li>
              <li>We delete our copy when you approve, reject, cancel or delete the round.</li>
              <li>
                If a round fails and you don&apos;t cancel it, its audio stays until you cancel or
                delete the round.
              </li>
              <li>If a delete fails, we see it on our admin page and delete the file by hand.</li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="item-title mb-3">Where the text goes</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li>The transcripts are saved with the round in our database.</li>
              <li>
                They go through our course&apos;s workflow server (n8n) to an AI model, which drafts
                the decision, the scores and the feedback.
              </li>
            </ul>
          </section>

          <section className="mb-8">
            <h2 className="item-title mb-3">Who can see your rounds</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li>
                In Debrief, only your account can see your rounds, transcripts, scores and feedback.
              </li>
              <li>The PDF is made on your device. We don&apos;t keep a copy.</li>
              <li>
                Our admin page shows each account&apos;s email, plan, rounds used, what it cost us,
                and any failed steps. We use it to run the service.
              </li>
              <li>
                The Debrief team runs the database and may see what is stored in it when fixing a
                problem.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="item-title mb-3">Deleting a round</h2>
            <ul className="list-disc space-y-2 pl-6">
              <li>
                Delete removes the round&apos;s motion, team and speaker names, transcripts, scores,
                feedback and decision, and its audio if we still have it.
              </li>
              <li>It can&apos;t be undone, and the round still counts towards your plan.</li>
              <li>Any PDF you already downloaded stays on your device.</li>
            </ul>
          </section>
        </div>
      </Board>
    </>
  );
}
