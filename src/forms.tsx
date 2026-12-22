import { CalendarDays, Clock, DoorOpen, ExternalLink, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CATS, KINDS, TAGS, iconFor } from './data/catalog';
import { agenda, stageOn, tripDays } from './lib/agenda';
import { hasPlace, safeUrl } from './lib/maps';
import { cfg, list, newId, put, remove, useStore } from './lib/store';
import { addDays, fmtLong, fmtShort, fmtWeekday, localParts } from './lib/time';
import type { Booking, Ev, Place } from './lib/types';
import { Chip, Field, PlaceFields, Routes, Sheet, useApp, Votes } from './ui';

const TOO_BIG = 'Der Eintrag ist zu lang zum Speichern. Bitte Text kürzen.';
const clean = (p: Place): Place | undefined => (hasPlace(p) ? p : undefined);

export function useTrip() {
  const { docs } = useStore();
  const c = cfg(docs);
  const stages = list(docs, 'stage').sort((a, b) => a.from.localeCompare(b.from));
  const events = list(docs, 'event');
  const bookings = list(docs, 'booking');
  const items = agenda(events, bookings);
  return { docs, title: c.title, tz: c.tz, stages, events, bookings, items, days: tripDays(stages, items) };
}

export function EventForm({ id, draft }: { id?: string; draft?: Partial<Ev> }) {
  const app = useApp();
  const { events, stages, tz } = useTrip();
  const old = events.find((e) => e.id === id);
  const [v, setV] = useState<Partial<Ev>>(() => ({ cat: 'aktivitaet', date: localParts(Date.now(), tz).date, ...draft, ...old }));
  const [err, setErr] = useState('');
  const up = (p: Partial<Ev>) => setV((x) => ({ ...x, ...p }));
  const stage = stageOn(stages, v.date ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    const title = v.title?.trim();
    if (!title || !v.date) { setErr('Titel und Datum fehlen noch.'); return; }
    if (v.end && !v.start) { setErr('Zum Ende fehlt der Beginn.'); return; }
    const data: Ev = {
      type: 'event', title, date: v.date, start: v.start || undefined, end: v.end || undefined, doors: v.doors || undefined,
      cat: v.cat ?? 'anderes', place: clean(v.place ?? {}), note: v.note?.trim() || undefined, ideaId: v.ideaId, url: safeUrl(v.url),
    };
    if (!put(id ?? newId('ev'), data)) { setErr(TOO_BIG); return; }
    app.open(null);
    app.toast({ text: old ? 'Termin gespeichert' : 'Termin hinzugefügt' });
  };
  return (
    <Sheet form title={old ? 'Termin ändern' : 'Neuer Termin'} onClose={() => app.open(null)}>
      <form onSubmit={save} className="stack" noValidate>
        <Field label="Titel"><input required value={v.title ?? ''} maxLength={150} onChange={(e) => up({ title: e.target.value })} /></Field>
        <div className="chips wrap" role="group" aria-label="Art">{Object.entries(CATS).map(([k, c]) => <Chip key={k} on={v.cat === k} onClick={() => up({ cat: k })}>{c.icon} {c.label}</Chip>)}</div>
        <Field label="Datum"><input type="date" required value={v.date ?? ''} onChange={(e) => up({ date: e.target.value })} /></Field>
        <div className="cols">
          <Field label="Beginn"><input type="time" value={v.start ?? ''} onChange={(e) => up({ start: e.target.value })} /></Field>
          <Field label="Ende"><input type="time" value={v.end ?? ''} onChange={(e) => up({ end: e.target.value })} /></Field>
        </div>
        <Field label="Türöffnung / Treffpunkt" hint="Ortszeit am Reiseziel. Leer lassen, solange die Zeit offen ist."><input type="time" value={v.doors ?? ''} onChange={(e) => up({ doors: e.target.value })} /></Field>
        <PlaceFields value={v.place ?? {}} onChange={(place) => up({ place })} near={stage} city={stage?.name} />
        <Field label="Notiz"><textarea rows={3} maxLength={3000} value={v.note ?? ''} onChange={(e) => up({ note: e.target.value })} /></Field>
        <Field label="Link"><input type="url" inputMode="url" maxLength={500} value={v.url ?? ''} onChange={(e) => up({ url: e.target.value })} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide">Speichern</button>
      </form>
    </Sheet>
  );
}

