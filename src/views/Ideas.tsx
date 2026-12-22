import { CalendarCheck, CalendarPlus, ClipboardCopy, ExternalLink, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TAGS } from '../data/catalog';
import { IDEAS } from '../data/ideas';
import { stageOn } from '../lib/agenda';
import { buildPrompt, parseIdeas } from '../lib/ai';
import { safeUrl } from '../lib/maps';
import { list, newId, put, remove } from '../lib/store';
import { fmtShort, fmtWeekday, localParts } from '../lib/time';
import type { Idea, WithId } from '../lib/types';
import { useTrip } from '../forms';
import { Chip, copy, Empty, Field, Page, Routes, Sheet, useApp, Votes } from '../ui';

const catOf = (i: Idea) => (i.tags.includes('essen') ? 'essen' : i.tags.includes('kultur') ? 'kultur' : 'aktivitaet');

function IdeaCard({ i }: { i: WithId<Idea> }) {
  const app = useApp();
  const { events, stages, tz } = useTrip();
  const planned = events.find((e) => e.ideaId === i.id);
  const st = stages.find((s) => s.id === i.stage);
  const url = safeUrl(i.url);
  const add = () => {
    const today = localParts(Date.now(), tz).date;
    // Heute, falls wir gerade dort sind; sonst der erste Tag der Etappe.
    const date = !st ? today : st.from <= today && today <= st.to ? today : st.from;
    const id = newId('ev');
    put(id, { type: 'event', title: i.title, date, cat: catOf(i), place: i.place, note: i.desc, url: i.url, ideaId: i.id });
    app.toast({ text: `Im Plan am ${fmtWeekday(date)} ${fmtShort(date)}`, action: 'Tag ändern', run: () => app.open({ kind: 'move', id }) });
  };
  const del = () => { const undo = remove(i.id); app.toast({ text: 'Idee gelöscht', action: 'Rückgängig', run: undo }); };
  return (
    <article className="card idea">
      <div className="idea-head"><h3>{i.title}</h3>{i.src && <button className="icon-btn" aria-label={`Idee «${i.title}» löschen`} onClick={del}><Trash2 size={18} /></button>}</div>
      <p className="muted small">{st?.name} · {i.tags.map((t) => TAGS.find((x) => x.id === t)?.label).filter(Boolean).join(', ')}{i.src === 'ki' && ' · KI'}</p>
      {i.desc && <p>{i.desc}</p>}
      <p className="check">Bitte prüfen: Öffnungszeiten, Preise, Saison{url && <> · <a href={url} target="_blank" rel="noopener noreferrer">Website <ExternalLink size={13} aria-hidden /></a></>}</p>
      <Routes place={i.place} city={st?.name} />
      <div className="idea-foot">
        <Votes target={i.id} />
        {planned ? <button className="btn soft" onClick={() => app.open({ kind: 'detail', id: planned.id })}><CalendarCheck size={18} />{fmtWeekday(planned.date)} {fmtShort(planned.date)}</button>
          : <button className="btn primary" onClick={add}><CalendarPlus size={18} />In den Plan</button>}
      </div>
    </article>
  );
}

