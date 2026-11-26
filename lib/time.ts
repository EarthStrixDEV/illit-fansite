// Times are stored as UTC instants (timestamptz). These helpers turn them into what a person sees and back.
// Everything uses Intl, so there is no date library and DST is handled by the platform's tz database.

export const KST = "Asia/Seoul";
export const BANGKOK = "Asia/Bangkok";

const formatters = new Map<string, Intl.DateTimeFormat>();

function wallClockFormatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    // Throws RangeError for an unknown zone, which is the validation we want.
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(zone, f);
  }
  return f;
}

export function isValidTimeZone(zone: string): boolean {
  try {
    wallClockFormatter(zone);
    return true;
  } catch {
    return false;
  }
}

/** The wall clock in `zone` at this instant, read back as if it were UTC (ms). */
function wallClockAsUtc(instantMs: number, zone: string): number {
  const parts = wallClockFormatter(zone).formatToParts(new Date(instantMs));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
}

/** Zone offset from UTC at an instant, in ms (KST is +9h). */
function offsetMs(instantMs: number, zone: string): number {
  // Drop sub-minute noise: the formatter has second precision, offsets are whole minutes.
  return (
    wallClockAsUtc(Math.floor(instantMs / 1000) * 1000, zone) -
    Math.floor(instantMs / 1000) * 1000
  );
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;

/**
 * Wall-clock date and time at a venue to the UTC instant. `zonedToUtc("2026-07-25", "18:00", "Asia/Seoul")`.
 * A time that does not exist (the hour skipped when clocks go forward) throws RangeError.
 * A time that happens twice (when clocks go back) resolves to the first one.
 */
export function zonedToUtc(date: string, time: string, zone: string): Date {
  const d = DATE.exec(date);
  const t = TIME.exec(time);
  if (!d || !t) throw new RangeError(`Invalid date or time: ${date} ${time}`);
  if (!isValidTimeZone(zone))
    throw new RangeError(`Unknown time zone: ${zone}`);

  const [y, mo, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [h, mi] = [Number(t[1]), Number(t[2])];
  const wall = Date.UTC(y, mo - 1, day, h, mi);
  // Rejects 2026-02-30 and 25:00: Date.UTC would silently roll over.
  const check = new Date(wall);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== mo - 1 ||
    check.getUTCDate() !== day ||
    h > 23 ||
    mi > 59
  ) {
    throw new RangeError(`Invalid date or time: ${date} ${time}`);
  }

  // The offset can change within a day, so try the offsets on both sides and keep the ones that round-trip.
  const day_ms = 24 * 3600 * 1000;
  const candidates = new Set([
    offsetMs(wall - day_ms, zone),
    offsetMs(wall + day_ms, zone),
  ]);
  const valid = [...candidates]
    .map((off) => wall - off)
    .filter((utc) => wallClockAsUtc(utc, zone) === wall)
    .sort((a, b) => a - b);
  if (valid.length === 0)
    throw new RangeError(`${date} ${time} does not exist in ${zone}`);
  return new Date(valid[0]);
}

/** `YYYY-MM-DD` of this instant in `zone`. */
export function dayKeyInZone(instant: Date | string, zone: string): string {
  const w = new Date(wallClockAsUtc(new Date(instant).getTime(), zone));
  return w.toISOString().slice(0, 10);
}

/** `HH:mm` of this instant in `zone`. */
export function timeKeyInZone(instant: Date | string, zone: string): string {
  const w = new Date(wallClockAsUtc(new Date(instant).getTime(), zone));
  return w.toISOString().slice(11, 16);
}

type Style = "date" | "time" | "datetime";

/** "Sat, Jul 25" · "18:00" · "Sat, Jul 25, 18:00". 24-hour clock, English month names. */
export function formatInZone(
  instant: Date | string,
  zone: string,
  style: Style = "datetime",
): string {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: zone,
    hourCycle: "h23",
  };
  if (style !== "time")
    Object.assign(options, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  if (style !== "date")
    Object.assign(options, { hour: "2-digit", minute: "2-digit" });
  return new Intl.DateTimeFormat("en-US", options).format(new Date(instant));
}

/** The time as shown on the site: Korea first, then Thailand. "Sat, Jul 25, 18:00 KST · 16:00 ICT". */
export function formatKstAndBangkok(instant: Date | string): {
  kst: string;
  bangkok: string;
  label: string;
} {
  const kst = `${formatInZone(instant, KST, "datetime")} KST`;
  const bangkok = `${formatInZone(instant, BANGKOK, "time")} ICT`;
  return { kst, bangkok, label: `${kst} · ${bangkok}` };
}

/**
 * The next yearly anniversary at 00:00 KST on or after `now`, from a debut date like "2024-03-25".
 * On the day itself, until 00:00 KST has passed, that midnight is still the answer; after it, next year's.
 */
export function nextAnniversary(
  debutDate: string,
  now: Date = new Date(),
): Date {
  const d = DATE.exec(debutDate);
  if (!d) throw new RangeError(`Invalid debut date: ${debutDate}`);
  const [month, day] = [d[2], d[3]];
  const year = Number(dayKeyInZone(now, KST).slice(0, 4));
  for (const y of [year, year + 1]) {
    const at = zonedToUtc(`${y}-${month}-${day}`, "00:00", KST);
    if (at.getTime() >= now.getTime()) return at;
  }
  throw new RangeError(`No anniversary found for ${debutDate}`);
}
