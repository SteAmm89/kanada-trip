# Kanada-Reise

Gemeinsamer Reiseplan als Web-App fürs Handy: Plan, Karte, Ideen, Abstimmung, Ausgaben, Wetter, Buchungen, Packliste und Notfallseite. Läuft offline, braucht kein Konto und nutzt nur Gratis-Dienste.

## Anleitung fürs Handy

### 1. GitHub Pages einschalten (einmalig)

1. In diesem Repository **Settings → Pages** öffnen.
2. Bei **Source** «GitHub Actions» wählen.
3. Unter **Actions** den Ablauf «Veröffentlichen» öffnen und «Run workflow» antippen, falls er noch nicht grün ist.

Adresse der App: `https://steamm89.github.io/kanada-trip/`. Jede Änderung auf `main` wird danach automatisch veröffentlicht. Das Repository muss öffentlich sein, sonst ist GitHub Pages nicht gratis.

### 2. Einladungslink erstellen und teilen

1. Den geheimen Schlüssel anhängen: `https://steamm89.github.io/kanada-trip/#k=SCHLÜSSEL`. Er steht bewusst nicht in diesem Repository.
2. Link öffnen, Namen eingeben.
3. In der App: **Mehr → Freunde einladen → Link teilen**.

Ohne Gerätefreigabe sieht und bearbeitet jede Person mit dem Link alles. Also nur direkt an Mitreisende senden.

### Gerätefreigabe (optional)

**Mehr → Geräte → Freigabe einschalten.** Dieses Handy ist dann sofort dabei. Jedes andere zeigt eine Nummer, die jemand auf einem freigegebenen Handy vergleicht und mit «Zulassen» bestätigt, einmal pro Gerät. Verlorene Handys lassen sich dort sperren. Ohne Freigabe zeigt die App nichts an, auch wenn der Plan schon geladen war. Ein Handy, das offline bleibt, erfährt von der Sperre allerdings nichts.

- Auf dem iPhone hat die App auf dem Home-Bildschirm einen eigenen Speicher und zählt als eigenes Gerät: zuerst installieren, dann beitreten.
- Einrichtung der Datenbank (einmalig): `supabase/geraetefreigabe.sql`. Notausgang, falls alle Geräte verloren sind: `supabase/geraetefreigabe-aus.sql`.

### 3. Als App installieren

- **iPhone:** Link in Safari öffnen → Teilen → «Zum Home-Bildschirm». Fragt die App danach nach dem Link, ihn dort einmal einfügen.
- **Android:** Link in Chrome öffnen → Menü ⋮ → «App installieren».

Einmal mit Internet öffnen, danach geht es auch offline. Kartenausschnitte sind offline nur sichtbar, wenn sie vorher angesehen wurden.

Tipp: Erst mit «Ort suchen» erscheint ein Eintrag auf der Karte.

## Entscheidungen

- **GitHub Pages statt Vercel:** gratis, ohne weiteres Konto.
- **Reisedaten nur in der Datenbank:** Code und Repository sind öffentlich und enthalten darum weder Reiseplan noch Schlüssel. Die Tests nutzen eine fiktive Reise.
- **Schlüssel:** Der Teil nach `#` wird beim Laden der Seite nicht übertragen. Die App sendet ihn nur an `trip_sync`; in der Datenbank liegt nur der SHA-256. Er bleibt in der Adresszeile, damit das iPhone-Icon ihn übernimmt.
- **Gerätefreigabe statt Passwort oder Mail-Code:** kein Mailversand, kein Konto. Jedes Gerät hat ein zufälliges Geheimnis, in der Datenbank liegt nur dessen SHA-256. Der Server prüft Link und Gerät bei jedem Zugriff. Alle freigegebenen Geräte dürfen zulassen und sperren, das eigene aber nicht, so bleibt immer eines übrig.
- **Konflikte:** Pro Eintrag gewinnt die neuere Änderung. Stimmen und Packhäkchen sind eigene Einträge pro Person und überschreiben sich nicht. Löschen markiert nur, darum gibt es «Rückgängig».
- **Aktualisierung:** Beim Öffnen, nach jeder Änderung und alle 30 Sekunden, solange die App sichtbar ist.
- **Zeiten** sind immer Ortszeit der Reise, egal wie das Handy eingestellt ist. Am Reisetag zählt die neue Etappe.
- **Ideen** enthalten keine Preise oder Öffnungszeiten und sind mit «Bitte prüfen» markiert. Datumsangaben zu Weihnachtsmarkt und Silvesterparty stammen von den Tourismusseiten (Stand 22.12.2026). «Budget» heisst: voraussichtlich günstig. Kartenpunkte der Ideen sind ungefähr, die Route läuft über den Namen.
- **Ein Tipp in den Plan** legt die Idee auf heute (falls ihr dort seid), sonst auf den ersten Tag der Etappe. «Tag ändern» erscheint direkt danach.
- **KI-Auftrag** enthält Etappen und Termintitel, aber keine Namen, Buchungen oder den Schlüssel.
- **Ausgaben** werden gleichmässig unter den gewählten Personen geteilt, auf den Cent genau.
- **Kalender-Export** ist eine Momentaufnahme. Termine ohne Ende dauern 1 Stunde, ohne Zeit sind sie ganztägig.

## Gratis-Dienste und Grenzen

| Dienst | Zweck | Hinweis |
| --- | --- | --- |
| GitHub Pages | Hosting | gratis für öffentliche Repositories |
| Supabase Free | Synchronisation | pausiert nach etwa einer Woche ohne Zugriff; im Dashboard mit «Restore» wecken |
| OpenStreetMap, Nominatim | Karte, Ortssuche | Suche nur auf Knopfdruck, max. 1 pro Sekunde |
| Open-Meteo | Wetter | bis 16 Tage voraus, nicht kommerziell; Tageslimit pro IP-Adresse, bei Fehler neuer Versuch alle 2 Minuten |
| Frankfurter | CAD → CHF | Referenzkurs, nicht der Kurs deiner Karte |

## Entwicklung

```bash
npm install
npm run dev
npm test         # Logik
npm run test:db  # Datenbankregeln auf einem lokalen Wegwerf-Postgres
npm run build
npm run e2e      # Handy-Abläufe mit Testdaten, Screenshots in e2e/screenshots (braucht Playwright)
```

**Neuer Schlüssel** (falls der Link in falsche Hände gerät): `npm run schluessel -- "ALTER_SCHLÜSSEL"` zeigt einen neuen Link und das SQL für den Supabase-SQL-Editor. Alle Daten bleiben, der alte Link wird ungültig.
