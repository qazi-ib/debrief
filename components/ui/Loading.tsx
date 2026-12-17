// Loading: faint chalk lines in the shape of what is coming. The word
// "Loading…" (or what is loading) appears after 2 seconds, so a quick load
// never flashes it. Screen readers hear it at once.

export default function Loading({
  label = "Loading…",
  shape = "lines",
  count = 3,
  className = "",
}: {
  label?: string;
  shape?: "lines" | "blocks";
  count?: number;
  className?: string;
}) {
  const widths = ["92%", "78%", "64%", "84%", "56%"];
  return (
    <div role="status" className={`skeleton ${className}`}>
      {Array.from({ length: count }, (_, i) =>
        shape === "blocks" ? (
          <div key={i} className="skeleton-block" aria-hidden="true" />
        ) : (
          <div
            key={i}
            className="skeleton-line"
            style={{ width: widths[i % widths.length] }}
            aria-hidden="true"
          />
        ),
      )}
      <p className="skeleton-word">{label}</p>
    </div>
  );
}
