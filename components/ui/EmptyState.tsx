import Link from "next/link";
import type { ReactNode } from "react";

// An empty page or list: a chalk note saying what belongs here, and one main
// button that fills it. With no action, just the note.

export default function EmptyState({
  title,
  children,
  action,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  action?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div className={`empty ${className}`}>
      {title && <h2 className="item-title">{title}</h2>}
      <p>{children}</p>
      {action && (
        <Link href={action.href} className="btn btn-primary">
          {action.label}
        </Link>
      )}
    </div>
  );
}
