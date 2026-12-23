// End-to-End-Test in Handybreite gegen den Produktions-Build (vorher: npm run build).
// Alle externen Dienste sind Attrappen mit Testdaten; trip_sync ist im Speicher nachgebaut.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { seed } from './testdaten.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = new URL('..', import.meta.url).pathname;
const shots = join(root, 'e2e/screenshots');
await mkdir(shots, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname.replace(/^\/kanada-trip\//, '/');
  if (!q.url.startsWith('/kanada-trip/')) { r.writeHead(404); r.end(); return; }
  try { const b = await readFile(join(root, 'dist', p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type': mime[extname(p === '/' ? '.html' : p)] ?? mime['.html'] }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
}).listen(0);
await new Promise((r) => server.once('listening', r));
const origin = `http://localhost:${server.address().port}`;
const base = `${origin}/kanada-trip`;

const KEY = 'testschluessel-nur-fuer-e2e-0123456789';
const db = new Map(Object.entries(seed).map(([id, data]) => [id, { id, data, updated_at: 1 }]));
let rejectId = '';
const external = { nominatim: 0 };
// Gerätefreigabe: im Speicher nachgebaut, die echten Regeln prüft npm run test:db.
const gate = { on: false, dev: new Map(), n: 0 };
const deviceRpc = ({ d, a, n, t }) => {
  let my = gate.dev.get(d);
  if (a === 'enable') { gate.on = true; my = { id: `i${++gate.n}`, name: n, status: 'ok', code: 0 }; gate.dev.set(d, my); }
  if (a === 'leave') { gate.dev.delete(d); return { on: gate.on, me: 'new' }; }
  if (!gate.on) return { on: false, me: 'new' };
  if (a === 'join' && !my) { my = { id: `i${++gate.n}`, name: n, status: 'pending', code: 400 + gate.n }; gate.dev.set(d, my); }
  if (a === 'approve' || a === 'block') { assert.equal(my?.status, 'ok'); [...gate.dev.values()].find((x) => x.id === t).status = a === 'approve' ? 'ok' : 'blocked'; }
  if (!my) return { on: true, me: 'new' };
  return { on: true, me: my.status, ...(my.status === 'pending' ? { code: my.code } : my.status === 'ok' ? { list: [...gate.dev.values()].map((x) => ({ ...x, seen: NOW.getTime(), mine: x === my })) } : {}) };
};
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGO4ffs2AAVTAqc+pWHRAAAAAElFTkSuQmCC', 'base64');
const NOW = new Date('2027-01-19T20:00:00Z'); // 15:00 in Québec

async function mock(ctx) {
  await ctx.route((u) => u.origin !== origin, async (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, headers: cors, json: body });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': '*' } });
    if (u.pathname.endsWith('/rpc/trip_sync')) {
      const { k, changes, d } = route.request().postDataJSON();
      if (k !== KEY) return json({ message: 'unknown trip' }, 400);
      if (gate.on && gate.dev.get(d)?.status !== 'ok') return json({ message: 'device required' }, 400);
      if (changes.some((c) => rejectId && c.data.title === rejectId)) return json({ message: 'check constraint' }, 400);
      for (const c of changes) if (!db.has(c.id) || db.get(c.id).updated_at < c.updated_at) db.set(c.id, c);
      return json([...db.values()]);
    }
    if (u.pathname.endsWith('/rpc/trip_device')) return json(deviceRpc(route.request().postDataJSON()));
    if (u.hostname === 'api.open-meteo.com') {
      const time = Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(2027, 0, 19 + i)).toISOString().slice(0, 10));
      return json({ current: { temperature_2m: -8.4, apparent_temperature: -14.2, weather_code: 73, wind_speed_10m: 18 }, daily: {
        time, weather_code: time.map((_, i) => [73, 3, 1, 71, 0][i % 5]), temperature_2m_max: time.map((_, i) => -5 - (i % 6)), temperature_2m_min: time.map((_, i) => -13 - (i % 7)),
        precipitation_probability_max: time.map((_, i) => (i * 17) % 100), snowfall_sum: time.map((_, i) => [4.2, 0, 0, 7, 0][i % 5]) } });
    }
    if (u.hostname === 'api.frankfurter.dev') return json({ base: 'CAD', date: '2026-12-21', rates: { CHF: 0.6 } });
    if (u.hostname === 'nominatim.openstreetmap.org') { external.nominatim++; return json([{ name: 'Testhotel', display_name: 'Testhotel, 1 Rue Test, Québec', lat: '46.812', lon: '-71.21' }]); }
    if (u.hostname === 'tile.openstreetmap.org') return route.fulfill({ status: 200, headers: cors, contentType: 'image/png', body: tile });
    return route.abort();
  });
}
const browser = await chromium.launch();
const errors = [];
async function phone(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'de-CH', timezoneId: 'Europe/Zurich', permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], geolocation: { latitude: 46.813, longitude: -71.209 }, acceptDownloads: true, ...opts });
  await mock(ctx);
  const page = await ctx.newPage();
  await page.clock.install({ time: NOW });
  page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|status of 400|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  return { ctx, page };
}
const tab = (p, n) => p.getByRole('navigation').getByRole('button', { name: n }).click();
const more = async (p, n) => { await tab(p, 'Mehr'); await p.getByRole('button', { name: n }).click(); };
const shot = async (p, n) => {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, `${n}: Seite ist ${over}px zu breit`);
  await p.screenshot({ path: join(shots, `${n}.png`) });
};
const sees = (p, t) => p.getByText(t).first().waitFor();
const step = async (name, f) => { const t = Date.now(); await f(); console.log(`ok  ${name} (${Date.now() - t} ms)`); };

