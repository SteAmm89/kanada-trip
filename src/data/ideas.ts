import type { Idea, WithId } from '../lib/types';

/**
 * Kuratierte Winter-Ideen. Bewusst ohne Preise und Öffnungszeiten: vor dem Besuch prüfen.
 * Koordinaten sind ungefähr (nur für die Karte); die Route läuft über Name und Ort.
 */
const make = (stage: string, id: string, title: string, desc: string, tags: string, place?: [string, number?, number?], url?: string): WithId<Idea> => ({
  type: 'idea', id, stage, title, desc, tags: tags.split(' '), url,
  place: place && { name: place[0], lat: place[1], lng: place[2], approx: true },
});

export const IDEAS: WithId<Idea>[] = [
  // Québec City
  make('st_qc', 'c_qc01', 'Deutscher Weihnachtsmarkt', 'Holzhäuschen in der Altstadt. Laut Tourismusbüro 2026 nur bis 23. Dezember.', 'outdoor essen kultur budget', ["Place de l'Hôtel-de-Ville", 46.8139, -71.2082], 'https://www.quebec-cite.com/fr/quoi-faire-quebec/evenements/marche-de-noel-allemand'),
  make('st_qc', 'c_qc02', 'Petit-Champlain & Place Royale', 'Weihnachtlich beleuchtete Gassen in der Unterstadt, am schönsten in der Dämmerung.', 'outdoor kultur budget', ['Quartier Petit Champlain', 46.8119, -71.2030]),
  make('st_qc', 'c_qc03', 'Schlittenbahn Dufferin-Terrasse', 'Historische Holzschlitten-Bahn neben dem Château Frontenac. Saisonstart hängt vom Wetter ab.', 'outdoor', ['Terrasse Dufferin', 46.8115, -71.2050], 'https://au1884.ca'),
  make('st_qc', 'c_qc04', 'Montmorency-Wasserfall', 'Teilweise vereister Wasserfall etwas ausserhalb. Zugänge und Seilbahn im Winter prüfen.', 'outdoor', ['Parc de la Chute-Montmorency', 46.8907, -71.1478], 'https://www.sepaq.com/ct/pcm/'),
  make('st_qc', 'c_qc05', 'Musée de la civilisation', 'Geschichte und Kultur Québecs, gut für einen kalten Nachmittag.', 'indoor kultur', ['Musée de la civilisation', 46.8153, -71.2022], 'https://mcq.org'),
  make('st_qc', 'c_qc06', 'Kunstmuseum MNBAQ', 'Kunst aus Québec direkt bei den Plaines d’Abraham.', 'indoor kultur', ['Musée national des beaux-arts du Québec', 46.8009, -71.2249], 'https://www.mnbaq.org'),
  make('st_qc', 'c_qc07', 'Eislaufen Place D’Youville', 'Eisbahn vor dem Stadttor Saint-Jean. Betrieb und Schlittschuhmiete prüfen.', 'outdoor budget', ["Place D'Youville", 46.8127, -71.2148]),
  make('st_qc', 'c_qc08', 'Fähre nach Lévis', 'Kurze Überfahrt zwischen Eisschollen mit Blick auf die Altstadt.', 'outdoor budget', ['Traverse Québec-Lévis', 46.8120, -71.2016], 'https://www.traversiers.com'),
  make('st_qc', 'c_qc09', 'Stadtmauer & Winterspaziergang', 'Rundgang entlang der alten Befestigung. Bei Eis Schuhspikes anziehen.', 'outdoor kultur budget', ['Fortifications de Québec', 46.8118, -71.2125]),
  make('st_qc', 'c_qc10', 'Schnee auf den Plaines d’Abraham', 'Langlaufen, Schneeschuhlaufen oder einfach spazieren, je nach Schneelage.', 'outdoor budget', ["Plaines d'Abraham", 46.8021, -71.2170], 'https://www.ccbn-nbc.gc.ca'),
  make('st_qc', 'c_qc11', 'Grand Marché de Québec', 'Markthalle mit regionalen Produkten: Käse, Ahorn, Cidre.', 'indoor essen', ['Le Grand Marché de Québec', 46.8290, -71.2460], 'https://www.legrandmarchedequebec.com'),
  make('st_qc', 'c_qc12', 'Basilika Notre-Dame de Québec', 'Kathedrale im Herzen der Altstadt. Zu Weihnachten auf Messezeiten achten.', 'indoor kultur budget', ['Basilique-cathédrale Notre-Dame de Québec', 46.8137, -71.2061]),
  make('st_qc', 'c_qc13', 'Poutine probieren', 'Der Klassiker mit Pommes, Käse und Sauce, zum Beispiel rund um die Rue Saint-Jean.', 'indoor essen budget', ['Rue Saint-Jean', 46.8122, -71.2135]),
  make('st_qc', 'c_qc14', 'Nordisches Spa', 'Heiss-kalt-Bäder am Strom, tut nach einem Tag in der Kälte gut. Reservation prüfen.', 'indoor outdoor', ['Strøm spa nordique Québec', 46.7950, -71.2185], 'https://www.stromspa.com'),
  make('st_qc', 'c_qc15', 'Snowtubing Valcartier', 'Grosser Winterpark ausserhalb der Stadt, dazu ein Hallenbad. Saisonstart prüfen.', 'outdoor indoor', ['Village Vacances Valcartier', 46.9500, -71.4700], 'https://www.valcartier.com'),
  // Montréal
  make('st_mtl', 'c_mt01', 'Basilika Notre-Dame', 'Blau-goldener Innenraum in der Altstadt. Besuchszeiten über Weihnachten prüfen.', 'indoor kultur', ['Basilique Notre-Dame de Montréal', 45.5045, -73.5561], 'https://www.basiliquenotredame.ca'),
  make('st_mtl', 'c_mt02', 'Alter Hafen & Eislaufen', 'Winterstimmung am Wasser. Ob die Eisbahn offen ist, vorher prüfen.', 'outdoor', ['Vieux-Port de Montréal', 45.5055, -73.5495], 'https://www.vieuxportdemontreal.com'),
  make('st_mtl', 'c_mt03', 'Aussicht vom Mont Royal', 'Spaziergang zum Belvédère Kondiaronk mit Blick über die Stadt.', 'outdoor budget', ['Belvédère Kondiaronk', 45.5045, -73.5874], 'https://www.lemontroyal.qc.ca'),
  make('st_mtl', 'c_mt04', 'Lac aux Castors', 'Eislaufen, Schlitteln oder Langlauf auf dem Mont Royal, je nach Wetter.', 'outdoor budget', ['Lac aux Castors', 45.4990, -73.5970]),
  make('st_mtl', 'c_mt05', 'Marché Jean-Talon', 'Grosser Markt in Little Italy zum Probieren und Einkaufen.', 'indoor essen budget', ['Marché Jean-Talon', 45.5366, -73.6148]),
  make('st_mtl', 'c_mt06', 'Kunstmuseum MBAM', 'Grosses Kunstmuseum in der Innenstadt.', 'indoor kultur', ['Musée des beaux-arts de Montréal', 45.4986, -73.5794], 'https://www.mbam.qc.ca'),
  make('st_mtl', 'c_mt07', 'Pointe-à-Callière', 'Archäologie und Stadtgeschichte über den Fundamenten der ersten Siedlung.', 'indoor kultur', ['Pointe-à-Callière', 45.5027, -73.5540], 'https://pacmusee.qc.ca'),
  make('st_mtl', 'c_mt08', 'Biodôme', 'Vier Ökosysteme unter einem Dach, warm und familienfreundlich.', 'indoor', ['Biodôme de Montréal', 45.5597, -73.5497], 'https://espacepourlavie.ca/biodome'),
  make('st_mtl', 'c_mt09', 'Unterirdische Stadt (RÉSO)', 'Verbundene Passagen und Läden, praktisch bei grosser Kälte.', 'indoor budget', ['Place Ville Marie', 45.5015, -73.5687]),
  make('st_mtl', 'c_mt10', 'Bagels im Mile End', 'St-Viateur und Fairmount im Direktvergleich, frisch aus dem Holzofen.', 'indoor essen budget', ['St-Viateur Bagel', 45.5226, -73.6021]),
  make('st_mtl', 'c_mt11', 'Smoked Meat bei Schwartz’s', 'Bekanntes Deli am Boulevard Saint-Laurent. Mit Wartezeit rechnen.', 'indoor essen', ["Schwartz's Deli", 45.5163, -73.5776]),
  make('st_mtl', 'c_mt12', 'Poutine bei La Banquise', 'Viele Poutine-Varianten im Plateau.', 'indoor essen budget', ['La Banquise', 45.5253, -73.5747]),
  make('st_mtl', 'c_mt13', 'Oratoire Saint-Joseph', 'Mächtige Kuppelkirche am Hang mit Aussicht.', 'indoor kultur budget', ["L'Oratoire Saint-Joseph du Mont-Royal", 45.4927, -73.6182], 'https://www.saint-joseph.org'),
  make('st_mtl', 'c_mt14', 'Lichter im Quartier des Spectacles', 'Im Winter oft Lichtinstallationen. Programm und Startdatum 2026/27 prüfen.', 'outdoor kultur budget', ['Place des Festivals', 45.5086, -73.5665], 'https://www.quartierdesspectacles.com'),
  make('st_mtl', 'c_mt15', 'Boxing-Day-Bummel', 'Einkaufen in der Rue Sainte-Catherine nach Weihnachten.', 'indoor budget', ['Rue Sainte-Catherine Ouest', 45.5025, -73.5710]),
  make('st_mtl', 'c_mt16', 'Street-Art im Plateau', 'Wandbilder rund um den Boulevard Saint-Laurent, dazu viele Cafés.', 'outdoor kultur budget', ['Boulevard Saint-Laurent', 45.5170, -73.5795]),
  // Mont-Tremblant
  make('st_mt', 'c_tr01', 'Skifahren & Snowboarden', 'Das grosse Skigebiet der Region. Tickets über die Feiertage früh prüfen.', 'outdoor', ['Station Mont Tremblant', 46.2096, -74.5850], 'https://www.tremblant.ca'),
  make('st_mt', 'c_tr02', 'Fussgängerdorf am Abend', 'Bunte Häuser, Lichter und Cafés am Fuss der Piste.', 'outdoor essen budget', ['Village piétonnier de Tremblant', 46.2108, -74.5850]),
  make('st_mt', 'c_tr03', 'Silvesterparty an der Piste', 'Laut Tremblant am 31.12.2026 an der Place des Voyageurs, mit Drohnenshow und Musik. Programm prüfen.', 'outdoor kultur budget', ['Place des Voyageurs', 46.2118, -74.5852], 'https://www.tremblant.ca/things-to-do/events/new-year-eve-party'),
  make('st_mt', 'c_tr04', 'Scandinave Spa', 'Nordische Bäder im Wald. Reservation und Mindestalter prüfen.', 'indoor outdoor', ['Scandinave Spa Mont-Tremblant', 46.1860, -74.5640], 'https://www.scandinave.com/mont-tremblant/'),
  make('st_mt', 'c_tr05', 'Hundeschlittenfahrt', 'Mit einem lokalen Anbieter durch den Wald. Frühzeitig buchen, Tierwohl beim Anbieter erfragen.', 'outdoor'),
  make('st_mt', 'c_tr06', 'Schneeschuhtour im Nationalpark', 'Verschneite Wege im Parc national du Mont-Tremblant. Strassenlage und Zugang prüfen.', 'outdoor budget', ['Parc national du Mont-Tremblant, Secteur de la Diable', 46.3300, -74.5200], 'https://www.sepaq.com/pq/mot/'),
  make('st_mt', 'c_tr07', 'Langlauf Domaine Saint-Bernard', 'Loipen und Schneeschuhwege nahe beim Resort.', 'outdoor', ['Domaine Saint-Bernard', 46.2010, -74.5510], 'https://www.domainesaintbernard.org'),
  make('st_mt', 'c_tr08', 'Le P’tit Train du Nord', 'Winterspaziergang oder Langlauf auf der alten Bahnlinie.', 'outdoor budget', ["Parc linéaire Le P'tit Train du Nord, Mont-Tremblant", 46.1190, -74.5970], 'https://ptittraindunord.com'),
  make('st_mt', 'c_tr09', 'Panorama-Gondel', 'Aussicht vom Gipfel auch ohne Ski. Betrieb für Fussgänger prüfen.', 'outdoor', ['Télécabine Express, Tremblant', 46.2125, -74.5845], 'https://www.tremblant.ca'),
  make('st_mt', 'c_tr10', 'Eislaufen im Resort', 'Natureis hängt vom Wetter ab. Ort und Schlittschuhmiete im Resort erfragen.', 'outdoor budget', ['Lac Miroir, Mont-Tremblant', 46.2085, -74.5870]),
  make('st_mt', 'c_tr11', 'Aquaclub La Source', 'Hallenbad beim Fussgängerdorf, gut bei sehr tiefen Temperaturen.', 'indoor', ['Aquaclub La Source', 46.2090, -74.5868]),
  make('st_mt', 'c_tr12', 'BeaverTails', 'Warmes, flaches Gebäck mit Belag, ein kanadischer Klassiker nach dem Skifahren.', 'outdoor essen budget', ['Queues de Castor, Tremblant', 46.2110, -74.5851]),
  make('st_mt', 'c_tr13', 'Bier aus der Mikrobrauerei', 'La Diable im Fussgängerdorf braut selbst.', 'indoor essen', ['Microbrasserie La Diable', 46.2100, -74.5860]),
  make('st_mt', 'c_tr14', 'Bummel in Saint-Jovite', 'Ortszentrum mit Cafés, Bäckereien und Läden, ruhiger als das Resort.', 'indoor essen budget', ['Rue de Saint-Jovite, Mont-Tremblant', 46.1185, -74.5960]),
  make('st_mt', 'c_tr15', 'Fondue- und Spielabend', 'Gemütlich in der Unterkunft kochen und spielen, vor allem wenn es draussen stürmt.', 'indoor essen budget'),
];
