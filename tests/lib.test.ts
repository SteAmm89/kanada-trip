import { describe, expect, it } from 'vitest';
import { agenda, lodgingOn, nextItem, stageOn } from '../src/lib/agenda';
import { parseIdeas } from '../src/lib/ai';
import { toIcs } from '../src/lib/ics';
import { directions, safeUrl } from '../src/lib/maps';
import { edit, mergeLocal, mergeRemote, pending } from '../src/lib/merge';
import { balances, parseAmount, settle } from '../src/lib/split';
import { countdown, localParts, toInstant } from '../src/lib/time';
import type { Booking, Data, Docs, Ev, Expense, Stage, WithId } from '../src/lib/types';
import { IDEAS } from '../src/data/ideas';

const TZ = 'America/Toronto';
const note = (text: string): Data => ({ type: 'note', text });
const stages: WithId<Stage>[] = [
  { id: 'a', type: 'stage', name: 'Québec City', from: '2027-01-19', to: '2027-01-22', lat: 0, lng: 0 },
  { id: 'b', type: 'stage', name: 'Montréal', from: '2027-01-22', to: '2027-01-25', lat: 0, lng: 0 },
];

describe('Synchronisation', () => {
  it('neuere Änderung gewinnt in beide Richtungen', () => {
    let d: Docs = mergeRemote({}, [{ id: 'x', data: note('server'), updated_at: 100 }]);
    expect(pending(d)).toEqual([]);
    d = edit(d, 'x', note('lokal'), 200);
    expect(mergeRemote(d, [{ id: 'x', data: note('alt'), updated_at: 150 }]).x.data).toEqual(note('lokal'));
    expect(mergeRemote(d, [{ id: 'x', data: note('neu'), updated_at: 300 }]).x.data).toEqual(note('neu'));
  });
  it('Änderung während laufender Synchronisation bleibt ausstehend', () => {
    let d = edit({}, 'x', note('1'), 100);
    const sent = pending(d);
    d = edit(d, 'x', note('2'), 101);
    d = mergeRemote(d, sent);
    expect(d.x.data).toEqual(note('2'));
    expect(pending(d)).toHaveLength(1);
  });
  it('nachgehende Uhr überschreibt trotzdem den gesehenen Stand', () => {
    const d = edit(mergeRemote({}, [{ id: 'x', data: note('s'), updated_at: 900 }]), 'x', note('l'), 100);
    expect(d.x.u).toBe(901);
  });
  it('führt zwei Tabs zusammen', () => {
    const m = mergeLocal(edit({}, 'x', note('1'), 5), edit(edit({}, 'x', note('2'), 6), 'y', note('y'), 7));
    expect(m.x.data).toEqual(note('2'));
    expect(Object.keys(m)).toEqual(['x', 'y']);
  });
});