try {
  const a = await phone(), b = await phone({ viewport: { width: 320, height: 640 }, colorScheme: 'dark' });
  const A = a.page, B = b.page;
  await step('Ohne und mit falschem Link', async () => {
    await A.goto(`${base}/`); await sees(A, 'Öffne den Einladungslink'); await shot(A, '00-ohne-link');
    await A.getByLabel('Einladungslink').fill(`${base}/#k=falscher-schluessel-0123456789`); await A.getByRole('button', { name: 'Reise öffnen' }).click();
    await sees(A, 'Dieser Einladungslink ist ungültig');
  });
  await step('Einladungslink und Name', async () => {
    await A.goto(`${base}/#k=${KEY}`); await A.getByLabel('Dein Name').fill('Anna'); await shot(A, '01-name'); await A.getByRole('button', { name: 'Los geht' }).click();
    await sees(A, 'Nächster Termin');
    await A.clock.runFor(1500); await A.waitForTimeout(200);
    await B.goto(`${base}/#k=${KEY}`); await B.getByRole('button', { name: 'Anna' }).waitFor(); await B.getByLabel('Oder neuer Name').fill('Beat'); await B.getByRole('button', { name: 'Los geht' }).click();
    await sees(B, 'Nächster Termin'); await B.clock.runFor(1500);
  });
  await step('Heute: Termin, Wetter, Ortszeit', async () => {
    await sees(A, 'Dienstag, 19. Januar'); await A.getByRole('region', { name: 'Nächster Termin' }).getByText('Ankunft in Montréal').waitFor(); await sees(A, '-8°'); await shot(A, '02-heute'); await shot(B, '02-heute-dunkel-320');
    assert.equal(await A.evaluate(() => localStorage.length > 0), true);
  });
  await step('Termin erfassen mit Ortssuche', async () => {
    await tab(A, 'Plan'); await shot(A, '03-plan'); assert.equal(external.nominatim, 0);
    await A.getByRole('button', { name: 'Termin', exact: true }).click();
    await A.getByLabel('Titel').fill('Nachtessen'); await A.getByLabel('Beginn').fill('19:30'); await A.getByLabel('Name').fill('Testhotel');
    await A.waitForTimeout(100); assert.equal(external.nominatim, 0, 'Suche nur auf Knopfdruck');
    await A.getByRole('button', { name: 'Ort suchen' }).click(); await A.getByRole('button', { name: /1 Rue Test/ }).click(); await shot(A, '04-formular');
    await A.getByRole('button', { name: 'Speichern' }).click(); await sees(A, 'Termin hinzugefügt'); await A.clock.runFor(1000);
    await tab(A, 'Heute'); await sees(A, 'in 4 Std. 29 Min.');
    const href = await A.getByRole('link', { name: 'ÖV' }).first().getAttribute('href');
    assert.equal(href, 'https://www.google.com/maps/dir/?api=1&destination=46.812%2C-71.21&travelmode=transit'); await shot(A, '05-heute-countdown');
  });
  await step('Änderung erscheint beim zweiten Handy', async () => { await B.clock.runFor(31000); await sees(B, 'Nachtessen'); });
  await step('Verschieben, ändern, löschen, rückgängig', async () => {
    await tab(A, 'Plan'); const row = A.getByRole('button', { name: /Nachtessen/ });
    await row.click(); await shot(A, '06-detail'); await A.getByRole('button', { name: 'Verschieben' }).click(); await shot(A, '07-verschieben');
    await A.getByRole('button', { name: 'Mi 20.1.' }).click(); await sees(A, 'Verschoben auf');
    await row.click(); await sees(A, 'Mittwoch, 20. Januar'); await A.getByRole('button', { name: 'Ändern' }).click(); await A.getByLabel('Titel').fill('Nachtessen neu'); await A.getByRole('button', { name: 'Speichern' }).click();
    await A.getByRole('button', { name: /Nachtessen neu/ }).click(); await A.getByRole('button', { name: 'Löschen' }).click(); assert.equal(await row.count(), 0);
    await A.getByRole('button', { name: 'Rückgängig' }).click(); await row.waitFor();
  });
  await step('Ideen: Filter, ein Tipp in den Plan, Abstimmen', async () => {
    await tab(A, 'Ideen'); await shot(A, '08-ideen');
    await A.getByRole('button', { name: 'Montréal' }).click(); await A.getByRole('button', { name: /Indoor/ }).click(); await A.getByRole('button', { name: /Essen/ }).click();
    const card = A.getByRole('article').filter({ hasText: 'Bagels im Mile End' }); await card.getByRole('button', { name: /Dafür/ }).click();
    assert.equal(await A.getByRole('article').filter({ hasText: 'Mont Royal' }).count(), 0);
    await card.getByRole('button', { name: 'In den Plan' }).click(); await sees(A, 'Im Plan am Fr 22.1.'); await A.getByRole('button', { name: 'Tag ändern' }).click(); await A.getByRole('button', { name: 'So 24.1.' }).click();
    await A.clock.runFor(1000); await A.waitForTimeout(200); await B.clock.runFor(31000);
    await tab(B, 'Plan'); await B.getByRole('button', { name: /Bagels/ }).click(); await sees(B, 'Dafür: Anna'); await B.getByRole('button', { name: /Dafür/ }).click(); await sees(B, 'Dafür: Anna, Beat'); await shot(B, '09-abstimmen-dunkel');
    await B.getByRole('button', { name: 'Schliessen' }).click();
  });
  await step('KI-Ideen kopieren und einfügen', async () => {
    await A.getByRole('button', { name: /mit KI holen/ }).click(); await A.getByRole('button', { name: 'Auftrag kopieren' }).click(); await sees(A, 'Kopiert.');
    const clip = await A.evaluate(() => navigator.clipboard.readText()); assert.match(clip, /JSON-Array/); assert.ok(!clip.includes(KEY) && !clip.includes('Anna'));
    await A.getByLabel('Antwort der KI').fill('Hier:\n```json\n[{"titel":"Käsekeller","ort":"Montréal","beschreibung":"Probieren","kategorien":["indoor","essen"]},{"titel":"<img src=x onerror=alert(1)>","ort":"Montréal","kategorien":["indoor","essen"]}]\n```');
    await A.getByRole('button', { name: 'Ideen prüfen' }).click(); await shot(A, '10-ki'); await A.getByRole('button', { name: '2 übernehmen' }).click(); await sees(A, 'Käsekeller');
  });
  await step('Karte: Pins, Tagesfilter, Standort, Suche', async () => {
    await tab(A, 'Karte'); await A.locator('.leaflet-marker-icon').first().waitFor(); await A.waitForTimeout(300); const all = await A.locator('.leaflet-marker-icon').count(); assert.ok(all >= 4, `Pins: ${all}`); await shot(A, '11-karte');
    await A.getByRole('button', { name: 'Sa 23.1.' }).click(); assert.equal(await A.locator('.leaflet-marker-icon').count(), 1); await A.locator('.leaflet-marker-icon').click(); await sees(A, 'Testarena'); await shot(A, '12-karte-tag');
    await A.getByRole('button', { name: 'Schliessen' }).click(); await A.getByRole('button', { name: 'Eigenen Standort' }).click(); await A.locator('path.leaflet-interactive').first().waitFor();
    await A.getByRole('button', { name: 'Ort suchen' }).click(); await A.getByLabel('Name oder Adresse').fill('Test'); await A.getByRole('dialog').getByRole('button', { name: 'Ort suchen' }).click(); await A.clock.runFor(1500); await A.getByRole('button', { name: /1 Rue Test/ }).click(); await A.getByRole('button', { name: 'In den Plan' }).waitFor();
  });
  await step('Buchung und Notfallseite', async () => {
    await more(A, /Buchungen/); await shot(A, '13-buchungen'); await A.getByRole('button', { name: /Unterkunft Québec/ }).click(); await A.getByRole('textbox', { name: 'Adresse', exact: true }).fill('1 Rue Test, Québec'); await A.getByLabel('ab', { exact: true }).fill('16:00'); await A.getByRole('button', { name: 'Speichern' }).click();
    await more(A, /Notfall/); await sees(A, '1 Rue Test, Québec'); assert.deepEqual(await A.locator('a.call').evaluateAll((x) => x.map((y) => y.getAttribute('href'))), ['tel:911', 'tel:811', 'tel:+41800247365']); await shot(A, '14-notfall');
    await tab(A, 'Heute'); await sees(A, 'Check-in: Unterkunft Québec City');
  });
  await step('Ausgaben: teilen, CHF, Schulden', async () => {
    await more(A, /Ausgaben/); await A.getByRole('button', { name: 'Ausgabe hinzufügen' }).last().click(); await A.getByLabel('Wofür?').fill('Tanken'); await A.getByLabel('Betrag in CAD').fill('90,50'); await A.getByRole('button', { name: 'Speichern' }).click();
    await sees(A, 'Beat → Anna'); await sees(A, '45.25 CAD ≈ 27.15 CHF'); await sees(A, '≈ 54.30 CHF'); await shot(A, '15-ausgaben');
    await A.getByRole('button', { name: 'Bezahlt' }).click(); await sees(A, 'Alles ausgeglichen');
  });
  await step('Wetter, Packliste, Teilen, Einstellungen', async () => {
    await more(A, /Wetter/); await A.getByRole('link', { name: /511/ }).waitFor(); await A.waitForTimeout(200); await shot(A, '16-wetter');
    await more(A, /Packliste/); await A.getByLabel('Wollsocken').check(); await sees(A, '1 von 3'); await shot(A, '17-packliste');
    await more(A, /Freunde/); assert.equal(await A.getByLabel('Einladungslink').inputValue(), `${base}/#k=${KEY}`); await shot(A, '18-teilen');
    await more(A, /Darstellung/); await A.getByRole('button', { name: 'Dunkel' }).click(); await shot(A, '19-einstellungen-dunkel'); await A.getByRole('button', { name: /Québec City/ }).click(); await A.getByLabel('Bis', { exact: true }).fill('2027-01-23'); await A.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click(); await sees(A, '19.1. bis 23.1.');
    await tab(A, 'Karte'); await A.waitForTimeout(300); await shot(A, '20-karte-dunkel'); assert.ok(await A.evaluate(async () => (await (await caches.open('osm-kacheln')).keys()).length) > 0, 'Kacheln im Offline-Speicher');
    await A.goBack(); await A.getByRole('heading', { name: 'Reise & Darstellung' }).waitFor();
  });
  await step('Kalender-Export', async () => {
    await tab(A, 'Mehr'); const d = A.waitForEvent('download'); await A.getByRole('button', { name: /Kalender/ }).click(); const f = await d; assert.equal(f.suggestedFilename(), 'kanada-reise.ics');
    const t = await readFile(await f.path(), 'utf8'); assert.match(t, /DTSTART:20270124T000000Z/); assert.match(t, /Testspiel/);
  });
  await step('Offline: neu laden, bearbeiten, später synchronisieren', async () => {
    await A.evaluate(() => navigator.serviceWorker.ready); await A.clock.runFor(1000); await A.waitForTimeout(300);
    await a.ctx.setOffline(true); await A.reload(); await sees(A, 'Offline.'); await tab(A, 'Plan'); await A.getByRole('button', { name: 'Termin', exact: true }).click(); await A.getByLabel('Titel').fill('Offline erfasst'); await A.getByRole('button', { name: 'Speichern' }).click(); await sees(A, 'Offline erfasst');
    await A.reload(); await tab(A, 'Mehr'); await sees(A, '1 Änderung wartet'); await shot(A, '21-offline');
    assert.ok(![...db.values()].some((x) => x.data.title === 'Offline erfasst'));
    await a.ctx.setOffline(false); await A.clock.runFor(2000); await sees(A, 'Synchronisiert ·'); assert.ok([...db.values()].some((x) => x.data.title === 'Offline erfasst'));
    await B.clock.runFor(31000); await tab(B, 'Plan'); await sees(B, 'Offline erfasst');
  });
  await step('Fehlerhafter Eintrag blockiert andere nicht', async () => {
    rejectId = 'Kaputt'; await a.ctx.setOffline(true);
    for (const t of ['Kaputt', 'Gesund']) { await tab(A, 'Plan'); await A.getByRole('button', { name: 'Termin', exact: true }).click(); await A.getByLabel('Titel').fill(t); await A.getByRole('button', { name: 'Speichern' }).click(); }
    await a.ctx.setOffline(false); await A.clock.runFor(2000); await A.waitForTimeout(400); assert.ok([...db.values()].some((x) => x.data.title === 'Gesund')); assert.ok(![...db.values()].some((x) => x.data.title === 'Kaputt'));
  });
  const wait = async (p, ms = 31000) => { await p.clock.runFor(ms); await p.waitForTimeout(250); };
  const has = (t) => [...db.values()].some((x) => x.data.title === t);
  const add = async (p, t) => { await tab(p, 'Plan'); await p.getByRole('button', { name: 'Termin', exact: true }).click(); await p.getByLabel('Titel').fill(t); await p.getByRole('button', { name: 'Speichern' }).click(); await wait(p, 1000); };
  rejectId = '';
  await step('Freigabe einschalten: erstes Gerät ist sofort dabei', async () => {
    assert.equal(gate.dev.size, 0, 'ausgeschaltet meldet sich niemand an'); A.on('dialog', (d) => d.accept());
    await more(A, /Geräte/); await shot(A, '22-geraete-aus'); await A.getByRole('button', { name: 'Freigabe einschalten' }).click(); await sees(A, 'Dieses Gerät'); await add(A, 'Nach Einschalten'); assert.ok(has('Nach Einschalten'));
  });
  await step('Bestehendes Handy fragt von selbst an und wird zugelassen', async () => {
    await b.ctx.setOffline(true); await add(B, 'Beat wartet'); await b.ctx.setOffline(false); await wait(B); await sees(B, 'Fast geschafft'); assert.ok(!has('Beat wartet')); await shot(B, '23-wartet-dunkel-320');
    await b.ctx.setOffline(true); await B.reload(); await sees(B, 'Freigabe wird geprüft'); assert.ok(!(await B.content()).includes('Beat wartet'), 'auch offline nichts sichtbar'); assert.equal(await B.getByRole('navigation').count(), 0); await b.ctx.setOffline(false); await wait(B, 6000);
    await wait(A, 6000); const q = A.getByRole('region', { name: 'Anfrage von Beat' }); const code = await q.locator('.code').innerText(); assert.ok((await B.locator('.code').innerText()) === code, 'gleiche Nummer'); await shot(A, '24-anfrage');
    await q.getByRole('button', { name: 'Zulassen' }).click(); await sees(A, 'Beat ist dabei'); await wait(B, 6000); await tab(B, 'Plan'); await sees(B, 'Beat wartet'); assert.ok(has('Beat wartet'), 'wartende Änderung nachgereicht');
  });
  await step('Neues Handy: Name, Nummer, Zulassen, direkt drin', async () => {
    const { ctx, page: C } = await phone(); await C.goto(`${base}/#k=${KEY}`); await C.getByLabel('Dein Name').fill('Carla'); await shot(C, '25-beitreten');
    await wait(C, 61000); assert.equal(await C.getByLabel('Dein Name').inputValue(), 'Carla', 'Eingabe überlebt den Abgleich'); assert.ok(!(await C.content()).includes('Testspiel'));
    await C.getByRole('button', { name: 'Beitritt anfragen' }).click(); await sees(C, 'Fast geschafft'); await shot(C, '26-nummer'); await C.reload(); await sees(C, 'Fast geschafft');
    await wait(A, 6000); await A.getByRole('region', { name: 'Anfrage von Carla' }).getByRole('button', { name: 'Zulassen' }).click(); await wait(C, 6000); await sees(C, 'Nächster Termin');
    await wait(C, 1500); assert.equal([...db.values()].filter((x) => x.data.type === 'member' && x.data.name === 'Carla').length, 1); await ctx.close();
  });
  await step('Fremde ablehnen, verlorenes Handy sperren und wieder zulassen', async () => {
    const { ctx, page: X } = await phone(); await X.goto(`${base}/#k=${KEY}`); await X.getByLabel('Dein Name').fill('Fremd'); await X.getByRole('button', { name: 'Beitritt anfragen' }).click(); await sees(X, 'Fast geschafft');
    await wait(A, 6000); await A.getByRole('region', { name: 'Anfrage von Fremd' }).getByRole('button', { name: 'Ablehnen' }).click(); await wait(X, 6000); await sees(X, 'Kein Zugriff'); await ctx.close();
    await more(A, /Geräte/); await A.getByRole('button', { name: 'Beat sperren' }).click(); await sees(A, 'Gerät gesperrt'); await shot(A, '27-geraete'); await wait(B); await sees(B, 'Kein Zugriff'); assert.equal(await B.getByRole('navigation').count(), 0);
    await A.getByRole('button', { name: 'Beat zulassen' }).click(); await sees(A, 'Gerät zugelassen'); await wait(B, 6000); await tab(B, 'Plan'); await sees(B, 'Offline erfasst');
  });
  await step('Freigabe: offline lesbar, Notausgang', async () => {
    await b.ctx.setOffline(true); await B.reload(); await tab(B, 'Plan'); await sees(B, 'Beat wartet'); await b.ctx.setOffline(false); await wait(B); assert.equal(await B.getByRole('alert').count(), 0);
    gate.on = false; gate.dev.clear(); await wait(B); await wait(A); assert.equal(await A.getByRole('alert').count() + await B.getByRole('alert').count(), 0); await sees(A, 'Freigabe einschalten');
  });
  assert.deepEqual(errors, [], 'Fehler in der Konsole');
  console.log('\nAlle E2E-Schritte bestanden.');
} catch (e) {
  for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: join(shots, `FEHLER-${i}.png`) }).catch(() => {});
  console.error(e, errors); process.exitCode = 1;
} finally { await browser.close(); server.close(); }
