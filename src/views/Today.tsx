import { ChevronRight, CloudOff, MapPin } from 'lucide-react';
import { iconFor } from '../data/catalog';
import { endAt, nextItem, runningItems, stageOn, startAt, type Item } from '../lib/agenda';
import { hasPlace } from '../lib/maps';
import { useWeather, wmo } from '../lib/remote';
import { countdown, dayDiff, fmtLong, fmtShort, fmtWeekday, localParts } from '../lib/time';
import { useTrip } from '../forms';
import { Empty, Page, Routes, useApp, useNow } from '../ui';

export const openItem = (app: ReturnType<typeof useApp>, i: Item) => app.open(i.from === 'event' ? { kind: 'detail', id: i.ref } : { kind: 'booking', id: i.ref });

export function ItemRow({ i, sub }: { i: Item; sub?: string }) {
  const app = useApp();
  return (
    <button className="row" onClick={() => openItem(app, i)}>
      <span className={`time${i.start ? '' : ' open'}`}>{i.start ?? 'offen'}</span>
      <span className="ico" aria-hidden>{iconFor(i.cat)}</span>
      <span className="grow"><b>{i.title}</b><small>{sub ?? (i.place?.name || i.place?.address || (i.from === 'booking' ? 'Adresse eintragen' : 'Ort offen'))}{i.doors && ` · Türöffnung ${i.doors}`}</small></span>
      <ChevronRight size={18} className="muted" aria-hidden />
    </button>
  );
}

export default function Today() {
  const app = useApp();
  const now = useNow(1000);
  const { items, stages, tz, title } = useTrip();
  const { date: today } = localParts(now, tz);
  const next = nextItem(items, now, today, tz);
  const running = runningItems(items, now, tz);
  const stage = stageOn(stages, today);
  const todays = items.filter((i) => i.date === today);
  const nextStage = next && stageOn(stages, next.date);
  const first = stages[0]?.from;
  const wx = useWeather(stage, tz);
  const di = wx.data?.daily.time.indexOf(today) ?? -1;
  const away = next ? dayDiff(today, next.date) : 0;

  return (
    <Page title={fmtLong(today)} sub={<>{title}{stage && ` · ${stage.name}`}{first && today < first && ` · noch ${dayDiff(today, first)} Tage`}</>}>
      {running.map((i) => (
        <section key={i.id} className="card now"><p className="eyebrow">Läuft gerade, noch {countdown(endAt(i, tz)! - now)}</p><button className="link-title" onClick={() => openItem(app, i)}>{iconFor(i.cat)} {i.title}</button><Routes place={i.place} city={stage?.name} /></section>
      ))}
      <section className="card hero" aria-label="Nächster Termin">
        {next ? <>
          <p className="eyebrow">Nächster Termin</p>
          <button className="link-title" onClick={() => openItem(app, next)}>{iconFor(next.cat)} {next.title}</button>
          <p className="count" role="timer">{next.start ? `in ${countdown(startAt(next, tz)! - now)}` : away === 0 ? 'Heute' : away === 1 ? 'Morgen' : `In ${away} Tagen`}</p>
          <p>{fmtWeekday(next.date)} {fmtShort(next.date)} · {next.start ?? 'Zeit offen'}{next.doors && ` · Türöffnung ${next.doors}`}</p>
          <p className="place"><MapPin size={16} aria-hidden /> {hasPlace(next.place) ? next.place?.name || next.place?.address : 'Ort offen'}</p>
          <Routes place={next.place} city={nextStage?.name} />
        </> : <><p className="eyebrow">Nächster Termin</p><p>Keine weiteren Termine geplant.</p></>}
      </section>

      <button className="card wx" onClick={() => app.nav('mehr/wetter')} aria-label="Wetter öffnen">
        {wx.data && di >= 0 ? <>
          <span className="wx-ico" aria-hidden>{wmo(wx.data.current.weather_code)[0]}</span>
          <span className="grow"><b className="temp">{Math.round(wx.data.current.temperature_2m)}°</b><small>gefühlt {Math.round(wx.data.current.apparent_temperature)}° · {wmo(wx.data.current.weather_code)[1]}</small></span>
          <span className="right"><b>{Math.round(wx.data.daily.temperature_2m_max[di])}° / {Math.round(wx.data.daily.temperature_2m_min[di])}°</b><small>{(wx.data.daily.snowfall_sum[di] ?? 0) > 0 ? `${wx.data.daily.snowfall_sum[di]} cm Schnee` : `${stage?.name}`}</small></span>
        </> : <><CloudOff aria-hidden /><span className="grow"><b>Wetter {stage?.name}</b><small>{wx.error ? 'Gerade nicht verfügbar' : 'Wird geladen …'}</small></span></>}
        <ChevronRight size={18} className="muted" aria-hidden />
      </button>

      <h2>Heute</h2>
      {todays.length ? <div className="list">{todays.map((i) => <ItemRow key={i.id} i={i} />)}</div>
        : <Empty>Noch nichts geplant. <button className="text-btn" onClick={() => app.nav('ideen')}>Ideen ansehen</button></Empty>}
    </Page>
  );
}
