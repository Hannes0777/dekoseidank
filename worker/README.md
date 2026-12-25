# dekoseidank-api (Cloudflare Worker)

Ein Worker für zwei Aufgaben:

| Pfad | Was |
|---|---|
| `POST /anfrage` | Anfrage-Formular → E-Mail an Martina (Resend), Antworten gehen direkt an die Absender-Mail |
| `GET /daten` | die neuesten 6 Insta-Posts für die Leiste unten |
| Cron alle 30 min | holt neue Insta-Posts, erneuert den Token automatisch |

## Einmal einrichten (Terminal im Ordner `worker/`)

```bash
npx wrangler login
npx wrangler kv namespace create DATEN      # ausgegebene id in wrangler.toml eintragen
npx wrangler secret put RESEND_API_KEY      # Key aus resend.com -> API Keys
# in wrangler.toml MAIL_TO (Martinas Mail) und ggf. MAIL_FROM anpassen
npx wrangler deploy
```

Danach steht da eine Adresse wie `https://dekoseidank-api.<dein-name>.workers.dev`.
→ In `dekoseidank/js/main.js` bei `CONFIG.API_URL` eintragen, committen, pushen. Fertig, das Formular schickt Mails.

Testen: `npx wrangler tail` zeigt Logs live.

## Instagram verbinden (nach Weihnachten)

1. Martinas Insta → Einstellungen → Kontotyp → **Professionelles Konto** (Creator oder Unternehmen)
2. developers.facebook.com → App erstellen → Produkt **Instagram** → *API setup with Instagram login*
3. Martinas Konto als Tester hinzufügen / verbinden → **Access Token generieren** (Long-lived, 60 Tage)
4. `npx wrangler secret put IG_TOKEN` → Token einfügen
5. Warten (max. 30 min) oder sofort auslösen: Cloudflare Dashboard → Worker → Triggers → Cron „Trigger“
6. `https://dekoseidank-api.<dein-name>.workers.dev/daten` aufrufen → JSON mit Posts? Läuft.
7. GitHub → Repo → Settings → Secrets and variables → Actions → Tab **Variables**:
   - `API_URL` = `https://dekoseidank-api.<dein-name>.workers.dev`
   - optional `IMPORT_AB` = z. B. `2026-12-24` (ältere Posts werden dann nicht übernommen; leer = die letzten 12 Posts kommen beim ersten Lauf alle rein)
8. GitHub → Actions → „Instagram -> Beispiele“ → *Run workflow* zum Testen. Danach läuft es alle 30 Minuten von selbst.

Der Token wird alle 20 Tage automatisch erneuert (in KV gespeichert).

## Instagram: läuft seit 25.12.2026 über Behold

Die Meta-App und der `IG_TOKEN` oben sind dafür nicht nötig. Die GitHub Action liest alle 3 Stunden den JSON-Feed
aus Behold (Adresse: `BEHOLD_URL` in `scripts/insta-import.mjs`). Gratis-Tarif: 6 neueste Posts, 1 Aktualisierung pro Tag.
Posts ohne Text und Posts vor `IMPORT_AB` werden nicht übernommen.
Ändert Martina ihr Insta-Passwort, muss die Quelle in Behold neu freigegeben werden.

## Was Insta macht

- **Jeder neue Post wird automatisch ein neues Beispiel** auf der Website (GitHub Action `.github/workflows/instagram.yml`,
  Skript `scripts/insta-import.mjs`). Fotos (auch alle Bilder eines Karussells) werden ins Repo kopiert,
  danach wird die Seite neu veröffentlicht. Dauert nach dem Posten höchstens ca. 1 Stunde.
- So postet Martina:
  ```
  Osterkranz mit Moos
  Gebunden aus Weidenzweigen, Moos und kleinen Eiern.
  Material: Weide, Moos, Wachteleier
  #kranz #frühling
  ```
  **Erste Zeile = Name**, der Rest = Beschreibung (Hashtags fliegen raus), eine Zeile `Material: …` = Materialien.
- **Kategorien per Hashtag** (auch mehrere): `#kranz` → Kränze, `#gesteck` → Gestecke, `#strauss` → Sträuße,
  `#holz` → Holz & Hängedeko, `#filz` / `#feste` → Filz & Feste.
- **Zusammengesetzte Hashtags** gehen auch: `#türkranz`, `#adventskranz` (→ Winter), `#osterkranz` (→ Frühling), `#adventsgesteck`, `#brautstrauß` …
- **`#schrank`**: Das Stück erscheint zusätzlich oben unter „Jetzt im Schrank“ (und auf seiner Seite steht
  „Steht gerade im Schrank“ mit Button zur Anfahrt). Ist es weg, im CMS „Steht gerade im Schrank“ ausschalten.
- **Saison per Hashtag**: `#frühling`, `#sommer`, `#herbst`, `#winter` (ohne Saison-Hashtag: Ganzjährig).
  Weitere Schreibweisen stehen oben in `scripts/insta-import.mjs`.
- Ein Post mit **#nichtaufwebsite** wird nicht übernommen.
- Passt etwas nicht, ändert Martina es im CMS unter `/admin`. Gelöschte Beispiele kommen nicht wieder
  (übernommene Posts stehen in `daten/insta-importiert.json`).
- Die 6 neuesten Posts erscheinen außerdem unten in der Instagram-Leiste.
