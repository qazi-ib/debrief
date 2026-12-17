// "Confidence", then High, Medium and Low in a row. The right one is ringed
// in chalk and bold; the other two are quieter. Screen readers hear one
// phrase: "Confidence: medium". An answer that isn't high, medium or low is
// shown as it came.

const LEVELS = ["high", "medium", "low"] as const;

function capital(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1) : "";
}

export default function Confidence({
  level,
  label = "Confidence",
  className = "",
}: {
  level: string | null | undefined;
  label?: string;
  className?: string;
}) {
  const value = (level ?? "").trim().toLowerCase();
  if (!value) return null;
  const known = (LEVELS as readonly string[]).includes(value);

  if (!known) {
    return (
      <p className={`conf ${className}`}>
        <span className="conf-label">{label}:</span> <span>{capital(value)}</span>
      </p>
    );
  }

  return (
    <div className={`conf ${className}`}>
      <span className="conf-label" aria-hidden="true">
        {label}
      </span>
      <span className="sr-only">
        {label}: {value}
      </span>
      <ul className="conf-opts" aria-hidden="true">
        {LEVELS.map((l) => (
          <li key={l} className={l === value ? "is-on" : undefined}>
            {capital(l)}
          </li>
        ))}
      </ul>
    </div>
  );
}
