import { useCallback, useEffect, useState } from 'react';

type Cached<T> = { at: number; v: T };
const load = <T,>(k: string): Cached<T> | undefined => {
  try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as Cached<T> | null) ?? undefined; } catch { return undefined; }
};
/** Lädt Daten, behält den letzten Stand für offline und fragt frühestens nach maxAge erneut. */
function useCached<T>(key: string, maxAge: number, fetcher: () => Promise<T>) {
  const [st, setSt] = useState<{ key: string; c?: Cached<T>; err: boolean }>(() => ({ key, c: load<T>(key), err: false }));
  const cur = st.key === key ? st : { key, c: load<T>(key), err: false };
  const run = useCallback(async (force: boolean) => {
    if (!key) return;
    const old = load<T>(key);
    if (!force && old && Date.now() - old.at < maxAge) { setSt({ key, c: old, err: false }); return; }
    try {
      const c = { at: Date.now(), v: await fetcher() };
      try { localStorage.setItem(key, JSON.stringify(c)); } catch { /* Speicher voll: nur anzeigen */ }
      setSt({ key, c, err: false });
    } catch { setSt({ key, c: old, err: true }); }
  // fetcher hängt nur vom Schlüssel ab
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, maxAge]);
  useEffect(() => {
    void run(false);
    const f = () => { if (!document.hidden) void run(false); };
    addEventListener('online', f);
    document.addEventListener('visibilitychange', f);
    // Gratis-Limits gelten pro IP und Mobilfunknetze teilen IPs: nach einem Fehler später nochmals versuchen.
    const t = setInterval(f, 2 * 60e3);
    return () => { clearInterval(t); removeEventListener('online', f); document.removeEventListener('visibilitychange', f); };
  }, [run]);
  return { data: cur.c?.v, at: cur.c?.at, error: cur.err, reload: () => run(true) };
}
async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

export type Weather = {
  current: { temperature_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number };
  daily: {
    time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[]; snowfall_sum: (number | null)[];
  };
};
export function useWeather(pos: { lat: number; lng: number } | undefined, tz: string) {
  const at = pos && `${pos.lat.toFixed(3)},${pos.lng.toFixed(3)}`;
  return useCached<Weather>(at ? `kt.wx.${at}` : '', 30 * 60e3, () => getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${pos!.lat}&longitude=${pos!.lng}` +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum' +
    `&forecast_days=16&timezone=${encodeURIComponent(tz)}`));
}
export function wmo(code: number): [string, string] {
  if (code === 0) return ['☀️', 'Klar'];
  if (code <= 2) return ['🌤️', 'Teils bewölkt'];
  if (code === 3) return ['☁️', 'Bedeckt'];
  if (code <= 48) return ['🌫️', 'Nebel'];
  if ([56, 57, 66, 67].includes(code)) return ['🧊', 'Gefrierender Regen'];
  if (code <= 57) return ['🌦️', 'Niesel'];
  if (code <= 65 || (code >= 80 && code <= 82)) return ['🌧️', 'Regen'];
  if (code <= 77 || code === 85 || code === 86) return ['🌨️', 'Schnee'];
  return ['⛈️', 'Gewitter'];
}

export const useRate = () => useCached<{ rate: number; date: string }>('kt.fx', 6 * 36e5, async () => {
  const r = await getJson<{ date: string; rates: { CHF: number } }>('https://api.frankfurter.dev/v1/latest?base=CAD&symbols=CHF');
  if (!(r.rates.CHF > 0)) throw new Error('Kurs fehlt');
  return { rate: r.rates.CHF, date: r.date };
});
