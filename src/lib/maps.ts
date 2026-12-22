import type { Place } from './types';

export type Mode = 'walking' | 'driving' | 'transit';
export const hasPlace = (p?: Place) => !!(p && (p.name || p.address || hasPos(p)));
export const hasPos = (p?: Place): p is Place & { lat: number; lng: number } => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

/** Exakte Koordinaten (aus der Ortssuche) zuerst; ungefähre nur, wenn es keinen Text gibt. */
export function destination(p: Place, city = ''): string {
  if (hasPos(p) && !p.approx) return `${p.lat},${p.lng}`;
  const text = [p.name, p.address || city].filter(Boolean).join(', ');
  return text || `${p.lat},${p.lng}`;
}
export const directions = (p: Place, mode: Mode, city?: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination(p, city))}&travelmode=${mode}`;

/** Nur http(s)-Links zulassen; alles andere (javascript: usw.) verwerfen. */
export function safeUrl(u?: string): string | undefined {
  if (!u) return undefined;
  try {
    const x = new URL(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : undefined;
  } catch { return undefined; }
}

export type Hit = { name: string; address: string; lat: number; lng: number };
const cache = new Map<string, Hit[]>();
let lastCall = 0;
/** Nominatim, nur auf Knopfdruck und höchstens eine Anfrage pro Sekunde. */
export async function searchPlace(q: string, near?: { lat: number; lng: number }): Promise<Hit[]> {
  const p = new URLSearchParams({ format: 'jsonv2', limit: '6', countrycodes: 'ca', 'accept-language': 'de', q });
  if (near) p.set('viewbox', [near.lng - 0.4, near.lat + 0.3, near.lng + 0.4, near.lat - 0.3].join(','));
  const url = `https://nominatim.openstreetmap.org/search?${p}`;
  const hit = cache.get(url);
  if (hit) return hit;
  const wait = lastCall + 1100 - Date.now();
  lastCall = Math.max(Date.now(), lastCall + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Suche fehlgeschlagen (${res.status})`);
  const out = ((await res.json()) as { name?: string; display_name: string; lat: string; lon: string }[]).map((r) => ({
    name: r.name || r.display_name.split(',')[0], address: r.display_name, lat: Number(r.lat), lng: Number(r.lon),
  }));
  cache.set(url, out);
  return out;
}
