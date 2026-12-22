import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { LocateFixed, MapPinOff, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { iconFor } from '../data/catalog';
import { stageOn, type Item } from '../lib/agenda';
import { hasPos, type Hit } from '../lib/maps';
import { fmtShort, fmtWeekday, localParts } from '../lib/time';
import { useTrip } from '../forms';
import { Chip, Field, PlaceSearch, Routes, Sheet, useApp } from '../ui';
import { ItemRow, openItem } from './Today';

const pin = (emoji: string, cls = '') => L.divIcon({ className: '', html: `<span class="pin ${cls}"><i>${emoji}</i></span>`, iconSize: [38, 46], iconAnchor: [19, 44] });

export default function MapView() {
  const app = useApp();
  const { items, days, stages, tz } = useTrip();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const layer = useRef<L.LayerGroup>(null);
  const meLayer = useRef<L.LayerGroup>(null);
  const [day, setDay] = useState('');
  const [sel, setSel] = useState<Item>();
  const [hit, setHit] = useState<Hit>();
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [missing, setMissing] = useState(false);

  const shown = useMemo(() => {
    const seen = new Set<string>();
    // Check-in und Check-out derselben Buchung nur einmal zeigen.
    return items.filter((i) => (!day || i.date === day) && !seen.has(i.ref) && seen.add(i.ref));
  }, [items, day]);
  const placed = shown.filter((i) => hasPos(i.place));
  const without = shown.filter((i) => !hasPos(i.place));
  // Nur neu zeichnen, wenn sich sichtbare Daten ändern, nicht bei jeder Synchronisation.
  const sig = JSON.stringify(placed.map((i) => [i.id, i.title, i.cat, i.place, i.start]));

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false }).setView([46.1, -72.9], 7);
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Vergrössern', zoomOutTitle: 'Verkleinern' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, crossOrigin: 'anonymous', attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(m);
    m.attributionControl.setPrefix(false);
    layer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    m.on('click', () => { setSel(undefined); });
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current!);
    return () => { ro.disconnect(); m.remove(); };
  }, []);

  useEffect(() => {
    const lg = layer.current!;
    lg.clearLayers();
    // Mehrere Einträge am gleichen Ort leicht auffächern, damit alle antippbar bleiben.
    const used = new Map<string, number>();
    for (const i of placed) {
      const p = i.place as { lat: number; lng: number };
      const k = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
      const n = used.get(k) ?? 0;
      used.set(k, n + 1);
      L.marker([p.lat, p.lng + n * 0.0006], { icon: pin(iconFor(i.cat)), title: i.title, alt: i.title, keyboard: true })
        .on('click', () => { setSel(i); setHit(undefined); }).addTo(lg);
    }
    if (hit) L.marker([hit.lat, hit.lng], { icon: pin('⭐', 'hit'), title: hit.name }).addTo(lg);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, hit]);

  useEffect(() => {
    const pts = placed.map((i) => [i.place!.lat!, i.place!.lng!] as [number, number]);
    const st = day ? stageOn(stages, day) : undefined;
    if (pts.length) map.current!.fitBounds(L.latLngBounds(pts), { padding: [50, 60], maxZoom: 14, animate: false });
    else if (st) map.current!.setView([st.lat, st.lng], 12, { animate: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  useEffect(() => { if (hit) map.current!.setView([hit.lat, hit.lng], 15, { animate: false }); }, [hit]);

  const locate = () => {
    if (!navigator.geolocation) { app.toast({ text: 'Dieses Gerät kennt keinen Standort.' }); return; }
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      const at: [number, number] = [c.latitude, c.longitude];
      meLayer.current?.clearLayers();
      L.circle(at, { radius: Math.min(c.accuracy, 3000), weight: 1, color: '#1d7fae', fillOpacity: 0.12 }).addTo(meLayer.current!);
      L.circleMarker(at, { radius: 8, color: '#fff', weight: 3, fillColor: '#1d7fae', fillOpacity: 1 }).bindTooltip('Du bist hier').addTo(meLayer.current!);
      map.current?.setView(at, 14);
    }, (e) => app.toast({ text: e.code === 1 ? 'Standort ist gesperrt. Erlaube ihn in den Browser-Einstellungen.' : 'Standort gerade nicht verfügbar.' }),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  };
  const near = stageOn(stages, day || localParts(Date.now(), tz).date);
  const current = sel && items.find((i) => i.id === sel.id);

  return (
    <main className="map-page">
      <h1 className="sr">Karte</h1>
      <div className="map-top">
        <div className="chips" role="group" aria-label="Tag filtern">
          <Chip on={!day} onClick={() => { setDay(''); setSel(undefined); }}>Alle Tage</Chip>
          {days.map((d) => <Chip key={d} on={day === d} onClick={() => { setDay(d); setSel(undefined); }}>{fmtWeekday(d)} {fmtShort(d)}</Chip>)}
        </div>
      </div>
      <div className="map-box" ref={box} />
      <div className="map-btns">
        <button className="icon-btn solid" aria-label="Eigenen Standort zeigen" onClick={locate}><LocateFixed /></button>
        {without.length > 0 && <button className="btn solid" onClick={() => setMissing(true)}><MapPinOff size={18} />{without.length} ohne Position</button>}
        <button className="btn solid" onClick={() => setSearching(true)}>Ort suchen</button>
      </div>
      {current && !hit && (
        <section className="card map-card"><button className="icon-btn close" aria-label="Schliessen" onClick={() => setSel(undefined)}><X /></button>
          <button className="link-title" onClick={() => openItem(app, current)}>{iconFor(current.cat)} {current.title}</button>
          <p className="muted small">{fmtWeekday(current.date)} {fmtShort(current.date)} · {current.start ?? 'Zeit offen'}{current.place?.name && ` · ${current.place.name}`}</p>
          <Routes place={current.place} city={stageOn(stages, current.date)?.name} /></section>
      )}
      {hit && (
        <section className="card map-card"><button className="icon-btn close" aria-label="Schliessen" onClick={() => setHit(undefined)}><X /></button>
          <b>{hit.name}</b><p className="muted small">{hit.address}</p><Routes place={hit} />
          <button className="btn primary wide" onClick={() => app.open({ kind: 'event', draft: { title: hit.name, place: hit, ...(day && { date: day }) } })}><Plus size={18} />In den Plan</button></section>
      )}
      {searching && <Sheet form title="Ort suchen" onClose={() => setSearching(false)}><div className="stack">
        <Field label="Name oder Adresse"><input autoFocus value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} /></Field>
        <PlaceSearch query={q} near={near} onPick={(h) => { setHit(h); setSel(undefined); setSearching(false); }} />
        <p className="muted small">Suche: Nominatim, Daten © OpenStreetMap</p></div></Sheet>}
      {missing && <Sheet title="Ohne Kartenposition" onClose={() => setMissing(false)}>
        <p className="muted small">Eintrag öffnen, ändern und «Ort suchen» antippen.</p>
        <div className="list" onClick={() => setMissing(false)}>{without.map((i) => <ItemRow key={i.id} i={i} />)}</div></Sheet>}
    </main>
  );
}
