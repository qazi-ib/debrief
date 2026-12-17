"use client";

// A script that runs while the page is still being read, before the first
// paint (see Next's guide "Preventing flash before hydration"). On the server
// it is a real script; in the browser React leaves it alone, so it never runs
// twice and React gives no warning.
export default function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
