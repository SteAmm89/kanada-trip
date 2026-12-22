import { CalendarPlus, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { stageOn } from '../lib/agenda';
import { toIcs } from '../lib/ics';
import { fmtShort, fmtWeekday, localParts } from '../lib/time';
import { useTrip } from '../forms';
import { Page, useApp, useNow } from '../ui';
import { ItemRow } from './Today';

export function useIcsExport() {
  const { items, title, tz } = useTrip();
  const app = useApp();
  return async () => {
    const file = new File([toIcs(items, title, tz)], 'kanada-reise.ics', { type: 'text/calendar' });
    // iPhone-Homescreen-Apps können Blobs nicht zuverlässig herunterladen, darum zuerst das Teilen-Menü.
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    app.toast({ text: 'Kalenderdatei erstellt' });
  };
}

export default function Plan() {
  const app = useApp();
  const { items, days, stages, tz } = useTrip();
  const { date: today } = localParts(useNow(60000), tz);
  const exportIcs = useIcsExport();
  const ref = useRef<HTMLElement>(null);
  // Am ersten Reisetag oben bleiben, damit Titel und Kalender-Knopf sichtbar sind.
  useEffect(() => { if (ref.current?.previousElementSibling?.tagName === 'SECTION') ref.current.scrollIntoView({ block: 'start' }); }, []);
  return (
    <Page title="Plan" action={<button className="icon-btn" aria-label="Kalender exportieren" onClick={() => void exportIcs()}><CalendarPlus /></button>}>
      {days.map((d) => {
        const its = items.filter((i) => i.date === d);
        return (
          <section key={d} className={`day${d === today ? ' today' : ''}`} ref={d === today ? ref : undefined}>
            <header><span className="date"><b>{fmtWeekday(d)}</b> {fmtShort(d)}</span><span className="muted grow">{d === today ? 'Heute · ' : ''}{stageOn(stages, d)?.name}</span>
              <button className="icon-btn" aria-label={`Termin am ${fmtShort(d)} hinzufügen`} onClick={() => app.open({ kind: 'event', draft: { date: d } })}><Plus /></button></header>
            {its.length ? <div className="list">{its.map((i) => <ItemRow key={i.id} i={i} />)}</div> : <p className="muted small pad">Noch frei</p>}
          </section>
        );
      })}
      <button className="btn primary fab" onClick={() => app.open({ kind: 'event' })}><Plus />Termin</button>
    </Page>
  );
}