export function EventDetail({ id }: { id: string }) {
  const app = useApp();
  const { events, stages } = useTrip();
  const e = events.find((x) => x.id === id);
  if (!e) return <Sheet title="Termin" onClose={() => app.open(null)}><p>Dieser Termin wurde gelöscht.</p></Sheet>;
  const url = safeUrl(e.url);
  const del = () => { const undo = remove(id); app.open(null); app.toast({ text: 'Termin gelöscht', action: 'Rückgängig', run: undo }); };
  return (
    <Sheet title={`${iconFor(e.cat)} ${e.title}`} onClose={() => app.open(null)}>
      <div className="stack">
        <dl className="facts">
          <div><dt><CalendarDays size={18} aria-label="Datum" /></dt><dd>{fmtLong(e.date)}</dd></div>
          <div><dt><Clock size={18} aria-label="Zeit" /></dt><dd>{e.start ? `${e.start}${e.end ? ` bis ${e.end}` : ''}` : 'Zeit offen'}</dd></div>
          {e.doors && <div><dt><DoorOpen size={18} aria-label="Türöffnung oder Treffpunkt" /></dt><dd>Türöffnung/Treffpunkt {e.doors}</dd></div>}
          <div><dt><MapPin size={18} aria-label="Ort" /></dt><dd>{hasPlace(e.place) ? <>{e.place?.name}{e.place?.address && <><br /><span className="muted">{e.place.address}</span></>}</> : 'Ort offen'}</dd></div>
        </dl>
        {e.note && <p className="pre">{e.note}</p>}
        {url && <a className="btn soft" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} />Website</a>}
        <Routes place={e.place} city={stageOn(stages, e.date)?.name} />
        <Votes target={e.ideaId ?? id} names />
        <div className="cols">
          <button className="btn soft" onClick={() => app.open({ kind: 'event', id })}><Pencil size={18} />Ändern</button>
          <button className="btn soft" onClick={() => app.open({ kind: 'move', id })}><CalendarDays size={18} />Verschieben</button>
        </div>
        <button className="btn danger wide" onClick={del}><Trash2 size={18} />Löschen</button>
      </div>
    </Sheet>
  );
}

export function MoveSheet({ id }: { id: string }) {
  const app = useApp();
  const { events, days } = useTrip();
  const e = events.find((x) => x.id === id);
  const [start, setStart] = useState(e?.start ?? '');
  if (!e) return null;
  const { id: _, ...data } = e;
  const move = (date: string) => {
    // Dauer beibehalten, wenn sich der Beginn ändert.
    const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    let end = start ? data.end : undefined;
    if (start && data.start && data.end) {
      const m = (min(data.end) - min(data.start) + min(start) + 2880) % 1440;
      end = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    }
    put(id, { ...data, date, start: start || undefined, end });
    app.open(null);
    app.toast({ text: `Verschoben auf ${fmtWeekday(date)} ${fmtShort(date)}`, action: 'Rückgängig', run: () => { put(id, data); } });
  };
  return (
    <Sheet title="Verschieben" onClose={() => app.open(null)}>
      <div className="stack">
        <p><b>{e.title}</b><br /><span className="muted">Bisher: {fmtLong(e.date)}{e.start && `, ${e.start}`}</span></p>
        <Field label="Neuer Beginn (optional)"><input type="time" value={start} onChange={(x) => setStart(x.target.value)} /></Field>
        <p className="muted small">Tag antippen, um zu verschieben:</p>
        <div className="day-grid">{days.map((d) => (
          <button key={d} className={`btn soft${d === e.date ? ' cur' : ''}`} onClick={() => move(d)}><b>{fmtWeekday(d)}</b>{fmtShort(d)}</button>
        ))}</div>
        <div className="cols">
          <button className="btn soft" onClick={() => move(addDays(e.date, -1))}>1 Tag früher</button>
          <button className="btn soft" onClick={() => move(addDays(e.date, 1))}>1 Tag später</button>
        </div>
      </div>
    </Sheet>
  );
}

