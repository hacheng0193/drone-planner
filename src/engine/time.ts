import tzLookup from '@photostructure/tz-lookup';

export interface LocalDateTime {
  /** 'YYYY-MM-DD' in the location's time zone. */
  date: string;
  /** Minutes since local midnight. */
  minutes: number;
}

export function timeZoneAt(lat: number, lon: number): string {
  try {
    return tzLookup(lat, lon);
  } catch {
    return 'UTC';
  }
}

// Creating Intl.DateTimeFormat is slow and this runs every frame; cache one per zone.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let dtf = formatters.get(timeZone);
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, dtf);
  }
  return dtf;
}

function zonedParts(instant: Date, timeZone: string) {
  const p: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) p[part.type] = part.value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  };
}

/** Offset of the zone from UTC at that instant, in minutes (Taipei → +480). */
export function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const z = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

export function zonedToUtc(local: LocalDateTime, timeZone: string): Date {
  const [y, m, d] = local.date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, local.minutes);
  const off1 = tzOffsetMinutes(new Date(guess), timeZone);
  let utc = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(new Date(utc), timeZone);
  if (off2 !== off1) utc = guess - off2 * 60000;
  return new Date(utc);
}

export function utcToZoned(instant: Date, timeZone: string): LocalDateTime {
  const z = zonedParts(instant, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${z.year}-${pad(z.month)}-${pad(z.day)}`, minutes: z.hour * 60 + z.minute };
}
