# Deko sei Dank – Website

Website für **Deko sei Dank** (Martina Ehmann), Verkaufsschrank im Hau 14, Rudersberg-Mannenberg.
Statische Seite für GitHub Pages, gleicher Aufbau wie die anderen Webdesign.Ehmann-Seiten.

## Aufbau

```
index.html          Startseite (alle Abschnitte)
impressum.html      Impressum (Platzhalter ausfüllen!)
datenschutz.html    Datenschutz (Platzhalter ausfüllen!)
css/style.css       Alle Styles – Farben & Schriften oben als Variablen
js/main.js          Lädt daten.json, baut Karten/Galerie/Termine, Filter, Formular, Handy-Menü
daten/daten.json    ALLE Inhalte, die sich ändern (Schrank, Inspiration, Termine, Feed)
fotos/              Bilder (aktuell Bildschirmfotos von Insta → später Originale)
```

## Lokal starten (VS Code)

`daten.json` wird per `fetch` geladen – das klappt nicht, wenn man `index.html` einfach doppelklickt.
→ Extension **Live Server** installieren, Rechtsklick auf `index.html` → *Open with Live Server*.

## Inhalte ändern

Alles in `daten/daten.json`:
- **schrank** – was gerade im Schrank ist (`"verkauft": true` → Schild „Verkauft“)
- **inspiration** – Galerie; `art` muss in `arten` stehen, `saison` in `saisons` (oder `"Ganzjährig"`)
- **termine** – Märkte
- **feed** – Instagram-Leiste unten
- **saisonHinweis** – das grüne Schild ganz oben

## Online stellen

1. Neues Repo `dekoseidank` anlegen, Ordner pushen
2. Settings → Pages → Branch `main` / root
3. Domain `dekoseidank.de`: Datei `CNAME` mit `dekoseidank.de` anlegen + DNS beim Domain-Anbieter auf GitHub Pages zeigen lassen

## Noch offen

- [ ] Logo einbauen (statt Schrift-Logo in `.logo`)
- [ ] Foto von Martina (`.about-photo`)
- [ ] Platzhalter: [PREIS], [DATUM], [TELEFON], [E-MAIL], Blumenacker-Saison, Text „Über mich“
- [ ] Impressum + Datenschutz fertig machen
- [ ] Original-Fotos statt Bildschirmfotos
- [ ] Formular an Worker anbinden: `CONFIG.FORM_ENDPOINT` in `js/main.js` (sonst öffnet sich das Mailprogramm → dann `CONFIG.FORM_MAIL` eintragen)
- [ ] **Nach Weihnachten:** Instagram-Anbindung (siehe unten)
- [ ] Google-Unternehmensprofil „Deko sei Dank“ + QR-Code auf dem Flyer auf die neue Seite

## Instagram-Anbindung (nach Weihnachten)

1. Insta-Konto von Martina auf **Professionell** (Creator/Unternehmen) umstellen
2. Meta-App anlegen (*Instagram API with Instagram Login*), Token holen
3. Cloudflare Worker (in `website-factory-workers`):
   - Cron alle 30 min: neueste Posts holen (`/me/media?fields=id,caption,media_type,media_url,permalink,timestamp`)
   - nach Hashtags sortieren:
     - `#imschrank` → `schrank` (steht „verkauft“ in der Beschreibung → `verkauft: true`)
     - `#kranz` `#gesteck` `#strauss` `#holzdeko` `#filz` → `inspiration.art`
     - `#fruehling` `#sommer` `#herbst` `#winter` → `inspiration.saison`
     - `#termin` → `termine`
     - neueste 6 Fotos → `feed`
   - Ergebnis als JSON in KV speichern und unter `/daten` ausliefern (gleiche Struktur wie `daten.json`)
   - Token alle ~50 Tage automatisch verlängern (`/refresh_access_token`)
4. In `js/main.js` `CONFIG.DATEN_URL` auf die Worker-Adresse stellen – fertig.