function AiSheet({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const { stages, items } = useTrip();
  const [wish, setWish] = useState('');
  const [answer, setAnswer] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [found, setFound] = useState<Idea[]>();
  const [off, setOff] = useState<Set<number>>(new Set());
  const prompt = buildPrompt(stages, items, wish);
  const check = () => {
    setErr('');
    try { setFound(parseIdeas(answer, stages)); setOff(new Set()); } catch (e) { setErr((e as Error).message); setFound(undefined); }
  };
  const take = () => {
    const sel = found!.filter((_, n) => !off.has(n));
    sel.forEach((i) => put(newId('id'), i));
    onClose();
    app.toast({ text: `${sel.length} ${sel.length === 1 ? 'Idee' : 'Ideen'} übernommen` });
  };
  return (
    <Sheet form title="KI-Ideen" onClose={onClose}>
      <div className="stack">
        <h3>1. Auftrag kopieren</h3>
        <Field label="Eure Wünsche (optional)"><textarea rows={2} maxLength={500} value={wish} onChange={(e) => setWish(e.target.value)} placeholder="z. B. mit Kindern, wenig laufen, Schlechtwetter" /></Field>
        <button className="btn primary wide" onClick={() => void copy(prompt).then((ok) => setMsg(ok ? 'Kopiert. Jetzt in Claude oder eine andere KI einfügen.' : 'Kopieren blockiert. Öffne unten den Text und kopiere ihn von Hand.'))}><ClipboardCopy size={18} />Auftrag kopieren</button>
        <p role="status" className="small">{msg}</p>
        <details><summary>Auftrag ansehen</summary><textarea readOnly rows={8} value={prompt} aria-label="Auftragstext" onFocus={(e) => e.target.select()} /></details>
        <h3>2. Antwort einfügen</h3>
        <Field label="Antwort der KI"><textarea rows={5} value={answer} onChange={(e) => { setAnswer(e.target.value); setFound(undefined); }} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        {!found && <button className="btn soft wide" disabled={!answer.trim()} onClick={check}>Ideen prüfen</button>}
        {found && <>
          <p className="muted small">KI-Angaben können falsch sein. Bitte vor dem Besuch prüfen.</p>
          <ul className="checks">{found.map((i, n) => <li key={n}><label><input type="checkbox" checked={!off.has(n)} onChange={() => setOff((o) => { const s = new Set(o); if (!s.delete(n)) s.add(n); return s; })} /><span><b>{i.title}</b><small>{stages.find((s) => s.id === i.stage)?.name}{i.desc && ` · ${i.desc}`}</small></span></label></li>)}</ul>
          <button className="btn primary wide" disabled={off.size === found.length} onClick={take}>{found.length - off.size} übernehmen</button>
        </>}
      </div>
    </Sheet>
  );
}

export default function Ideas() {
  const app = useApp();
  const { docs, stages, tz } = useTrip();
  const [stage, setStage] = useState(() => stageOn(stages, localParts(Date.now(), tz).date)?.id ?? '');
  const [tags, setTags] = useState<string[]>([]);
  const [top, setTop] = useState(false);
  const [ai, setAi] = useState(false);
  const score = new Map<string, number>();
  for (const v of list(docs, 'vote')) score.set(v.target, (score.get(v.target) ?? 0) + v.v);
  const own = list(docs, 'idea').sort((a, b) => b.id.localeCompare(a.id));
  const shown = [...own, ...IDEAS].filter((i) => (!stage || i.stage === stage) && tags.every((t) => i.tags.includes(t)));
  if (top) shown.sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0));
  return (
    <Page title="Ideen" action={<button className="icon-btn" aria-label="Eigene Idee hinzufügen" onClick={() => app.open({ kind: 'idea' })}><Plus /></button>}>
      <button className="btn soft wide" onClick={() => setAi(true)}><Sparkles size={18} />Neue Ideen mit KI holen</button>
      <div className="filters">
        <div className="chips" role="group" aria-label="Etappe"><Chip on={!stage} onClick={() => setStage('')}>Alle Orte</Chip>{stages.map((s) => <Chip key={s.id} on={stage === s.id} onClick={() => setStage(s.id)}>{s.name}</Chip>)}</div>
        <div className="chips" role="group" aria-label="Kategorien"><Chip on={top} onClick={() => setTop(!top)}>👍 Beliebteste</Chip>{TAGS.map((t) => <Chip key={t.id} on={tags.includes(t.id)} onClick={() => setTags((x) => (x.includes(t.id) ? x.filter((y) => y !== t.id) : [...x, t.id]))}>{t.icon} {t.label}</Chip>)}</div>
      </div>
      <p className="notice">Um den 25.12. und 1.1. sind viele Orte geschlossen.</p>
      {shown.map((i) => <IdeaCard key={i.id} i={i} />)}
      {!shown.length && <Empty>Keine Idee passt zu diesen Filtern. <button className="text-btn" onClick={() => setTags([])}>Kategorien zurücksetzen</button></Empty>}
      {ai && <AiSheet onClose={() => setAi(false)} />}
    </Page>
  );
}
