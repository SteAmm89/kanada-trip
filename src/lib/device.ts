// Gerätefreigabe: Jedes Gerät hat ein eigenes Geheimnis. Der Server lässt nur freigegebene Geräte an die Daten.
import { SUPABASE_KEY, SUPABASE_URL } from '../config';

export type Device = { id: string; name: string; status: 'pending' | 'ok' | 'blocked'; code: number; seen: number; mine: boolean };
export type DeviceState = { on: boolean; me: 'new' | 'pending' | 'ok' | 'blocked'; code?: number; list?: Device[] };

const slot = (key: string) => `kt.device.${key.slice(-10)}`;
/** Geheimnis dieses Geräts, beim ersten Aufruf erzeugt. */
export function secret(key: string): string {
  let s = localStorage.getItem(slot(key));
  if (!s) {
    s = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    localStorage.setItem(slot(key), s);
  }
  return s;
}
export const forget = (key: string) => localStorage.removeItem(slot(key));

type Action = { a?: 'state' | 'leave' } | { a: 'join' | 'enable'; n: string } | { a: 'approve' | 'block'; t: string };
export async function call(key: string, action: Action = {}): Promise<DeviceState> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/trip_device`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ k: key, d: secret(key), ...action }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { message?: string }).message ?? `Fehler ${res.status}`);
  return (await res.json()) as DeviceState;
}
export function deviceMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : '';
  if (m === 'already on') return 'Die Freigabe ist bereits eingeschaltet.';
  if (m === 'too many devices') return 'Es warten schon zu viele Geräte. Bitte zuerst die offenen Anfragen bearbeiten.';
  if (m === 'device required') return 'Dieses Gerät ist nicht mehr freigegeben.';
  return 'Keine Verbindung. Bitte mit Internet nochmals versuchen.';
}
