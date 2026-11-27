# Deko sei Dank – Website

Website für **Deko sei Dank** (Martina Ehmann), Verkaufsschrank im Hau 14, Rudersberg-Mannenberg.
Statische Seite, veröffentlicht über GitHub Pages (Workflow `.github/workflows/pages.yml` veröffentlicht diesen Ordner).

## Aufbau

```
index.html            Startseite
produkt.html          Detailseite für ein Stück (produkt.html?id=…)
impressum.html        Impressum (Umsatzsteuer-Angabe noch offen!)
datenschutz.html      Datenschutz
404.html              Fehlerseite
admin/                Sveltia CMS (für Martina)
daten/produkte.json   alle Stücke  ┐
daten/termine.json    Märkte       ├ werden im CMS gepflegt
daten/allgemein.json  Kontakt etc. ┘
css/  js/  fonts/  fotos/
```

Die Worker-Logik (Formular-Mails, Insta-Leiste) liegt eine Ebene höher in `../worker/`.

## Lokal starten

VS Code → Rechtsklick auf `index.html` → *Open with Live Server*.

## CMS (wie bei den anderen Seiten)

- Erreichbar unter `/admin` (z. B. https://hannes0777.github.io/dekoseidank/admin/)
- Login läuft über einen eigenen Auth-Worker: `cms-auth-dekoseidank` aus `sveltia-cms-auth` deployen,
  Adresse steht in `admin/config.yml` bei `base_url`
- Martina pflegt dort: **Meine Stücke** (Fotos, Preis, im Schrank/verkauft, Art, Saison, Texte),
  **Märkte & Termine**, **Allgemein** (Telefon, E-Mail, Hinweis oben, Über-mich-Text, Foto)
- Handyfotos werden beim Hochladen automatisch auf 1600 px verkleinert und als WebP gespeichert
- Nach dem Speichern ist die Änderung nach ca. 1 Minute online

## Formular & Instagram

Siehe `../worker/README.md`. Danach in `js/main.js` `CONFIG.API_URL` eintragen.
Ohne Worker öffnet das Formular das Mailprogramm (an die E-Mail aus „Allgemein“).

## Domain dekoseidank.de (kurz vor Weihnachten)

1. Repo → Settings → Pages → Custom domain: `dekoseidank.de` → Save
2. Beim Domain-Anbieter DNS setzen:
   - `A`-Records für `@`: 185.199.108.153 · 185.199.109.153 · 185.199.110.153 · 185.199.111.153
   - `CNAME` für `www`: `hannes0777.github.io`
3. „Enforce HTTPS“ anhaken, sobald verfügbar
4. Im Worker `ALLOWED_ORIGINS` passt schon; im CMS-Auth-Worker die Domain ggf. ergänzen

Canonical, Social-Vorschau, robots.txt und sitemap.xml zeigen bereits auf `https://dekoseidank.de/`.

## Noch offen

- [ ] Telefon / E-Mail im CMS unter „Allgemein“ eintragen
- [ ] Preise und Texte der Stücke (aktuell `[PREIS] €` / `[Text von Martina]`)
- [ ] Umsatzsteuer-Angabe im Impressum
- [ ] Logo (ersetzt das Schrift-Logo `.logo`)
- [ ] Foto von Martina (CMS → Allgemein)
- [ ] Original-Fotos statt Bildschirmfotos (einfach im CMS austauschen)
- [ ] Worker deployen (Formular), nach Weihnachten Insta verbinden
- [ ] Google-Unternehmensprofil + QR-Code auf dem Flyer → neue Seite
