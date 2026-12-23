export function validZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function parts(at: Date, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", weekday: "short",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(at).map((x) => [x.type, x.value]),
  ) as Record<string, string>;
  return p;
}

/** "2027-01-15T09:30" in the given zone. */
export function toLocalInput(at: Date, tz: string) {
  const p = parts(at, tz);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Wall-clock time in a zone to an instant. Returns null for malformed input or a time skipped by a clock change. */
export function fromLocalInput(local: string, tz: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const naive = Date.parse(`${local}:00Z`);
  if (Number.isNaN(naive)) return null;
  for (const guess of [naive, naive - 86_400_000, naive + 86_400_000]) {
    const offset = Date.parse(`${toLocalInput(new Date(guess), tz)}:00Z`) - guess;
    const at = new Date(naive - offset);
    if (toLocalInput(at, tz) === local) return at;
  }
  return null;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function slot(at: Date, tz: string) {
  const p = parts(at, tz);
  return { day: DAYS.indexOf(p.weekday ?? ""), hour: Number(p.hour) };
}
export { DAYS };

export function pretty(at: Date, tz: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(at);
}
