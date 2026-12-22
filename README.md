# Kanada-Reise

Gemeinsamer Reiseplan als Web-App fürs Handy: Plan, Karte, Ideen, Abstimmung, Ausgaben, Wetter, Buchungen, Packliste und Notfallseite. Läuft offline, braucht kein Konto (Anmeldung per Mail-Code ist optional) und nutzt nur Gratis-Dienste.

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

Wer den Link hat, sieht und bearbeitet alles. Also nur direkt an Mitreisende senden.

### 3. Als App installieren

- **iPhone:** Link in Safari öffnen → Teilen → «Zum Home-Bildschirm». Fragt die App danach nach dem Link, ihn dort einmal einfügen.
- **Android:** Link in Chrome öffnen → Menü ⋮ → «App installieren».

Einmal mit Internet öffnen, danach geht es auch offline. Kartenausschnitte sind offline nur sichtbar, wenn sie vorher angesehen wurden.

Tipp: Erst mit «Ort suchen» erscheint ein Eintrag auf der Karte.

## Anmeldung mit Mail-Code (optional)

Der Einladungslink bleibt nötig, zusätzlich braucht jedes Gerät einmal einen Code per Mail. Hinein kommen nur Adressen auf der Liste `trip_members`. **Die Reihenfolge ist wichtig:** Erst ganz am Schluss wird umgeschaltet, vorher merkt niemand etwas.

Alles in Supabase, Projekt `kanada-trip`:

1. **SQL Editor:** `supabase/01-anmeldung-vorbereiten.sql` ausführen.
2. **SQL Editor:** Mitreisende freigeben (Adressen nie ins Repository schreiben):
   ```sql
   insert into public.trip_members(key_hash, email)
   select key_hash, lower(e) from public.trips, unnest(array['person1@example.com', 'person2@example.com']) e
   on conflict do nothing;
   ```
3. **Authentication → Emails → SMTP Settings:** eigenen Mailversand eintragen. Mit Gmail: Host `smtp.gmail.com`, Port `465`, Benutzer und Absender deine Gmail-Adresse, Passwort ein [App-Passwort](https://myaccount.google.com/apppasswords). Ohne diesen Schritt verschickt Supabase nur an Mitglieder des Projekts.
4. **Authentication → Emails → Templates:** Bei **«Confirm signup»** und **«Magic Link»** den Inhalt durch `<p>Dein Code für die Kanada-Reise: <b>{{ .Token }}</b></p>` ersetzen. Beide sind nötig: Beim ersten Mal kommt die erste Vorlage, danach die zweite.
5. **Authentication → Providers → Email:** «Confirm email» eingeschaltet lassen, «Email OTP Expiration» auf `600` Sekunden, «Email OTP Length» auf `6`.
6. **Authentication → Hooks → Before User Created:** Postgres-Funktion `public.nur_mitreisende` wählen. Damit erhalten fremde Adressen weder ein Konto noch eine Mail.
7. Branch nach `main` übernehmen. In der App unter **Mehr → Reise & Darstellung → Anmeldung** testen. Am besten melden sich jetzt schon alle an.
8. **Umschalten:** `supabase/02-einschalten.sql`. Der Befehl verweigert sich, solange sich noch niemand von der Liste angemeldet hat.

**Zurückschalten:** `supabase/03-ausschalten.sql`, wirkt sofort. **Person entfernen:** `delete from public.trip_members where email = '…';`, wirkt bei der nächsten Synchronisation. Was auf ihrem Gerät schon gespeichert ist, bleibt dort.

Auf dem iPhone hat die App auf dem Home-Bildschirm einen eigenen Speicher: zuerst installieren, dann dort anmelden.

## Entscheidungen

- **GitHub Pages statt Vercel:** gratis, ohne weiteres Konto.
- **Reisedaten nur in der Datenbank:** Code und Repository sind öffentlich und enthalten darum weder Reiseplan noch Schlüssel. Die Tests nutzen eine fiktive Reise.
- **Schlüssel:** Der Teil nach `#` wird beim Laden der Seite nicht übertragen. Die App sendet ihn nur an `trip_sync`; in der Datenbank liegt nur der SHA-256. Er bleibt in der Adresszeile, damit das iPhone-Icon ihn übernimmt.
- **Anmeldung:** Der Server prüft bei jedem Zugriff Link, Code-Sitzung und Liste. Passwort-Sitzungen zählen nicht, sonst könnte jemand für eine freigegebene Adresse vorab ein Passwort setzen. Netzfehler melden niemanden ab, und gespeicherte Pläne bleiben ohne Anmeldung lesbar, damit unterwegs niemand ohne Plan dasteht.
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
