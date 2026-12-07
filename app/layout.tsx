import type { Metadata, Viewport } from "next";
import "./globals.css";

// System fonts only: no next/font/google (see CLAUDE.md).

export const metadata: Metadata = {
  title: "Debrief",
  description: "Debrief for WSDC debate coaches",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
