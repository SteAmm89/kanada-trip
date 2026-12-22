import { endAt, startAt, type Item } from './agenda';
import { addDays } from './time';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
/** RFC 5545: höchstens 75 Bytes pro Zeile, ohne Umlaute zu zerteilen. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = '', n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > 74) { out += '\r\n '; n = 1; }
    out += ch; n += b;
  }
  return out;
}
export function toIcs(items: Item[], title: string, tz: string, now = Date.now()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//kanada-trip//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(title)}`];
  for (const i of items) {
    const s = startAt(i, tz);
    lines.push('BEGIN:VEVENT', `UID:${i.id}@kanada-trip`, `DTSTAMP:${utc(now)}`, `SUMMARY:${esc(i.title)}`);
    if (s !== undefined) lines.push(`DTSTART:${utc(s)}`, `DTEND:${utc(Math.max(endAt(i, tz)!, s + 9e5))}`);
    else lines.push(`DTSTART;VALUE=DATE:${i.date.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${addDays(i.date, 1).replaceAll('-', '')}`, 'TRANSP:TRANSPARENT');
    const loc = [i.place?.name, i.place?.address].filter(Boolean).join(', ');
    if (loc) lines.push(`LOCATION:${esc(loc)}`);
    const note = [i.doors && `Türöffnung/Treffpunkt: ${i.doors}`, !i.start && 'Zeit offen', i.note].filter(Boolean).join('\n');
    if (note) lines.push(`DESCRIPTION:${esc(note)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
