import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import EmptyState from "@/components/ui/EmptyState";

// Any address we don't have, and /admin for anyone but the owner.
// "Page not found." is Umair's line (WORDING.md, "Empty pages").

export default function NotFound() {
  return (
    <>
      <PublicMenu />
      <Board width="read">
        <h1 className="page-title">Page not found.</h1>
        <EmptyState className="mt-8" action={{ href: "/", label: "Go to the homepage" }}>
          {/* TODO: wording. Not in WORDING.md. */}
          Check the address, or start again from the homepage.
        </EmptyState>
      </Board>
    </>
  );
}
