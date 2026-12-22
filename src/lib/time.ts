/** Alle Termine sind Ortszeiten am Reiseziel, unabhängig von der Zeitzone des Handys. */
function offsetMs(utc: number, tz: string): number {
  const p: Record<string, number> = {};
  for (const x of new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(utc)) p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utc / 1000) * 1000;
}
export function toInstant(date: string, time: string, tz: string): number {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const first = wall - offsetMs(wall, tz);
  return wall - offsetMs(first, tz);
}
export function localParts(now: number, tz: string): { date: string; time: string } {
  const d = new Date(now + offsetMs(now, tz)).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const validDate = (d?: string): d is string => !!d && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));
export const validTime = (t?: string): t is string => !!t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-CH', { ...o, timeZone: 'UTC' });
const long = f({ weekday: 'long', day: 'numeric', month: 'long' });
const wd = f({ weekday: 'short' });
const dm = f({ day: 'numeric', month: 'numeric' });
export const fmtLong = (d: string) => (validDate(d) ? long.format(Date.parse(d)) : 'Datum offen');
export const fmtWeekday = (d: string) => wd.format(Date.parse(d)).replace('.', '');
export const fmtShort = (d: string) => (validDate(d) ? dm.format(Date.parse(d)) : 'Datum offen');

export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} ${d === 1 ? 'Tag' : 'Tage'} ${h} Std.`;
  if (h > 0) return `${h} Std. ${m} Min.`;
  if (m > 0) return `${m} Min. ${s % 60} Sek.`;
  return `${s} Sek.`;
}
