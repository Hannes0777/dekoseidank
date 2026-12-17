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

Der Token wird alle 20 Tage automatisch erneuert (in KV gespeichert).

## Was Insta macht

Die 6 neuesten Posts erscheinen unten auf der Website in der Instagram-Leiste (mit Link zum Post).
Martina postet einfach wie immer, ohne besondere Hashtags.
Die Stücke selbst (Schrank, Inspiration, Produktseiten) pflegt sie im CMS unter `/admin`.
