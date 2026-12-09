import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

// System fonts only: no next/font/google (see CLAUDE.md).

export const metadata: Metadata = {
  title: "Debrief",
  description:
    "For World Schools debate coaches: upload a round, check Debrief's draft decision and feedback for every speaker, then download the PDF.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <div className="flex flex-1 flex-col">{children}</div>
        <footer className="mt-12 border-t border-neutral-200 bg-white">
          <nav className="mx-auto flex w-full max-w-2xl gap-6 px-4 py-5 text-sm text-neutral-700">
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
