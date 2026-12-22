import { addDays, toInstant, validDate, validTime } from './time';
import type { Booking, Ev, Place, Stage, WithId } from './types';

/** Ein Eintrag im Tagesplan: ein Termin oder ein Check-in/Check-out aus den Buchungen. */
export type Item = {
  id: string; ref: string; from: 'event' | 'booking'; title: string; date: string;
  start?: string; end?: string; doors?: string; cat: string; place?: Place; note?: string; ideaId?: string; url?: string;
};

export const isLodging = (b: { kind: string }) => b.kind === 'unterkunft';

export function agenda(events: WithId<Ev>[], bookings: WithId<Booking>[]): Item[] {
  const items: Item[] = events.filter((e) => validDate(e.date)).map((e) => ({
    id: e.id, ref: e.id, from: 'event', title: e.title, date: e.date, start: validTime(e.start) ? e.start : undefined,
    end: validTime(e.end) ? e.end : undefined, doors: validTime(e.doors) ? e.doors : undefined,
    cat: e.cat, place: e.place, note: e.note, ideaId: e.ideaId, url: e.url,
  }));
  for (const b of bookings) {
    const lodging = isLodging(b);
    const base = { ref: b.id, from: 'booking' as const, cat: b.kind, place: b.place };
    if (validDate(b.inDate)) items.push({ ...base, id: `${b.id}:in`, title: `${lodging ? 'Check-in' : 'Beginn'}: ${b.title}`, date: b.inDate, start: validTime(b.inTime) ? b.inTime : undefined });
    if (validDate(b.outDate) && (lodging || b.outDate !== b.inDate || b.outTime))
      items.push({ ...base, id: `${b.id}:out`, title: `${lodging ? 'Check-out' : 'Ende'}: ${b.title}`, date: b.outDate, start: validTime(b.outTime) ? b.outTime : undefined });
  }
  return items.sort(byTime);
}
/** Ohne Uhrzeit gilt der natürliche Ablauf eines Reisetags: Check-out, Fahrt, Check-in, Rest. */
const rank = (i: Item) => (i.id.endsWith(':out') ? 0 : i.cat === 'fahrt' ? 1 : i.id.endsWith(':in') ? 2 : 3);
export const byTime = (a: Item, b: Item) =>
  a.date.localeCompare(b.date) || (a.start ?? '99').localeCompare(b.start ?? '99') || (a.start ? 0 : rank(a) - rank(b)) || a.title.localeCompare(b.title, 'de');

export const startAt = (i: Item, tz: string) => (i.start ? toInstant(i.date, i.start, tz) : undefined);
export function endAt(i: Item, tz: string): number | undefined {
  if (!i.start) return undefined;
  if (!i.end) return i.from === 'booking' ? toInstant(i.date, i.start, tz) : toInstant(i.date, i.start, tz) + 36e5;
  return toInstant(i.end <= i.start ? addDays(i.date, 1) : i.date, i.end, tz);
}

/** Einträge ohne Uhrzeit bleiben den ganzen Tag aktuell, kommen aber nach den kommenden Terminen mit Uhrzeit. */
export function nextItem(items: Item[], now: number, today: string, tz: string): Item | undefined {
  return items.find((i) => (i.start ? startAt(i, tz)! > now : i.date >= today));
}
export const runningItems = (items: Item[], now: number, tz: string) =>
  items.filter((i) => i.start && startAt(i, tz)! <= now && endAt(i, tz)! > now);

/** Am Reisetag zählt die Etappe, in der man ankommt. */
export function stageOn<T extends Stage>(stages: T[], date: string): T | undefined {
  const s = [...stages].sort((a, b) => a.from.localeCompare(b.from));
  return s.findLast((x) => x.from <= date && date <= x.to) ?? s.find((x) => x.from > date) ?? s.at(-1);
}
export function tripDays(stages: Stage[], items: Item[]): string[] {
  const days = new Set(items.map((i) => i.date));
  for (const s of stages) if (validDate(s.from) && validDate(s.to))
    for (let d = s.from, n = 0; d <= s.to && n < 60; d = addDays(d, 1), n++) days.add(d);
  return [...days].sort();
}
/** Aktuelle, sonst nächste, sonst letzte Unterkunft. */
export function lodgingOn(bookings: WithId<Booking>[], date: string): WithId<Booking> | undefined {
  const l = bookings.filter((b) => isLodging(b) && validDate(b.inDate)).sort((a, b) => a.inDate!.localeCompare(b.inDate!));
  return l.findLast((b) => b.inDate! <= date && date <= (b.outDate ?? b.inDate!)) ?? l.find((b) => b.inDate! > date) ?? l.at(-1);
}
