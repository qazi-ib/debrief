import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import "@fontsource/bungee-hairline/400.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "./globals.css";
import Backdrop from "@/components/Backdrop/Backdrop";
import PageMotion from "@/components/Backdrop/PageMotion";

// Fonts come from npm (@fontsource) and are served by us: no next/font/google
// (see CLAUDE.md). The look is in DESIGN.md; its tokens are in globals.css.

export const metadata: Metadata = {
  title: "Debrief",
  description:
    "For World Schools debate coaches: upload a round, check Debrief's draft decision and feedback for every speaker, then download the PDF.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111412",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        {/* The still photo behind every page but the homepage, picked by the
            page's address (components/Backdrop). In Suspense, because the
            address of a round page is only known once it opens. */}
        <Suspense fallback={null}>
          <Backdrop />
          <PageMotion />
        </Suspense>
        <div className="site flex flex-1 flex-col">{children}</div>
        <footer className="site-foot">
          <nav aria-label="About Debrief">
            <Link href="/pricing" className="link">
              Pricing
            </Link>
            <Link href="/privacy" className="link">
              Privacy
            </Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}
