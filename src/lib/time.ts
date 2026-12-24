import type { Slot } from "./types";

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

/** Every posting time that falls inside the range, oldest first. Times skipped by a clock change are left out. */
export function slotsBetween(slots: Slot[], tz: string, from: Date, to: Date) {
  const out: Date[] = [];
  const day = new Date(`${toLocalInput(from, tz).slice(0, 10)}T00:00:00Z`);
  for (; day.getTime() < to.getTime() + 86_400_000; day.setUTCDate(day.getUTCDate() + 1)) {
    const weekday = (day.getUTCDay() + 6) % 7;
    for (const s of slots) {
      if (s.day !== weekday) continue;
      const at = fromLocalInput(`${day.toISOString().slice(0, 10)}T${s.time}`, tz);
      if (at && at >= from && at < to) out.push(at);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}
/** A post less than half an hour away fills the slot. */
export const isFree = (at: Date, taken: Date[]) => taken.every((t) => Math.abs(t.getTime() - at.getTime()) >= 1_800_000);
export const nextFree = (slots: Slot[], tz: string, taken: Date[], now = new Date()) =>
  slotsBetween(slots, tz, new Date(now.getTime() + 60_000), new Date(now.getTime() + 365 * 86_400_000)).find((at) => isFree(at, taken)) ?? null;

export function pretty(at: Date, tz: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(at);
}
