import { BedDouble, CalendarPlus, ChevronRight, CloudSnow, ExternalLink, Luggage, Phone, Plus, RefreshCw, Settings, Share2, Siren, Trash2, Users, WalletCards } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { KINDS, PACK_CATS } from '../data/catalog';
import { lodgingOn, stageOn } from '../lib/agenda';
import { hasPlace, safeUrl } from '../lib/maps';
import { useRate, useWeather, wmo } from '../lib/remote';
import { balances, money, parseAmount, settle, type Transfer } from '../lib/split';
import { session } from '../lib/auth';
import { cfg, extractKey, leaveTrip, list, logout, newId, openLogin, openTrip, put, remove, setMe, shareLink, sync, useStore } from '../lib/store';
import { fmtShort, fmtWeekday, localParts } from '../lib/time';
import { pending } from '../lib/merge';
import type { Expense, Stage, WithId } from '../lib/types';
import { useTrip } from '../forms';
import { Chip, copy, Empty, Field, Page, PlaceSearch, Routes, Sheet, useApp } from '../ui';
import { useIcsExport } from './Plan';

const useMembers = () => list(useStore().docs, 'member').sort((a, b) => a.name.localeCompare(b.name, 'de'));

export function SyncLine() {
  const { sync: s, last, docs, error, storageFull } = useStore();
  const n = pending(docs).length;
  const open = n ? ` · ${n} ${n === 1 ? 'Änderung wartet' : 'Änderungen warten'}` : '';
  const at = last ? `Stand ${new Date(last).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })}` : '';
  return (
    <>
      <p className="sync"><span className={`dot ${s}`} />{{ idle: `Synchronisiert · ${at}`, syncing: 'Synchronisiert …', offline: `Offline${at && ` · ${at}`}`, error: `Keine Verbindung zum Server${error && ` (${error})`}`, badkey: 'Einladungslink ungültig', login: 'Anmeldung nötig', nomember: 'Mailadresse nicht freigegeben' }[s]}{open}
        <button className="icon-btn" aria-label="Jetzt synchronisieren" onClick={() => void sync()}><RefreshCw size={18} /></button></p>
      {storageFull && <p className="error">Der Speicher dieses Handys ist voll. Änderungen sind nur bis zum Schliessen sicher.</p>}
    </>
  );
}

export function More() {
  const app = useApp();
  const ics = useIcsExport();
  const row = (icon: ReactNode, label: string, sub: string, go: () => void) => (
    <button className="row" onClick={go}><span className="ico">{icon}</span><span className="grow"><b>{label}</b><small>{sub}</small></span><ChevronRight size={18} className="muted" aria-hidden /></button>
  );
  return (
    <Page title="Mehr">
      <div className="list">
        {row(<Siren className="red" />, 'Notfall', '911, 811, EDA, Adresse', () => app.nav('mehr/notfall'))}
        {row(<BedDouble />, 'Buchungen', 'Unterkünfte, Flüge, Tickets', () => app.nav('mehr/buchungen'))}
        {row(<WalletCards />, 'Ausgaben', 'Wer schuldet wem', () => app.nav('mehr/ausgaben'))}
        {row(<CloudSnow />, 'Wetter & Strassen', 'Prognose, Québec 511', () => app.nav('mehr/wetter'))}
        {row(<Luggage />, 'Packliste', 'Für Schnee und Kälte', () => app.nav('mehr/packen'))}
      </div>
      <div className="list">
        {row(<Share2 />, 'Freunde einladen', 'Link ohne Konto teilen', () => app.nav('mehr/teilen'))}
        {row(<CalendarPlus />, 'In den Kalender', 'Datei .ics exportieren', () => void ics())}
        {row(<Settings />, 'Reise & Darstellung', 'Etappen, Name, Dark Mode', () => app.nav('mehr/einstellungen'))}
      </div>
      <SyncLine />
    </Page>
  );
}

