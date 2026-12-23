import { useSyncExternalStore } from 'react';
import { DEFAULT_TZ, SUPABASE_KEY, SUPABASE_URL } from '../config';
import { call, forget, secret, type DeviceState } from './device';
import { edit, mergeLocal, mergeRemote, pending } from './merge';
import type { Cfg, Data, Docs, OfType, Remote, WithId } from './types';

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'badkey' | 'device';
export type State = { key: string; me: string; docs: Docs; sync: SyncStatus; last: number; error: string; storageFull: boolean; device?: DeviceState };

const KEY = 'kt.key';
const KEY_RE = /^[A-Za-z0-9_-]{20,200}$/;
const MAX_BYTES = 15000; // Server erlaubt 20000 pro Eintrag

const ns = () => state.key.slice(-10);
const read = <T,>(k: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return fallback; }
};

let state: State = { key: '', me: '', docs: {}, sync: 'idle', last: 0, error: '', storageFull: false };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
export const getState = () => state;
export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getState);

export function extractKey(text: string): string {
  const m = /[#&?]k=([A-Za-z0-9_-]+)/.exec(text);
  const k = m ? m[1] : text.trim();
  return KEY_RE.test(k) ? k : '';
}

export function openTrip(key: string) {
  localStorage.setItem(KEY, key);
  state = { ...state, key, device: undefined };
  set({ docs: read<Docs>(`kt.docs.${ns()}`, {}), me: read(`kt.me.${ns()}`, ''), last: read(`kt.last.${ns()}`, 0), sync: localStorage.getItem(`kt.locked.${ns()}`) ? 'device' : 'idle', error: '' });
  // Schlüssel bleibt in der URL, damit das iPhone-Homescreen-Icon ihn übernimmt.
  if (extractKey(location.hash) !== key) history.replaceState(history.state, '', `#k=${key}`);
  void sync();
}

export function leaveTrip() {
  void call(state.key, { a: 'leave' }).catch(() => { /* offline: bleibt in der Liste und lässt sich dort sperren */ });
  forget(state.key);
  localStorage.removeItem(`kt.name.${ns()}`);
  localStorage.removeItem(`kt.locked.${ns()}`);
  for (const k of ['docs', 'me', 'last']) localStorage.removeItem(`kt.${k}.${ns()}`);
  localStorage.removeItem(KEY);
  history.replaceState(null, '', location.pathname);
  set({ key: '', me: '', docs: {}, last: 0, sync: 'idle', device: undefined });
}

export const shareLink = () => `${location.origin}${location.pathname}#k=${state.key}`;

function save(docs: Docs) {
  const k = `kt.docs.${ns()}`;
  const merged = mergeLocal(docs, read<Docs>(k, {}));
  let storageFull = false;
  try { localStorage.setItem(k, JSON.stringify(merged)); } catch { storageFull = true; }
  set({ docs: merged, storageFull });
}

export function setMe(id: string) {
  localStorage.setItem(`kt.me.${ns()}`, JSON.stringify(id));
  set({ me: id });
}

export const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('')}`;

let timer: ReturnType<typeof setTimeout> | undefined;
/** Speichert sofort lokal und stösst die Synchronisation an. false = Eintrag zu gross. */
export function put(id: string, data: Data): boolean {
  const json = JSON.stringify(data).replaceAll('\\u0000', '');
  if (new TextEncoder().encode(json).length > MAX_BYTES) return false;
  save(edit(state.docs, id, JSON.parse(json) as Data));
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), 600);
  return true;
}
export function remove(id: string): () => void {
  const old = state.docs[id]?.data;
  if (!old) return () => {};
  put(id, { ...old, deleted: true });
  return () => { put(id, { ...old, deleted: false }); };
}

class RpcError extends Error {}
async function rpc(changes: Remote[]): Promise<Remote[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/trip_sync`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ k: state.key, changes, d: secret(state.key) }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    // 5xx und 429 sind vorübergehend, 4xx liegt an den Daten oder am Schlüssel.
    if (res.status >= 500 || res.status === 429) throw new Error(`Server nicht bereit (${res.status})`);
    throw new RpcError(body.message ?? `Fehler ${res.status}`);
  }
  return (await res.json()) as Remote[];
}

/** Ohne Freigabe zeigt die App nichts, auch nicht nach einem Neustart ohne Internet. */
function lock() {
  try { localStorage.setItem(`kt.locked.${ns()}`, '1'); } catch { /* Speicher voll: gilt bis zum Schliessen */ }
  set({ sync: 'device' });
}
/** Vorübergehender Zustand. Er hebt die Sperre nicht auf, und im Beitrittsschirm geht keine Eingabe verloren. */
function passing(sync: 'syncing' | 'offline' | 'error', error = '') {
  if (state.sync !== 'device') set({ sync, error });
}