export function BookingForm({ id }: { id?: string }) {
  const app = useApp();
  const { bookings, stages } = useTrip();
  const old = bookings.find((b) => b.id === id);
  const [v, setV] = useState<Partial<Booking>>(() => ({ kind: 'unterkunft', ...old }));
  const [err, setErr] = useState('');
  const up = (p: Partial<Booking>) => setV((x) => ({ ...x, ...p }));
  const lodging = v.kind === 'unterkunft';
  const stage = stageOn(stages, v.inDate ?? '');
  const save = (e: FormEvent) => {
    e.preventDefault();
    const title = v.title?.trim();
    if (!title) { setErr('Bitte einen Namen eingeben.'); return; }
    if (v.inDate && v.outDate && v.outDate < v.inDate) { setErr('Das Ende liegt vor dem Beginn.'); return; }
    const t = (s?: string) => s?.trim() || undefined;
    const ok = put(id ?? newId('bk'), {
      type: 'booking', kind: v.kind ?? 'sonstiges', title, place: clean(v.place ?? {}), inDate: t(v.inDate), inTime: t(v.inTime),
      outDate: t(v.outDate), outTime: t(v.outTime), ref: t(v.ref), phone: t(v.phone), url: safeUrl(v.url), note: t(v.note),
    });
    if (!ok) { setErr(TOO_BIG); return; }
    app.open(null);
    app.toast({ text: 'Buchung gespeichert' });
  };
  const del = () => { const undo = remove(id!); app.open(null); app.toast({ text: 'Buchung gelöscht', action: 'Rückgängig', run: undo }); };
  return (
    <Sheet form title={old ? 'Buchung ändern' : 'Neue Buchung'} onClose={() => app.open(null)}>
      <form onSubmit={save} className="stack" noValidate>
        <div className="chips wrap" role="group" aria-label="Art">{Object.entries(KINDS).map(([k, c]) => <Chip key={k} on={v.kind === k} onClick={() => up({ kind: k })}>{c.icon} {c.label}</Chip>)}</div>
        <Field label="Name"><input required value={v.title ?? ''} maxLength={150} onChange={(e) => up({ title: e.target.value })} /></Field>
        <div className="cols">
          <Field label={lodging ? 'Check-in' : 'Beginn'}><input type="date" value={v.inDate ?? ''} onChange={(e) => up({ inDate: e.target.value })} /></Field>
          <Field label="ab"><input type="time" value={v.inTime ?? ''} onChange={(e) => up({ inTime: e.target.value })} /></Field>
        </div>
        <div className="cols">
          <Field label={lodging ? 'Check-out' : 'Ende'}><input type="date" value={v.outDate ?? ''} onChange={(e) => up({ outDate: e.target.value })} /></Field>
          <Field label="bis"><input type="time" value={v.outTime ?? ''} onChange={(e) => up({ outTime: e.target.value })} /></Field>
        </div>
        <PlaceFields value={v.place ?? {}} onChange={(place) => up({ place })} near={stage} city={stage?.name} />
        <Field label="Buchungsnummer" hint="Sichtbar für alle mit dem Einladungslink."><input value={v.ref ?? ''} maxLength={100} autoComplete="off" onChange={(e) => up({ ref: e.target.value })} /></Field>
        <Field label="Telefon"><input type="tel" value={v.phone ?? ''} maxLength={40} autoComplete="off" onChange={(e) => up({ phone: e.target.value })} /></Field>
        <Field label="Link"><input type="url" inputMode="url" value={v.url ?? ''} maxLength={500} onChange={(e) => up({ url: e.target.value })} /></Field>
        <Field label="Notiz (Türcode, Parkplatz, WLAN …)"><textarea rows={3} maxLength={3000} value={v.note ?? ''} onChange={(e) => up({ note: e.target.value })} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide">Speichern</button>
        {old && <button type="button" className="btn danger wide" onClick={del}><Trash2 size={18} />Löschen</button>}
      </form>
    </Sheet>
  );
}

export function IdeaForm() {
  const app = useApp();
  const { stages, tz } = useTrip();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [stage, setStage] = useState(() => stageOn(stages, localParts(Date.now(), tz).date)?.id ?? '');
  const [tags, setTags] = useState<string[]>([]);
  const [place, setPlace] = useState<Place>({});
  const [err, setErr] = useState('');
  const st = stages.find((s) => s.id === stage);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setErr('Bitte einen Titel eingeben.'); return; }
    if (!put(newId('id'), { type: 'idea', src: 'eigen', title: title.trim(), desc: desc.trim() || undefined, stage, tags, place: clean(place) })) { setErr(TOO_BIG); return; }
    app.open(null);
    app.toast({ text: 'Idee hinzugefügt' });
  };
  return (
    <Sheet form title="Eigene Idee" onClose={() => app.open(null)}>
      <form onSubmit={save} className="stack" noValidate>
        <Field label="Titel"><input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Beschreibung"><textarea rows={2} maxLength={1000} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
        <div className="chips wrap" role="group" aria-label="Etappe">{stages.map((s) => <Chip key={s.id} on={s.id === stage} onClick={() => setStage(s.id)}>{s.name}</Chip>)}</div>
        <div className="chips wrap" role="group" aria-label="Kategorien">{TAGS.map((t) => <Chip key={t.id} on={tags.includes(t.id)} onClick={() => setTags((x) => (x.includes(t.id) ? x.filter((y) => y !== t.id) : [...x, t.id]))}>{t.icon} {t.label}</Chip>)}</div>
        <PlaceFields value={place} onChange={setPlace} near={st} city={st?.name} />
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide">Speichern</button>
      </form>
    </Sheet>
  );
}