describe('Zeit', () => {
  it('rechnet Ortszeit unabhängig vom Gerät', () => {
    expect(new Date(toInstant('2027-01-23', '19:00', TZ)).toISOString()).toBe('2027-01-24T00:00:00.000Z');
    expect(new Date(toInstant('2026-07-01', '12:00', TZ)).toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect(localParts(Date.parse('2027-01-01T03:30:00Z'), TZ)).toEqual({ date: '2026-12-31', time: '22:30' });
  });
  it('Countdown', () => { expect(countdown(90061000)).toBe('1 Tag 1 Std.'); });
});

describe('Plan', () => {
  const ev = (id: string, date: string, start?: string, end?: string): WithId<Ev> => ({ id, type: 'event', title: id, date, start, end, cat: 'sport' });
  const bk: WithId<Booking> = { id: 'h', type: 'booking', kind: 'unterkunft', title: 'Hotel', inDate: '2027-01-19', inTime: '15:00', outDate: '2027-01-22' };
  it('sortiert, mischt Buchungen ein und findet den nächsten Termin', () => {
    const items = agenda([ev('spiel', '2027-01-23', '19:00'), ev('offen', '2027-01-19')], [bk]);
    expect(items.map((i) => i.id)).toEqual(['h:in', 'offen', 'h:out', 'spiel']);
    const now = toInstant('2027-01-19', '16:00', TZ);
    expect(nextItem(items, now, '2027-01-19', TZ)?.id).toBe('offen');
    expect(nextItem(items, now, '2027-01-20', TZ)?.id).toBe('h:out');
    const reisetag = agenda([{ ...ev('Fahrt', '2027-01-22'), cat: 'fahrt' }], [bk, { ...bk, id: 'n', inDate: '2027-01-22', inTime: undefined, outDate: '2027-01-25' }]);
    expect(reisetag.filter((i) => i.date === '2027-01-22').map((i) => i.id)).toEqual(['h:out', 'Fahrt', 'n:in']);
  });
  it('Reisetag zählt zur neuen Etappe', () => {
    expect(stageOn(stages, '2027-01-22')?.id).toBe('b');
    expect(stageOn(stages, '2026-12-01')?.id).toBe('a');
    expect(lodgingOn([bk], '2027-01-20')?.id).toBe('h');
  });
  it('exportiert gültiges ICS, auch über Mitternacht', () => {
    const ics = toIcs(agenda([ev('Party, laut; sehr ' + 'ü'.repeat(60), '2027-01-28', '23:00', '01:00'), ev('frei', '2027-01-21')], []), 'T', TZ, 0);
    expect(ics).toContain('DTSTART:20270129T040000Z');
    expect(ics).toContain('DTEND:20270129T060000Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270121');
    expect(ics).toContain('Party\\, laut\\; sehr');
    for (const l of ics.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe('Ausgaben', () => {
  const ex = (cents: number, payer: string, parts: string[]): Expense => ({ type: 'expense', title: '', cents, payer, parts, date: '' });
  it('teilt ohne Rundungsverlust', () => {
    const b = balances([ex(10000, 'a', ['a', 'b', 'c']), ex(1001, 'b', ['a', 'b'])]);
    expect(Object.values(b).reduce((x, y) => x + y)).toBe(0);
    const after = { ...b };
    for (const t of settle(b)) { after[t.from] += t.cents; after[t.to] -= t.cents; }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });
  it('Rückzahlung gleicht aus', () => {
    expect(settle(balances([ex(3000, 'a', ['a', 'b']), ex(1500, 'b', ['a'])]))).toEqual([]);
  });
  it('liest Beträge', () => {
    expect(['12,50', "1'234.5", '1,234.50', '7'].map(parseAmount)).toEqual([1250, 123450, 123450, 700]);
    expect(['', 'abc', '-3', '0', '1.234'].map(parseAmount)).toEqual(Array(5).fill(undefined));
  });
});

describe('Links & KI', () => {
  it('baut Google-Maps-Links', () => {
    expect(directions({ name: 'Testarena', lat: 1, lng: 2, approx: true }, 'transit', 'Montréal'))
      .toBe('https://www.google.com/maps/dir/?api=1&destination=Testarena%2C%20Montr%C3%A9al&travelmode=transit');
    expect(directions({ name: 'X', lat: 1.5, lng: -2 }, 'walking')).toContain('destination=1.5%2C-2&');
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('example.com')).toBe('https://example.com/');
  });
  it('liest KI-Antworten tolerant und prüft Felder', () => {
    const r = parseIdeas('Gern!\n```json\n[{"titel":"Eis","ort":"Montreal","kategorien":["Outdoor","quatsch"],"website":"javascript:x"},{"foo":1},]\n```', stages);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ title: 'Eis', stage: 'b', tags: ['outdoor'], url: undefined });
    expect(() => parseIdeas('leider nein', stages)).toThrow(/JSON/);
  });
  it('kuratierte Ideen sind vollständig', () => {
    expect(new Set(IDEAS.map((i) => i.id)).size).toBe(IDEAS.length);
    for (const i of IDEAS) { expect(i.tags.length).toBeGreaterThan(0); expect(`${i.title}${i.desc}`).not.toMatch(/ß|\$|\d Uhr/); }
  });
});