/* ---------- Notfall ---------- */
export function Emergency() {
  const app = useApp();
  const { docs, bookings, tz, stages } = useTrip();
  const today = localParts(Date.now(), tz).date;
  const b = lodgingOn(bookings, today);
  const noteDoc = docs.note_notfall?.data;
  const saved = noteDoc?.type === 'note' ? noteDoc.text : '';
  const [note, setNote] = useState<string>();
  const [pos, setPos] = useState('');
  const call = (tel: string, label: string, sub: string, cls = '') => (
    <a className={`call ${cls}`} href={`tel:${tel}`}><Phone aria-hidden /><span><b>{label}</b><small>{sub}</small></span></a>
  );
  const locate = () => {
    setPos('Standort wird gesucht …');
    if (!navigator.geolocation) { setPos('Kein Standort verfügbar.'); return; }
    navigator.geolocation.getCurrentPosition((p) => setPos(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)} (±${Math.round(p.coords.accuracy)} m)`), () => setPos('Standort gerade nicht verfügbar.'), { enableHighAccuracy: true, timeout: 15000 });
  };
  return (
    <Page title="Notfall" back>
      {call('911', '911', 'Polizei, Feuerwehr, Ambulanz', 'red')}
      {call('811', '811 Info-Santé', 'Gesundheitsberatung in Québec, nicht für Notfälle')}
      {call('+41800247365', '+41 800 24 7 365', 'EDA-Helpline für Schweizerinnen und Schweizer')}
      <p className="muted small">Prüfe nach der Ankunft, ob dein Abo in Kanada telefonieren kann. Die 811 ist mit ausländischer SIM eventuell nicht erreichbar.</p>
      <section className="card">
        <p className="eyebrow">Unterkunft</p>
        {b ? <>
          <h2>{b.title}</h2>
          {b.place?.address || b.place?.name ? <p className="big">{b.place.name && <>{b.place.name}<br /></>}{b.place.address}</p> : <p className="error">Adresse fehlt noch.</p>}
          {b.phone && <a className="btn soft" href={`tel:${b.phone.replace(/[^\d+]/g, '')}`}><Phone size={18} />{b.phone}</a>}
          <Routes place={b.place} city={stageOn(stages, b.inDate ?? today)?.name} />
          <button className="btn soft wide" onClick={() => app.open({ kind: 'booking', id: b.id })}>{hasPlace(b.place) ? 'Buchung öffnen' : 'Adresse eintragen'}</button>
        </> : <button className="btn soft wide" onClick={() => app.open({ kind: 'booking' })}>Unterkunft eintragen</button>}
      </section>
      <section className="card">
        <p className="eyebrow">Mein Standort</p>
        <p className="big" aria-live="polite">{pos || 'Koordinaten zum Durchgeben'}</p>
        <button className="btn soft wide" onClick={locate}>Standort anzeigen</button>
      </section>
      <section className="card">
        <Field label="Eigene Notizen (Versicherung, Kontakte)" hint="Sichtbar für alle mit dem Einladungslink."><textarea rows={4} maxLength={3000} value={note ?? saved} onChange={(e) => setNote(e.target.value)} /></Field>
        {note !== undefined && note !== saved && <button className="btn primary wide" onClick={() => { put('note_notfall', { type: 'note', text: note }); setNote(undefined); }}>Speichern</button>}
      </section>
    </Page>
  );
}

/* ---------- Buchungen ---------- */
export function Bookings() {
  const app = useApp();
  const { bookings, stages } = useTrip();
  const sorted = [...bookings].sort((a, b) => (a.inDate ?? '9').localeCompare(b.inDate ?? '9'));
  return (
    <Page title="Buchungen" back action={<button className="icon-btn" aria-label="Buchung hinzufügen" onClick={() => app.open({ kind: 'booking' })}><Plus /></button>}>
      {sorted.map((b) => {
        const url = safeUrl(b.url);
        return (
          <article key={b.id} className="card">
            <button className="link-title" onClick={() => app.open({ kind: 'booking', id: b.id })}>{(KINDS[b.kind] ?? KINDS.sonstiges).icon} {b.title}</button>
            <p>{b.inDate ? <>{fmtWeekday(b.inDate)} {fmtShort(b.inDate)}{b.inTime && ` ab ${b.inTime}`}</> : 'Datum offen'}{b.outDate && <> bis {fmtWeekday(b.outDate)} {fmtShort(b.outDate)}{b.outTime && ` ${b.outTime}`}</>}</p>
            <p className={hasPlace(b.place) ? '' : 'warn'}>{hasPlace(b.place) ? [b.place?.name, b.place?.address].filter(Boolean).join(', ') : 'Adresse fehlt noch'}</p>
            {b.ref && <p className="small">Buchungsnummer: <b className="sel">{b.ref}</b></p>}
            {b.note && <p className="muted small pre">{b.note}</p>}
            <Routes place={b.place} city={stageOn(stages, b.inDate ?? '')?.name} />
            {(url || b.phone) && <div className="cols">{b.phone && <a className="btn soft" href={`tel:${b.phone.replace(/[^\d+]/g, '')}`}><Phone size={18} />Anrufen</a>}{url && <a className="btn soft" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} />Website</a>}</div>}
          </article>
        );
      })}
      {!sorted.length && <Empty>Noch keine Buchungen.</Empty>}
      <button className="btn primary wide" onClick={() => app.open({ kind: 'booking' })}><Plus size={18} />Buchung hinzufügen</button>
    </Page>
  );
}

/* ---------- Ausgaben ---------- */
function ExpenseForm({ old, onClose }: { old?: WithId<Expense>; onClose: () => void }) {
  const app = useApp();
  const { me } = useStore();
  const members = useMembers();
  const { tz } = useTrip();
  const [title, setTitle] = useState(old?.title ?? '');
  const [amount, setAmount] = useState(old ? (old.cents / 100).toFixed(2) : '');
  const [payer, setPayer] = useState(old?.payer ?? me);
  const [parts, setParts] = useState<string[]>(old?.parts ?? members.map((m) => m.id));
  const [date, setDate] = useState(old?.date ?? localParts(Date.now(), tz).date);
  const [err, setErr] = useState('');
  const cents = parseAmount(amount);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setErr('Wofür war die Ausgabe?'); return; }
    if (!cents) { setErr('Bitte einen gültigen Betrag eingeben, z. B. 42.50.'); return; }
    if (!parts.length) { setErr('Wähle mindestens eine Person.'); return; }
    put(old?.id ?? newId('ex'), { type: 'expense', title: title.trim(), cents, payer, parts, date, settle: old?.settle });
    onClose();
  };
  return (
    <Sheet form title={old ? 'Ausgabe ändern' : 'Neue Ausgabe'} onClose={onClose}>
      <form className="stack" onSubmit={save} noValidate>
        <Field label="Wofür?"><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Betrag in CAD"><input inputMode="decimal" value={amount} maxLength={14} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></Field>
        <Field label="Bezahlt von"><select value={payer} onChange={(e) => setPayer(e.target.value)}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <div className="field"><span>Geteilt durch</span><div className="chips wrap">{members.map((m) => <Chip key={m.id} on={parts.includes(m.id)} onClick={() => setParts((p) => (p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id]))}>{m.name}</Chip>)}</div></div>
        {cents && parts.length > 0 && <p className="muted small">{money(Math.round(cents / parts.length))} CAD pro Person</p>}
        <Field label="Datum"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide">Speichern</button>
        {old && <button type="button" className="btn danger wide" onClick={() => { const undo = remove(old.id); onClose(); app.toast({ text: 'Ausgabe gelöscht', action: 'Rückgängig', run: undo }); }}><Trash2 size={18} />Löschen</button>}
      </form>
    </Sheet>
  );
}
export function Expenses() {
  const app = useApp();
  const { docs } = useStore();
  const { tz } = useTrip();
  const members = useMembers();
  const fx = useRate();
  const [edit, setEdit] = useState<WithId<Expense> | 'new'>();
  const all = list(docs, 'expense').sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? 'Unbekannt';
  const total = all.filter((e) => !e.settle).reduce((s, e) => s + e.cents, 0);
  const transfers = settle(balances(all));
  const chf = (c: number) => (fx.data ? ` ≈ ${money(c * fx.data.rate)} CHF` : '');
  const pay = (t: Transfer) => {
    const id = newId('ex');
    put(id, { type: 'expense', settle: true, title: 'Rückzahlung', cents: t.cents, payer: t.from, parts: [t.to], date: localParts(Date.now(), tz).date });
    app.toast({ text: 'Als bezahlt erfasst', action: 'Rückgängig', run: () => { remove(id); } });
  };
  return (
    <Page title="Ausgaben" back action={<button className="icon-btn" aria-label="Ausgabe hinzufügen" onClick={() => setEdit('new')}><Plus /></button>}>
      <section className="card"><p className="eyebrow">Total</p><p className="count">{money(total)} CAD</p><p>{fx.data ? `≈ ${money(total * fx.data.rate)} CHF` : 'CHF-Kurs noch nicht geladen'}</p>
        <p className="muted small">{fx.data ? `1 CAD = ${fx.data.rate.toFixed(4)} CHF, Kurs vom ${fmtShort(fx.data.date)} (Frankfurter)` : fx.error ? 'Der Kurs wird geladen, sobald du online bist.' : ''}</p></section>
      <h2>Wer schuldet wem</h2>
      {transfers.length ? <div className="list">{transfers.map((t) => (
        <div className="row" key={t.from + t.to}><span className="grow"><b>{name(t.from)} → {name(t.to)}</b><small>{money(t.cents)} CAD{chf(t.cents)}</small></span><button className="btn soft" onClick={() => pay(t)}>Bezahlt</button></div>
      ))}</div> : <Empty>Alles ausgeglichen.</Empty>}
      <h2>Alle Ausgaben</h2>
      {all.length ? <div className="list">{all.map((e) => (
        <button className="row" key={e.id} onClick={() => setEdit(e)}><span className="grow"><b>{e.settle ? '↩︎ ' : ''}{e.title}</b><small>{fmtShort(e.date)} · {name(e.payer)}{e.settle ? ` an ${e.parts.map(name).join(', ')}` : ` für ${e.parts.length === members.length ? 'alle' : e.parts.map(name).join(', ')}`}</small></span><span className="right"><b>{money(e.cents)}</b><small>CAD</small></span></button>
      ))}</div> : <Empty>Noch keine Ausgaben.</Empty>}
      <button className="btn primary wide" onClick={() => setEdit('new')}><Plus size={18} />Ausgabe hinzufügen</button>
      {edit && <ExpenseForm old={edit === 'new' ? undefined : edit} onClose={() => setEdit(undefined)} />}
    </Page>
  );
}

/* ---------- Wetter ---------- */
function StageWeather({ s, tz }: { s: Stage; tz: string }) {
  const w = useWeather(s, tz);
  const today = localParts(Date.now(), tz).date;
  const d = w.data?.daily;
  const rows = d?.time.map((t, i) => ({ t, i })).filter(({ t }) => t >= today).filter(({ t }) => t >= s.from && t <= s.to) ?? [];
  return (
    <section className="card">
      <h2>{s.name}</h2>
      <p className="muted small">{fmtShort(s.from)} bis {fmtShort(s.to)}{w.at && ` · Stand ${new Date(w.at).toLocaleString('de-CH', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}`}{w.error && ' · Aktualisierung nicht möglich'}</p>
      {w.data && <p>{wmo(w.data.current.weather_code)[0]} Jetzt {Math.round(w.data.current.temperature_2m)}°, gefühlt {Math.round(w.data.current.apparent_temperature)}°, Wind {Math.round(w.data.current.wind_speed_10m)} km/h</p>}
      {d && rows.map(({ t, i }) => (
        <div className="wx-row" key={t}><span><b>{fmtWeekday(t)}</b> {fmtShort(t)}</span><span role="img" aria-label={wmo(d.weather_code[i])[1]}>{wmo(d.weather_code[i])[0]}</span><b>{Math.round(d.temperature_2m_max[i])}° / {Math.round(d.temperature_2m_min[i])}°</b><small>{(d.snowfall_sum[i] ?? 0) > 0 ? `${d.snowfall_sum[i]} cm Schnee` : `${d.precipitation_probability_max[i] ?? '–'} % Niederschlag`}</small></div>
      ))}
      {d && !rows.length && <p className="muted small">Für diese Tage gibt es noch keine Prognose.</p>}
      {!d && <p className="muted small">{w.error ? 'Wetter gerade nicht verfügbar.' : 'Wird geladen …'}</p>}
    </section>
  );
}
export function WeatherPage() {
  const { stages, tz } = useTrip();
  return (
    <Page title="Wetter & Strassen" back>
      <a className="btn primary wide" href="https://www.quebec511.info/en/" target="_blank" rel="noopener"><ExternalLink size={18} />Québec 511: Strassenlage</a>
      <a className="btn soft wide" href="https://weather.gc.ca/" target="_blank" rel="noopener"><ExternalLink size={18} />Offizielle Wetterwarnungen Kanada</a>
      {stages.map((s) => <StageWeather key={s.id} s={s} tz={tz} />)}
      <p className="muted small">Wetterdaten: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)</p>
    </Page>
  );
}

/* ---------- Packliste ---------- */
export function Packing() {
  const app = useApp();
  const { docs, me } = useStore();
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState('Sonstiges');
  const [edit, setEdit] = useState(false);
  const items = list(docs, 'pack');
  const cd = docs[`pc_${me}`]?.data;
  const done = cd?.type === 'packcheck' ? cd.done : {};
  const n = items.filter((i) => done[i.id]).length;
  const cats = [...new Set([...PACK_CATS, ...items.map((i) => i.cat)])];
  const toggle = (id: string) => put(`pc_${me}`, { type: 'packcheck', member: me, done: { ...done, [id]: !done[id] } });
  return (
    <Page title="Packliste" back sub={`${n} von ${items.length} gepackt`} action={<button className="text-btn" onClick={() => setEdit(!edit)}>{edit ? 'Fertig' : 'Bearbeiten'}</button>}>
      <progress max={items.length || 1} value={n} aria-label="Fortschritt" />
      <p className="muted small">Die Liste gilt für alle, die Häkchen sind deine eigenen.</p>
      {cats.map((c) => { const its = items.filter((i) => i.cat === c); return its.length > 0 && (
        <section key={c}><h2>{c}</h2><ul className="checks">{its.map((i) => (
          <li key={i.id}><label><input type="checkbox" checked={!!done[i.id]} onChange={() => toggle(i.id)} /><span className={done[i.id] ? 'done' : ''}>{i.title}</span></label>
            {edit && <button className="icon-btn" aria-label={`«${i.title}» löschen`} onClick={() => { const undo = remove(i.id); app.toast({ text: 'Gelöscht', action: 'Rückgängig', run: undo }); }}><Trash2 size={18} /></button>}</li>
        ))}</ul></section>); })}
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); if (title.trim()) { put(newId('pk'), { type: 'pack', title: title.trim(), cat }); setTitle(''); } }}>
        <Field label="Neuer Eintrag"><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Kategorie"><select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <button className="btn primary wide"><Plus size={18} />Hinzufügen</button>
      </form>
    </Page>
  );
}

/* ---------- Teilen ---------- */
export function Share() {
  const app = useApp();
  const members = useMembers();
  const link = shareLink();
  const doCopy = async () => app.toast({ text: (await copy(link)) ? 'Einladungslink kopiert' : 'Bitte den Link von Hand kopieren' });
  const share = async () => {
    if (!navigator.share) return doCopy();
    try { await navigator.share({ title: 'Kanada-Reise', text: 'Unser Reiseplan für Kanada:', url: link }); } catch (e) { if ((e as Error).name !== 'AbortError') await doCopy(); }
  };
  return (
    <Page title="Freunde einladen" back>
      <p>Wer diesen Link öffnet, sieht und bearbeitet den ganzen Plan. {session() ? 'Zusätzlich muss die Mailadresse freigegeben sein.' : 'Ein Konto braucht es nicht.'}</p>
      <button className="btn primary wide" onClick={() => void share()}><Share2 size={18} />Link teilen</button>
      <button className="btn soft wide" onClick={() => void doCopy()}>Link kopieren</button>
      <input readOnly value={link} aria-label="Einladungslink" onFocus={(e) => e.target.select()} />
      <p className="warn">Behandle den Link wie einen Schlüssel: nur direkt an Mitreisende senden, nie öffentlich posten.</p>
      <h2>Dabei</h2>
      <p>{members.map((m) => m.name).join(', ') || 'Noch niemand'}</p>
      <h2>Als App installieren</h2>
      <p className="muted">iPhone: Link in Safari öffnen, Teilen-Symbol, «Zum Home-Bildschirm».<br />Android: Link in Chrome öffnen, Menü ⋮, «App installieren».</p>
    </Page>
  );
}

/* ---------- Einstellungen ---------- */
function StageForm({ s, onClose }: { s?: WithId<Stage>; onClose: () => void }) {
  const app = useApp();
  const [v, setV] = useState<Partial<Stage>>(s ?? {});
  const [err, setErr] = useState('');
  const up = (p: Partial<Stage>) => setV((x) => ({ ...x, ...p }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!v.name?.trim() || !v.from || !v.to) { setErr('Name, Beginn und Ende fehlen noch.'); return; }
    if (v.to < v.from) { setErr('Das Ende liegt vor dem Beginn.'); return; }
    if (v.lat === undefined || v.lng === undefined) { setErr('Bitte den Ort suchen und auswählen (für Wetter und Karte).'); return; }
    put(s?.id ?? newId('st'), { type: 'stage', name: v.name.trim(), from: v.from, to: v.to, lat: v.lat, lng: v.lng });
    onClose();
  };
  return (
    <Sheet form title={s ? 'Etappe ändern' : 'Neue Etappe'} onClose={onClose}>
      <form className="stack" onSubmit={save} noValidate>
        <Field label="Ort"><input value={v.name ?? ''} maxLength={80} onChange={(e) => up({ name: e.target.value })} /></Field>
        <PlaceSearch query={v.name ?? ''} onPick={(h) => up({ name: v.name || h.name, lat: h.lat, lng: h.lng })} />
        <p className="muted small">{v.lat === undefined ? 'Position fehlt noch.' : `Position: ${v.lat.toFixed(3)}, ${v.lng?.toFixed(3)}. Bei neuem Ort bitte neu suchen.`}</p>
        <div className="cols"><Field label="Von"><input type="date" value={v.from ?? ''} onChange={(e) => up({ from: e.target.value })} /></Field><Field label="Bis"><input type="date" value={v.to ?? ''} onChange={(e) => up({ to: e.target.value })} /></Field></div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide">Speichern</button>
        {s && <button type="button" className="btn danger wide" onClick={() => { const undo = remove(s.id); onClose(); app.toast({ text: 'Etappe gelöscht', action: 'Rückgängig', run: undo }); }}><Trash2 size={18} />Löschen</button>}
      </form>
    </Sheet>
  );
}

export function setTheme(t: string) {
  if (t) localStorage.setItem('kt.theme', t); else localStorage.removeItem('kt.theme');
  applyTheme();
}
export function applyTheme() {
  const t = localStorage.getItem('kt.theme') ?? '';
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0f1b22' : '#edf2f4');
}
const TZS = ['America/Toronto', 'America/Halifax', 'America/Winnipeg', 'America/Edmonton', 'America/Vancouver', 'America/New_York', 'Europe/Zurich'];

export function SettingsPage() {
  const { docs, me } = useStore();
  const { stages } = useTrip();
  const c = cfg(docs);
  const members = useMembers();
  const [theme, setT] = useState(localStorage.getItem('kt.theme') ?? '');
  const [edit, setEdit] = useState<WithId<Stage> | 'new'>();
  const mine = members.find((m) => m.id === me);
  const [name, setName] = useState(mine?.name ?? '');
  const [title, setTitle] = useState(c.title);
  const wait = pending(docs).length;
  return (
    <Page title="Reise & Darstellung" back>
      <h2>Darstellung</h2>
      <div className="chips">{[['', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([k, l]) => <Chip key={k} on={theme === k} onClick={() => { setT(k); setTheme(k); }}>{l}</Chip>)}</div>
      <h2>Mein Name</h2>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (mine && name.trim()) put(me, { type: 'member', name: name.trim() }); }}><input aria-label="Mein Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /><button className="btn soft" disabled={!name.trim() || name.trim() === mine?.name}>Speichern</button></form>
      <button className="text-btn" onClick={() => setMe('')}><Users size={16} /> Ich bin jemand anderes</button>
      <h2>Reise</h2>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); if (title.trim()) put('cfg', { ...c, title: title.trim() }); }}><input aria-label="Name der Reise" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} /><button className="btn soft" disabled={!title.trim() || title.trim() === c.title}>Speichern</button></form>
      <Field label="Zeitzone der Reise"><select value={c.tz} onChange={(e) => put('cfg', { ...c, tz: e.target.value })}>{[...new Set([c.tz, ...TZS])].map((t) => <option key={t}>{t}</option>)}</select></Field>
      <h2>Etappen</h2>
      <div className="list">{stages.map((s) => <button className="row" key={s.id} onClick={() => setEdit(s)}><span className="grow"><b>{s.name}</b><small>{fmtShort(s.from)} bis {fmtShort(s.to)}</small></span><ChevronRight size={18} className="muted" aria-hidden /></button>)}</div>
      <button className="btn soft wide" onClick={() => setEdit('new')}><Plus size={18} />Etappe hinzufügen</button>
      <h2>Anmeldung</h2>
      {session()
        ? <><p>Angemeldet als {session()?.email}</p><button className="btn soft wide" onClick={() => void logout()}>Abmelden</button></>
        : <button className="btn soft wide" onClick={openLogin}>Mit Mail-Code anmelden</button>}
      <h2>Dieses Gerät</h2>
      <button className="btn danger wide" onClick={() => { if (confirm(`Reise von diesem Gerät entfernen? Du brauchst danach wieder den Einladungslink.${wait ? ` Achtung: ${wait} noch nicht synchronisierte Änderungen gehen verloren.` : ''}`)) leaveTrip(); }}>Reise von diesem Gerät entfernen</button>
      {edit && <StageForm s={edit === 'new' ? undefined : edit} onClose={() => setEdit(undefined)} />}
    </Page>
  );
}

/* ---------- Einstieg ---------- */
export function Welcome() {
  const { key, sync: s } = useStore();
  const [t, setT] = useState('');
  const [err, setErr] = useState('');
  if (key && s !== 'badkey') return (
    <main className="gate"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="88" /><h1>Kanada-Reise</h1>
      {s === 'syncing' || s === 'idle' ? <p>Plan wird geladen …</p> : <><p>{s === 'offline' ? 'Für das erste Laden brauchst du kurz Internet.' : 'Der Server antwortet gerade nicht.'}</p><button className="btn primary wide" onClick={() => void sync()}>Nochmals versuchen</button></>}
    </main>
  );
  return (
    <main className="gate"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="88" /><h1>Kanada-Reise</h1>
      <p>{s === 'badkey' ? 'Dieser Einladungslink ist ungültig. Bitte nochmals vollständig kopieren.' : 'Öffne den Einladungslink oder füge ihn hier ein.'}</p>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); const k = extractKey(t); if (k) openTrip(k); else setErr('Das ist kein gültiger Einladungslink. Er enthält #k=…'); }}>
        <Field label="Einladungslink"><input value={t} autoComplete="off" autoCapitalize="none" onChange={(e) => setT(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide">Reise öffnen</button>
      </form>
    </main>
  );
}
export function WhoAreYou() {
  const members = useMembers();
  const [name, setName] = useState('');
  const same = members.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <main className="gate"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="88" /><h1>Wer bist du?</h1><p>Damit alle sehen, wer abstimmt und bezahlt.</p>
      {members.length > 0 && <div className="stack">{members.map((m) => <button key={m.id} className="btn soft wide" onClick={() => setMe(m.id)}>{m.name}</button>)}</div>}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (same) setMe(same.id); else if (name.trim()) { const id = newId('mb'); put(id, { type: 'member', name: name.trim() }); setMe(id); } }}>
        <Field label={members.length ? 'Oder neuer Name' : 'Dein Name'}><input value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} /></Field>
        <button className="btn primary wide" disabled={!name.trim()}>Los geht’s</button>
      </form>
    </main>
  );
}
