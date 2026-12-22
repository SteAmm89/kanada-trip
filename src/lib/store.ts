import { useSyncExternalStore } from 'react';
import { DEFAULT_TZ, SUPABASE_KEY, SUPABASE_URL } from '../config';
import { accessToken, signOut } from './auth';
import { edit, mergeLocal, mergeRemote, pending } from './merge';
import type { Cfg, Data, Docs, OfType, Remote, WithId } from './types';

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'badkey' | 'login' | 'nomember';
export type State = { key: string; me: string; docs: Docs; sync: SyncStatus; last: number; error: string; storageFull: boolean; login: boolean };

const KEY = 'kt.key';
const KEY_RE = /^[A-Za-z0-9_-]{20,200}$/;
const MAX_BYTES = 15000; // Server erlaubt 20000 pro Eintrag

const ns = () => state.key.slice(-10);
const read = <T,>(k: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return fallback; }
};

let state: State = { key: '', me: '', docs: {}, sync: 'idle', last: 0, error: '', storageFull: false, login: false };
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
  state = { ...state, key };
  set({ docs: read<Docs>(`kt.docs.${ns()}`, {}), me: read(`kt.me.${ns()}`, ''), last: read(`kt.last.${ns()}`, 0), sync: 'idle', error: '' });
  // Schlüssel bleibt in der URL, damit das iPhone-Homescreen-Icon ihn übernimmt.
  if (extractKey(location.hash) !== key) history.replaceState(history.state, '', `#k=${key}`);
  void sync();
}

export function leaveTrip() {
  void signOut();
  for (const k of ['docs', 'me', 'last']) localStorage.removeItem(`kt.${k}.${ns()}`);
  localStorage.removeItem(KEY);
  history.replaceState(null, '', location.pathname);
  set({ key: '', me: '', docs: {}, last: 0, sync: 'idle', login: false });
}

export const openLogin = () => set({ login: true });
export const closeLogin = () => set({ login: false });
export function signedIn() { set({ login: false, sync: 'idle' }); void sync(); }
export async function logout() { await signOut(); set({}); void sync(); }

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
async function rpc(changes: Remote[], rejected?: string): Promise<Remote[]> {
  const token = await accessToken(rejected);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/trip_sync`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ k: state.key, changes }),
    signal: AbortSignal.timeout(20000),
  });
  // Token abgelaufen oder widerrufen: einmal erneuern.
  if (res.status === 401 && token && !rejected) return rpc(changes, token);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    // 5xx und 429 sind vorübergehend, 4xx liegt an den Daten oder am Schlüssel.
    if (res.status >= 500 || res.status === 429) throw new Error(`Server nicht bereit (${res.status})`);
    throw new RpcError(res.status === 401 && token ? 'login required' : body.message ?? `Fehler ${res.status}`);
  }
  return (await res.json()) as Remote[];
}

/**
 * Vorübergehender Zustand. Er verdrängt den Anmeldeschirm nicht: Wer den Code in der Mail-App holt
 * oder kurz kein Netz hat, soll die Eingabe nicht verlieren.
 */
function passing(sync: 'syncing' | 'offline' | 'error', error = '') {
  const gate = !state.last && (state.sync === 'login' || state.sync === 'nomember');
  if (!gate) set({ sync, error });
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
      if (e.message.includes('login required')) { if (state.key === key) set({ sync: 'login' }); return; }
      if (e.message.includes('not a member')) { if (state.key === key) set({ sync: 'nomember' }); return; }
      // Ein einzelner fehlerhafter Eintrag darf die anderen nicht blockieren.
      for (const c of changes) {
        try { await rpc([c]); } catch (e2) { if (!(e2 instanceof RpcError)) throw e2; failed = e2.message; }
      }
      remote = await rpc([]);
    }
    if (state.key !== key) return;
    save(mergeRemote(state.docs, remote));
    const last = Date.now();
    try { localStorage.setItem(`kt.last.${ns()}`, String(last)); } catch { /* nur Anzeige */ }
    set({ sync: failed ? 'error' : 'idle', last, error: failed });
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
