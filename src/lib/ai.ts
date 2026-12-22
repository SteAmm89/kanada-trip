import { TAGS } from '../data/catalog';
import type { Item } from './agenda';
import { safeUrl } from './maps';
import { fmtShort } from './time';
import type { Idea, Stage, WithId } from './types';

/** Enthält nur Orte, Daten und Titel; keine Namen, Adressen, Buchungen oder den Reiseschlüssel. */
export function buildPrompt(stages: Stage[], items: Item[], wish: string): string {
  const plan = items.filter((i) => i.from === 'event').map((i) => `- ${fmtShort(i.date)} ${i.start ?? '(Zeit offen)'}: ${i.title}`);
  return `Du hilfst bei der Planung einer Winterreise in Québec, Kanada.

ETAPPEN
${stages.map((s) => `- ${s.name}: ${fmtShort(s.from)} bis ${fmtShort(s.to)}`).join('\n')}

SCHON GEPLANT
${plan.join('\n') || '- noch nichts'}

UNSERE WÜNSCHE
${wish.trim() || 'Gute Mischung aus drinnen und draussen, Essen, Kultur und günstigen Ideen.'}

AUFTRAG
Schlage 8 bis 12 Aktivitäten vor, die im Winter und über die Feiertage passen und noch nicht geplant sind.
Erfinde keine Öffnungszeiten, Preise oder Adressen. Lass ein Feld leer, wenn du unsicher bist.
Antworte nur mit einem JSON-Array ohne weiteren Text. Schreib auf Deutsch, Schweizer Rechtschreibung.

FORMAT
[{"titel":"...","ort":"${stages.map((s) => s.name).join(' | ')}","beschreibung":"1 bis 2 Sätze","kategorien":["${TAGS.map((t) => t.id).join('","')}"],"platz":"Name des Orts für die Karte","adresse":"","website":""}]
Wähle bei "kategorien" nur passende Werte aus der Liste.`;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Verträgt Text und Code-Blöcke um das JSON herum. */
function extractJson(text: string): unknown {
  const tries = [text];
  for (const m of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) tries.push(m[1]);
  for (const [a, b] of [['[', ']'], ['{', '}']]) {
    const i = text.indexOf(a), j = text.lastIndexOf(b);
    if (i >= 0 && j > i) tries.push(text.slice(i, j + 1));
  }
  for (const t of tries) {
    for (const v of [t, t.replace(/,\s*([\]}])/g, '$1'), t.replace(/[“”„]/g, '"').replace(/,\s*([\]}])/g, '$1')]) {
      try { const r: unknown = JSON.parse(v); if (r && typeof r === 'object') return r; } catch { /* nächster Versuch */ }
    }
  }
  throw new Error('Kein gültiges JSON gefunden. Kopiere die ganze Antwort, von [ bis ].');
}
export function parseIdeas(text: string, stages: WithId<Stage>[]): Idea[] {
  const raw = extractJson(text);
  const arr = Array.isArray(raw) ? raw : Object.values(raw as object).find(Array.isArray) ?? [raw];
  const out: Idea[] = [];
  for (const x of (arr as unknown[]).slice(0, 40)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const title = str(o.titel ?? o.title, 120);
    if (!title) continue;
    const city = norm(str(o.ort ?? o.city, 80));
    const stage = stages.find((s) => city && (norm(s.name).includes(city) || city.includes(norm(s.name))));
    const cats = Array.isArray(o.kategorien) ? o.kategorien.map((k) => String(k).toLowerCase()) : [];
    const name = str(o.platz, 120), address = str(o.adresse, 200);
    out.push({
      type: 'idea', src: 'ki', title, desc: str(o.beschreibung ?? o.description, 600), stage: stage?.id ?? stages[0]?.id ?? '',
      tags: TAGS.map((t) => t.id).filter((t) => cats.includes(t)), place: name || address ? { name, address } : undefined,
      url: safeUrl(str(o.website, 300)),
    });
  }
  if (!out.length) throw new Error('Im JSON sind keine Ideen mit «titel».');
  return out;
}
