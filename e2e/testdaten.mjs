// Fiktive Testreise. Echte Reisedaten gehören nur in die Datenbank, nie ins Repository.
const ev = (title, date, cat, extra = {}) => ({ type: 'event', title, date, cat, ...extra });
const bk = (title, inDate, outDate) => ({ type: 'booking', kind: 'unterkunft', title, inDate, outDate });
const pk = (title) => ({ type: 'pack', cat: 'Kleidung', title });
export const seed = {
  cfg: { type: 'cfg', title: 'Kanada-Reise', tz: 'America/Toronto' },
  st_qc: { type: 'stage', name: 'Québec City', from: '2027-01-19', to: '2027-01-22', lat: 46.8139, lng: -71.208 },
  st_mtl: { type: 'stage', name: 'Montréal', from: '2027-01-22', to: '2027-01-25', lat: 45.5019, lng: -73.5674 },
  st_mt: { type: 'stage', name: 'Mont-Tremblant', from: '2027-01-25', to: '2027-01-29', lat: 46.2096, lng: -74.585 },
  ev_1: ev('Ankunft in Montréal', '2027-01-19', 'fahrt', { place: { name: 'Testflughafen', lat: 45.4577, lng: -73.7497, approx: true } }),
  ev_2: ev('Weiterreise', '2027-01-19', 'fahrt'),
  ev_3: ev('Testfest', '2027-01-22', 'familie'),
  ev_4: ev('Testspiel', '2027-01-23', 'sport', { start: '19:00', doors: '17:30', place: { name: 'Testarena', address: 'Montréal', lat: 45.4961, lng: -73.5693, approx: true } }),
  ev_5: ev('Fahrt', '2027-01-25', 'fahrt'),
  bk_1: bk('Unterkunft Québec City', '2027-01-19', '2027-01-22'),
  bk_2: bk('Unterkunft Montréal', '2027-01-22', '2027-01-25'),
  bk_3: bk('Unterkunft Mont-Tremblant', '2027-01-25', '2027-01-29'),
  pk_1: pk('Winterjacke'), pk_2: pk('Wollsocken'), pk_3: pk('Mütze'),
};
