import { Component, lazy, StrictMode, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CalendarRange, Ellipsis, Lightbulb, Map as MapIcon, Sun } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { BookingForm, EventDetail, EventForm, IdeaForm, MoveSheet } from './forms';
import { start, useStore } from './lib/store';
import { AppCtx, type SheetState, type Toast } from './ui';
import { applyTheme, Bookings, Emergency, Expenses, More, Packing, SettingsPage, Share, WeatherPage, Welcome, WhoAreYou } from './views/More';
import { DevicesPage, JoinGate, JoinRequests } from './views/Devices';
import Ideas from './views/Ideas';
import Plan from './views/Plan';
import Today from './views/Today';

const MapView = lazy(() => import('./views/MapView'));
const VIEWS: Record<string, () => ReactNode> = {
  heute: () => <Today />, plan: () => <Plan />, karte: () => <MapView />, ideen: () => <Ideas />, mehr: () => <More />,
  'mehr/notfall': () => <Emergency />, 'mehr/buchungen': () => <Bookings />, 'mehr/ausgaben': () => <Expenses />, 'mehr/wetter': () => <WeatherPage />,
  'mehr/packen': () => <Packing />, 'mehr/geraete': () => <DevicesPage />, 'mehr/teilen': () => <Share />, 'mehr/einstellungen': () => <SettingsPage />,
};
const TABS = [['heute', 'Heute', Sun], ['plan', 'Plan', CalendarRange], ['karte', 'Karte', MapIcon], ['ideen', 'Ideen', Lightbulb], ['mehr', 'Mehr', Ellipsis]] as const;

class Boundary extends Component<{ children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {};
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    return this.state.err
      ? <main className="gate"><h1>Da ging etwas schief</h1><p>Deine Daten sind gespeichert. ({this.state.err.message})</p><button className="btn primary wide" onClick={() => location.reload()}>Neu laden</button></main>
      : this.props.children;
  }
}

function App() {
  const { key, docs, me, sync, last, device } = useStore();
  const [view, setView] = useState<string>(() => (history.state as { view?: string } | null)?.view ?? 'heute');
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [toast, setToast] = useState<Toast>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showToast = useCallback((t: Toast) => {
    clearTimeout(timer.current);
    setToast(t);
    timer.current = setTimeout(() => setToast(undefined), t.action ? 7000 : 3000);
  }, []);
  useEffect(() => {
    const pop = (e: PopStateEvent) => { setSheet(null); setView((e.state as { view?: string } | null)?.view ?? 'heute'); };
    addEventListener('popstate', pop);
    return () => removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    const update = registerSW({
      immediate: true,
      onNeedRefresh: () => { clearTimeout(timer.current); setToast({ text: 'Neue Version verfügbar', action: 'Aktualisieren', run: () => void update(true) }); },
    });
  }, []);
  useEffect(() => { if (view !== 'plan') scrollTo(0, 0); }, [view]);
  const ctx = useMemo(() => ({
    nav: (v: string) => {
      const depth = ((history.state as { depth?: number } | null)?.depth ?? 0) + 1;
      history.pushState({ view: v, depth }, '');
      setView(v);
    },
    back: () => { if ((history.state as { depth?: number } | null)?.depth) history.back(); else { history.replaceState({ view: 'mehr' }, ''); setView('mehr'); } },
    open: setSheet, toast: showToast,
  }), [showToast]);

  const loaded = last > 0 || Object.keys(docs).length > 0;
  if (key && !loaded && sync === 'device') return <JoinGate />;
  if (!key || !loaded) return <Welcome />;
  const known = me && docs[me]?.data.type === 'member' && !docs[me].data.deleted;
  if (!known) return <WhoAreYou />;
  const tab = view.split('/')[0];
  return (
    <AppCtx value={ctx}>
      {sync === 'offline' && <div className="offline" role="status">Offline. Änderungen werden später synchronisiert.</div>}
      {sync === 'badkey' && <div className="offline bad" role="alert">Der Server kennt diesen Einladungslink nicht. Änderungen bleiben nur auf diesem Gerät.</div>}
      {sync === 'device' && <div className="offline bad" role="alert">{device?.me === 'blocked' ? 'Dieses Gerät ist gesperrt. Änderungen bleiben nur hier.'
        : device?.me === 'pending' ? <>Dieses Gerät muss jemand zulassen. Nummer <b>{device.code}</b></> : 'Dieses Gerät ist noch nicht freigegeben.'}</div>}
      <JoinRequests />
      <Suspense fallback={<main className="page"><p className="muted">Wird geladen …</p></main>}>{(VIEWS[view] ?? VIEWS.heute)()}</Suspense>
      <nav className="tabs" aria-label="Hauptnavigation">{TABS.map(([id, label, Icon]) => (
        <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { if (view !== id) ctx.nav(id); else scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon aria-hidden />{label}</button>
      ))}</nav>
      {sheet?.kind === 'event' && <EventForm key={sheet.id ?? 'new'} id={sheet.id} draft={sheet.draft} />}
      {sheet?.kind === 'detail' && <EventDetail id={sheet.id} />}
      {sheet?.kind === 'move' && <MoveSheet id={sheet.id} />}
      {sheet?.kind === 'booking' && <BookingForm id={sheet.id} />}
      {sheet?.kind === 'idea' && <IdeaForm />}
      <div className="toast-box" role="status">{toast && <div className="toast"><span>{toast.text}</span>{toast.action && <button onClick={() => { setToast(undefined); toast.run?.(); }}>{toast.action}</button>}</div>}</div>
    </AppCtx>
  );
}

// iPhone: Manifest ohne start_url, damit das Homescreen-Icon die aktuelle URL samt Reiseschlüssel speichert.
if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  document.querySelector('link[rel=manifest]')?.setAttribute('href', `${import.meta.env.BASE_URL}manifest-ios.webmanifest`);
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
start();
createRoot(document.getElementById('root')!).render(<StrictMode><Boundary><App /></Boundary></StrictMode>);