/* ---------- Gerätefreigabe ---------- */
function applyDevice(key: string, device: DeviceState) {
  if (state.key !== key) return;
  if (JSON.stringify(device) !== JSON.stringify(state.device)) set({ device });
  // Freigegeben oder Freigabe abgeschaltet: weiter mit den Daten.
  if (state.sync === 'device' && (!device.on || device.me === 'ok')) { localStorage.removeItem(`kt.locked.${ns()}`); set({ sync: 'idle' }); void sync(); }
}
const myName = () => {
  const m = state.docs[state.me]?.data;
  return m?.type === 'member' ? m.name : read<string>(`kt.name.${ns()}`, '');
};
let asking = false;
export async function refreshDevice(): Promise<void> {
  const key = state.key;
  if (!key || asking || !navigator.onLine) return;
  asking = true;
  try {
    let d = await call(key);
    // Wer schon einen Namen hat, fragt ohne weiteren Schritt an.
    if (d.on && d.me === 'new' && state.key === key && myName()) d = await call(key, { a: 'join', n: myName() });
    applyDevice(key, d);
  } catch { /* nächster Versuch folgt */ } finally { asking = false; }
}
export async function join(name: string) {
  const key = state.key;
  const d = await call(key, { a: 'join', n: name });
  localStorage.setItem(`kt.name.${ns()}`, JSON.stringify(name));
  applyDevice(key, d);
}
export async function enableDevices(name: string) { const key = state.key; applyDevice(key, await call(key, { a: 'enable', n: name })); }
export async function decide(id: string, a: 'approve' | 'block') { const key = state.key; applyDevice(key, await call(key, { a, t: id })); }
/** Der Name aus der Beitrittsanfrage gilt auch in der Reise, damit niemand zweimal gefragt wird. */
function adoptName() {
  const name = read<string>(`kt.name.${ns()}`, '');
  if (!name || state.me) return;
  const same = list(state.docs, 'member').find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (same) { setMe(same.id); return; }
  const id = newId('mb');
  put(id, { type: 'member', name });
  setMe(id);
}

let running = false;
let again = false;
export async function sync(): Promise<void> {
  if (!state.key) return;
  if (running) { again = true; return; }
  if (!navigator.onLine) { passing('offline'); return; }
  running = true;
  const key = state.key;
  passing('syncing');
  try {
    const changes = pending(state.docs);
    let failed = '';
    let remote: Remote[] = [];
    try {
      for (let i = 0; i === 0 || i < changes.length; i += 200) remote = await rpc(changes.slice(i, i + 200));
    } catch (e) {
      if (!(e instanceof RpcError)) throw e;
      if (e.message.includes('unknown trip')) { if (state.key === key) set({ sync: 'badkey' }); return; }
      if (e.message.includes('device required')) { if (state.key === key) { lock(); void refreshDevice(); } return; }
      // Ein einzelner fehlerhafter Eintrag darf die anderen nicht blockieren.
      for (const c of changes) {
        try { await rpc([c]); } catch (e2) { if (!(e2 instanceof RpcError)) throw e2; failed = e2.message; }
      }
      remote = await rpc([]);
    }
    if (state.key !== key) return;
    localStorage.removeItem(`kt.locked.${ns()}`);
    save(mergeRemote(state.docs, remote));
    adoptName();
    const last = Date.now();
    try { localStorage.setItem(`kt.last.${ns()}`, String(last)); } catch { /* nur Anzeige */ }
    set({ sync: failed ? 'error' : 'idle', last, error: failed });
    if (!state.device) void refreshDevice();
  } catch (e) {
    if (state.key === key) passing(navigator.onLine ? 'error' : 'offline', e instanceof Error ? e.message : String(e));
  } finally {
    running = false;
    if (again) { again = false; void sync(); }
  }
}

export function start() {
  const key = extractKey(location.hash) || localStorage.getItem(KEY) || '';
  if (key) openTrip(key);
  addEventListener('hashchange', () => { const k = extractKey(location.hash); if (k && k !== state.key) openTrip(k); });
  addEventListener('online', () => void sync());
  addEventListener('offline', () => passing('offline'));
  addEventListener('storage', (e) => { if (state.key && e.key === `kt.docs.${ns()}`) set({ docs: mergeLocal(state.docs, read<Docs>(e.key, {})) }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync(); });
  setInterval(() => { if (!document.hidden) void sync(); }, 30000);
  // Freigabe: wartende Geräte und offene Anfragen sollen rasch weiterkommen.
  setInterval(() => { if (!document.hidden && (state.sync === 'device' || state.device?.on)) void refreshDevice(); }, 5000);
  void navigator.storage?.persist?.();
}

export function list<T extends Data['type']>(docs: Docs, type: T): WithId<OfType<T>>[] {
  const out: WithId<OfType<T>>[] = [];
  for (const [id, r] of Object.entries(docs))
    if (r.data.type === type && !r.data.deleted) out.push({ ...(r.data as OfType<T>), id });
  return out;
}
export const cfg = (docs: Docs): Cfg => {
  const c = docs.cfg?.data;
  return c?.type === 'cfg' ? c : { type: 'cfg', title: 'Kanada-Reise', tz: DEFAULT_TZ };
};
