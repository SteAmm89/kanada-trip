import { ChevronLeft, Footprints, Car, TramFront, ThumbsDown, ThumbsUp, X, LoaderCircle, Search } from 'lucide-react';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { directions, hasPlace, hasPos, searchPlace, type Hit } from './lib/maps';
import { list, put, useStore } from './lib/store';
import type { Place } from './lib/types';

/* ---------- Navigation und globale Dialoge ---------- */
export type SheetState =
  | { kind: 'event'; id?: string; draft?: Partial<import('./lib/types').Ev> }
  | { kind: 'detail'; id: string }
  | { kind: 'move'; id: string }
  | { kind: 'booking'; id?: string }
  | { kind: 'idea' };
export type Toast = { text: string; action?: string; run?: () => void };
type App = { nav: (v: string) => void; back: () => void; open: (s: SheetState | null) => void; toast: (t: Toast) => void };
export const AppCtx = createContext<App>(null!);
export const useApp = () => use(AppCtx);

export function useNow(ms: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const t = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [ms]);
  return now;
}

export function Page({ title, sub, back, action, children }: { title: string; sub?: ReactNode; back?: boolean; action?: ReactNode; children: ReactNode }) {
  const app = useApp();
  return (
    <main className="page">
      <header className="head">
        {back && <button className="icon-btn" aria-label="Zurück" onClick={app.back}><ChevronLeft /></button>}
        <div className="grow"><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
        {action}
      </header>
      {children}
    </main>
  );
}

export function Sheet({ title, onClose, children, form }: { title: string; onClose: () => void; children: ReactNode; form?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    // Formulare schliessen nicht beim Tippen daneben, damit keine Eingaben verloren gehen.
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}
      onClick={(e) => { if (!form && e.target === e.currentTarget) onClose(); }}>
      <div className="sheet-in">
        <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" aria-label="Schliessen" onClick={onClose}><X /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small className="muted">{hint}</small>}</label>
);
export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>{children}</button>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

/* ---------- Bausteine ---------- */
export function Routes({ place, city }: { place?: Place; city?: string }) {
  if (!hasPlace(place)) return null;
  const a = (mode: 'walking' | 'driving' | 'transit', label: string, icon: ReactNode) => (
    <a className="btn soft" href={directions(place!, mode, city)} target="_blank" rel="noopener">{icon}{label}</a>
  );
  return (
    <div className="routes" role="group" aria-label="Route in Google Maps">
      {a('walking', 'Zu Fuss', <Footprints size={18} />)}{a('driving', 'Auto', <Car size={18} />)}{a('transit', 'ÖV', <TramFront size={18} />)}
    </div>
  );
}

export function useVotes(target: string) {
  const { docs, me } = useStore();
  const votes = list(docs, 'vote').filter((v) => v.target === target && v.v);
  const names = new Map(list(docs, 'member').map((m) => [m.id, m.name]));
  return { votes, names, mine: votes.find((v) => v.member === me)?.v ?? 0, me };
}
export function Votes({ target, names: showNames }: { target: string; names?: boolean }) {
  const { votes, names, mine, me } = useVotes(target);
  const cast = (v: number) => put(`vt_${target}_${me}`, { type: 'vote', target, member: me, v: mine === v ? 0 : v });
  const who = (v: number) => votes.filter((x) => x.v === v).map((x) => names.get(x.member) ?? '?');
  const b = (v: number, icon: ReactNode, label: string) => (
    <button type="button" className={`vote${mine === v ? ' on' : ''}`} aria-pressed={mine === v} aria-label={`${label}, ${who(v).length} Stimmen`} onClick={() => cast(v)}>
      {icon}<b>{who(v).length}</b>
    </button>
  );
  return (
    <div>
      <div className="votes">{b(1, <ThumbsUp size={18} />, 'Dafür')}{b(-1, <ThumbsDown size={18} />, 'Dagegen')}</div>
      {showNames && votes.length > 0 && <p className="muted small">{[who(1).length && `Dafür: ${who(1).join(', ')}`, who(-1).length && `Dagegen: ${who(-1).join(', ')}`].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}

export function PlaceSearch({ query, near, onPick }: { query: string; near?: { lat: number; lng: number }; onPick: (h: Hit) => void }) {
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<Hit[]>();
  const [err, setErr] = useState('');
  const go = async () => {
    if (!query.trim()) { setErr('Bitte zuerst Name oder Adresse eingeben.'); return; }
    setBusy(true); setErr(''); setHits(undefined);
    try { setHits(await searchPlace(query.trim(), near)); }
    catch { setErr(navigator.onLine ? 'Die Suche antwortet gerade nicht. Bitte später nochmals versuchen.' : 'Die Ortssuche braucht Internet.'); }
    setBusy(false);
  };
  return (
    <div>
      <button type="button" className="btn soft wide" onClick={() => void go()} disabled={busy}>{busy ? <LoaderCircle className="spin" size={18} /> : <Search size={18} />}Ort suchen</button>
      <div aria-live="polite">
        {err && <p className="error">{err}</p>}
        {hits?.length === 0 && <p className="muted small">Nichts gefunden. Versuche es mit Strasse und Ort.</p>}
      </div>
      {!!hits?.length && <ul className="hits">{hits.map((h) => (
        <li key={`${h.lat},${h.lng}`}><button type="button" onClick={() => { onPick(h); setHits(undefined); }}><b>{h.name}</b><small>{h.address}</small></button></li>
      ))}</ul>}
    </div>
  );
}
export function PlaceFields({ value, onChange, near, city }: { value: Place; onChange: (p: Place) => void; near?: { lat: number; lng: number }; city?: string }) {
  const q = [value.address || value.name, !value.address && city].filter(Boolean).join(', ');
  return (
    <fieldset>
      <legend>Ort</legend>
      <Field label="Name"><input value={value.name ?? ''} maxLength={150} onChange={(e) => onChange({ ...value, name: e.target.value })} placeholder="z. B. Restaurant oder Hotel" /></Field>
      <Field label="Adresse"><input value={value.address ?? ''} maxLength={300} autoComplete="off" onChange={(e) => onChange({ name: value.name, address: e.target.value })} /></Field>
      <PlaceSearch query={value.name || value.address ? q : ''} near={near} onPick={(h) => onChange({ name: value.name || h.name, address: h.address, lat: h.lat, lng: h.lng })} />
      <p className="muted small">{hasPos(value) ? (value.approx ? '📍 Auf der Karte (ungefähr)' : '📍 Auf der Karte') : 'Noch ohne Kartenposition. «Ort suchen» setzt sie.'}</p>
    </fieldset>
  );
}

export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
