import { useEffect, useState } from 'react';
import { deviceMessage, type Device } from '../lib/device';
import { decide, enableDevices, join, list, refreshDevice, useStore } from '../lib/store';
import { Field, Page, useApp } from '../ui';

/** Anfragen direkt auf jedem Bildschirm, damit niemand lange warten muss. */
export function JoinRequests() {
  const { device } = useStore();
  const open = device?.list?.filter((x) => x.status === 'pending') ?? [];
  return <>{open.slice(0, 2).map((x) => <Request key={x.id} x={x} />)}</>;
}
function Request({ x }: { x: Device }) {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const go = async (a: 'approve' | 'block') => {
    setBusy(true);
    try { await decide(x.id, a); app.toast({ text: a === 'approve' ? `${x.name} ist dabei` : `${x.name} abgelehnt` }); } catch (e) { app.toast({ text: deviceMessage(e) }); setBusy(false); }
  };
  return (
    <section className="join" aria-label={`Anfrage von ${x.name}`}>
      <p><b>{x.name}</b> möchte beitreten. Nur zulassen, wenn auf dem anderen Handy dieselbe Nummer steht:</p>
      <p className="code">{x.code}</p>
      <div className="two"><button className="btn soft" disabled={busy} onClick={() => void go('block')}>Ablehnen</button><button className="btn primary" disabled={busy} onClick={() => void go('approve')}>Zulassen</button></div>
    </section>
  );
}

/** Einstieg auf einem neuen Gerät, solange es noch keine Daten sehen darf. */
export function JoinGate() {
  const { device } = useStore();
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true); setErr('');
    try { await join(name.trim()); } catch (e) { setErr(deviceMessage(e)); } finally { setBusy(false); }
  };
  const logo = <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="88" />;
  if (!device) return <main className="gate">{logo}<h1>Kanada-Reise</h1><p>Die Freigabe wird geprüft. Dafür braucht es Internet.</p></main>;
  if (device.me === 'pending') return (
    <main className="gate">{logo}<h1>Fast geschafft</h1><p>Jemand aus der Gruppe muss dein Handy zulassen. Zeig oder sag diese Nummer:</p>
      <p className="code" role="status">{device.code}</p>
      <p className="muted">Die Anfrage erscheint in der App der anderen. Danach geht es hier von selbst weiter.</p></main>
  );
  if (device.me === 'blocked') return <main className="gate">{logo}<h1>Kein Zugriff</h1><p>Dieses Gerät wurde abgelehnt oder gesperrt. War das ein Versehen, kann es jemand aus der Gruppe unter «Mehr → Geräte» wieder zulassen.</p></main>;
  return (
    <main className="gate">{logo}<h1>Willkommen</h1><p>Sag kurz, wer du bist. Danach lässt dich jemand aus der Gruppe zu. Das braucht es nur einmal pro Gerät.</p>
      <p className="muted">iPhone: Zuerst Teilen-Symbol, «Zum Home-Bildschirm», dann dort weitermachen.</p>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !busy) void send(); }}>
        <Field label="Dein Name"><input value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} /></Field>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide" disabled={busy || !name.trim()}>Beitritt anfragen</button>
      </form></main>
  );
}

export function DevicesPage() {
  const app = useApp();
  const { device, docs, me } = useStore();
  const [busy, setBusy] = useState(false);
  useEffect(() => { void refreshDevice(); }, []);
  const run = async (f: () => Promise<void>, ok: string) => {
    setBusy(true);
    try { await f(); app.toast({ text: ok }); } catch (e) { app.toast({ text: deviceMessage(e) }); } finally { setBusy(false); }
  };
  const enable = () => {
    const name = list(docs, 'member').find((m) => m.id === me)?.name ?? '';
    if (confirm('Freigabe einschalten? Dieses Gerät ist sofort dabei. Alle anderen musst du danach einmal zulassen.')) void run(() => enableDevices(name), 'Freigabe ist eingeschaltet');
  };
  if (!device) return <Page title="Geräte" back><p className="muted">Die Geräteliste braucht Internet.</p><button className="btn soft wide" onClick={() => void refreshDevice()}>Nochmals versuchen</button></Page>;
  if (!device.on) return (
    <Page title="Geräte" back>
      <p>Im Moment genügt der Einladungslink. Mit der Freigabe muss jedes neue Gerät zusätzlich von jemandem aus der Gruppe zugelassen werden. Ein weitergeleiteter Link nützt Fremden dann nichts.</p>
      <button className="btn primary wide" disabled={busy} onClick={enable}>Freigabe einschalten</button>
      <p className="muted">Am besten seid ihr dabei beisammen. Auf dem iPhone zuerst die App vom Home-Bildschirm öffnen und dort einschalten.</p>
    </Page>
  );
  const rows = device.list ?? [];
  const seen = (t: number) => new Date(t).toLocaleDateString('de-CH', { day: 'numeric', month: 'numeric' });
  return (
    <Page title="Geräte" back>
      <p>Nur zugelassene Geräte sehen den Plan. Ist ein Handy verloren, sperre es hier. Sobald es Internet hat, zeigt es den Plan nicht mehr.</p>
      <div className="list">{rows.filter((x) => x.status !== 'pending').map((x) => (
        <div className="row" key={x.id}><span className="grow"><b>{x.name}</b><small>{x.mine ? 'Dieses Gerät' : x.status === 'blocked' ? 'Gesperrt' : `Zuletzt aktiv ${seen(x.seen)}`}</small></span>
          {!x.mine && (x.status === 'ok'
            ? <button className="btn soft" disabled={busy} aria-label={`${x.name} sperren`} onClick={() => { if (confirm(`${x.name} sperren?`)) void run(() => decide(x.id, 'block'), 'Gerät gesperrt'); }}>Sperren</button>
            : <button className="btn soft" disabled={busy} aria-label={`${x.name} zulassen`} onClick={() => { if (confirm(`${x.name} wieder zulassen?`)) void run(() => decide(x.id, 'approve'), 'Gerät zugelassen'); }}>Zulassen</button>)}
        </div>))}</div>
      {!rows.some((x) => x.status === 'pending') && <p className="muted">Keine offenen Anfragen. Neue erscheinen automatisch oben auf dem Bildschirm.</p>}
    </Page>
  );
}
