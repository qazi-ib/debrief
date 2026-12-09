// Every date a user sees is in Pakistan time.

const TZ = "Asia/Karachi";

// "9 Dec 2026, 4:05 pm"
export function karachiDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

// "1 Jan". A bare date ("2027-01-01") is read as that day in Pakistan.
export function karachiDayMonth(value: string | null | undefined): string {
  if (!value) return "";
  const s = String(value);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? new Date(`${s}T12:00:00+05:00`)
    : new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
  }).format(d);
}

// "1 Jan 2027". A bare date ("2027-01-01") is read as that day in Pakistan.
export function karachiDate(value: string | null | undefined): string {
  if (!value) return "";
  const s = String(value);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? new Date(`${s}T12:00:00+05:00`)
    : new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}
