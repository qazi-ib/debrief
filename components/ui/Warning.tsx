import type { ReactNode } from "react";

// A warning or an error: amber words with a triangle, never colour alone.
// On slate the words are light amber; on paper they are dark amber with an
// amber edge (globals.css). boxed: inside a thin amber frame.
// Pass role="alert" for something that has just gone wrong.

export function WarnIcon({ className = "warn-icon" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="M12 3 2.5 20h19L12 3Z" />
      <path d="M12 10v4.5" strokeLinecap="round" />
      <circle cx="12" cy="17.2" r="0.6" fill="currentColor" />
    </svg>
  );
}

export default function Warning({
  title,
  children,
  boxed = true,
  role,
  className = "",
}: {
  title?: ReactNode;
  children?: ReactNode;
  boxed?: boolean;
  role?: "alert" | "status";
  className?: string;
}) {
  return (
    <div role={role} className={`warn ${boxed ? "warn-box" : ""} ${className}`}>
      <WarnIcon />
      <div className="min-w-0 flex-1 break-words">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
