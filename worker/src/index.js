/**
 * dekoseidank-api – Cloudflare Worker
 *
 *  POST /anfrage   Anfrage-Formular -> E-Mail an Martina (über Resend)
 *  GET  /daten     die neuesten Insta-Posts für die Leiste unten (JSON)
 *  GET  /posts     die neuesten Insta-Posts mit allen Bildern – daraus macht die
 *                  GitHub Action (.github/workflows/instagram.yml) neue Beispiele
 *  cron            holt alle 30 min die neuesten Insta-Posts und legt sie in KV ab
 *
 * Secrets (wrangler secret put …):  RESEND_API_KEY, IG_TOKEN (optional, erst nach Weihnachten)
 * Variablen (wrangler.toml):        MAIL_TO, MAIL_FROM, ALLOWED_ORIGINS
 * KV-Binding:                        DATEN
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/anfrage' && request.method === 'POST') return await anfrage(request, env, cors);
      if (url.pathname === '/daten' && request.method === 'GET') return await daten(env, cors);
      if (url.pathname === '/posts' && request.method === 'GET') return await kvJson(env, 'posts', cors);
      return json({ fehler: 'Nicht gefunden' }, 404, cors);
    } catch (err) {
      console.error(err);
      return json({ fehler: 'Serverfehler' }, 500, cors);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(instagramAktualisieren(env));
  }
};

/* ---------------- Formular ---------------- */

async function anfrage(request, env, cors) {
  if (!erlaubterUrsprung(request, env)) return json({ fehler: 'Nicht erlaubt' }, 403, cors);

  let d;
  try { d = await request.json(); } catch { return json({ fehler: 'Ungültige Daten' }, 400, cors); }

  // Honeypot: Bots füllen das versteckte Feld aus -> so tun, als ob alles ok wäre
  if (d.website) return json({ ok: true }, 200, cors);

  const feld = (k, max) => String(d[k] ?? '').trim().slice(0, max);
  const name = feld('name', 100);
  const email = feld('email', 150);
  const telefon = feld('telefon', 50);
  const art = feld('art', 60);
  const anlass = feld('anlass', 150);
  const nachricht = feld('nachricht', 3000);

  if (!name || !email || !art || !nachricht) return json({ fehler: 'Bitte alle Pflichtfelder ausfüllen.' }, 400, cors);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ fehler: 'Bitte eine gültige E-Mail-Adresse angeben.' }, 400, cors);

  // einfacher Schutz gegen Massen-Absenden: 1 Anfrage pro 60 s und IP
  const ip = request.headers.get('CF-Connecting-IP') || 'unbekannt';
  if (env.DATEN) {
    const key = 'rl:' + ip;
    if (await env.DATEN.get(key)) return json({ fehler: 'Bitte kurz warten und noch einmal versuchen.' }, 429, cors);
    await env.DATEN.put(key, '1', { expirationTtl: 60 });
  }


  const html = `
    <div style="font-family:Arial,sans-serif;font-size:15px;color:#1F3A2B">
      <h2 style="margin:0 0 12px">Neue Anfrage über die Website 🌸</h2>
      <table cellpadding="6" style="border-collapse:collapse">
        <tr><td><b>Was:</b></td><td>${esc(art)}</td></tr>
        <tr><td><b>Anlass / Termin:</b></td><td>${esc(anlass || '–')}</td></tr>
        <tr><td><b>Name:</b></td><td>${esc(name)}</td></tr>
        <tr><td><b>E-Mail:</b></td><td>${esc(email)}</td></tr>
        <tr><td><b>Telefon:</b></td><td>${esc(telefon || '–')}</td></tr>
      </table>
      <p style="margin:16px 0 4px"><b>Nachricht:</b></p>
      <p style="white-space:pre-wrap;margin:0;background:#F4F5EF;padding:12px;border-radius:8px">${esc(nachricht)}</p>
      <p style="font-size:13px;color:#6b7a6f">Einfach auf diese Mail antworten, dann geht die Antwort direkt an ${esc(name)}.</p>
    </div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: env.MAIL_TO.split(',').map((s) => s.trim()),
      subject: `Anfrage: ${art} – ${name}`,
      html,
      reply_to: email
    })
  });

  if (!res.ok) {
    console.error('Resend-Fehler', res.status, await res.text());
    return json({ fehler: 'Senden fehlgeschlagen' }, 502, cors);
  }
  return json({ ok: true }, 200, cors);
}

/* ---------------- Daten für die Website ---------------- */

async function daten(env, cors) {
  return kvJson(env, 'daten', cors);
}

async function kvJson(env, schluessel, cors) {
  const roh = env.DATEN ? await env.DATEN.get(schluessel) : null;
  if (!roh) return json({ fehler: 'Noch keine Instagram-Daten' }, 404, cors);
  return new Response(roh, {
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
  });
}

/* ---------------- Instagram ---------------- */
// Holt die neuesten Insta-Posts: 6 davon für die Leiste unten auf der Website,
// alle mit sämtlichen Bildern für den automatischen Import als Beispiele.

async function instagramAktualisieren(env) {
  // Token: zuerst aus KV (dort liegt der zuletzt erneuerte), sonst aus dem Secret
  let token = (await env.DATEN.get('ig_token')) || env.IG_TOKEN;
  if (!token) return; // Insta noch nicht verbunden

  // Token läuft nach 60 Tagen ab -> alle ~20 Tage erneuern
  const zuletzt = Number(await env.DATEN.get('ig_token_erneuert')) || 0;
  if (Date.now() - zuletzt > 20 * 24 * 3600 * 1000) {
    const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${token}`);
    if (r.ok) {
      const { access_token } = await r.json();
      if (access_token) {
        token = access_token;
        await env.DATEN.put('ig_token', token);
        await env.DATEN.put('ig_token_erneuert', String(Date.now()));
      }
    } else {
      console.error('Token-Erneuerung fehlgeschlagen', r.status, await r.text());
    }
  }

  const felder = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
  const r = await fetch(`https://graph.instagram.com/me/media?fields=${felder}&limit=12&access_token=${token}`);
  if (!r.ok) {
    console.error('Instagram-Fehler', r.status, await r.text());
    return;
  }
  const { data: posts = [] } = await r.json();

  const feed = posts
    .map((p) => ({
      name: titelAus(p.caption || '') || 'Deko sei Dank auf Instagram',
      bild: p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url,
      link: p.permalink
    }))
    .filter((p) => p.bild)
    .slice(0, 6);

  await env.DATEN.put('daten', JSON.stringify({ aktualisiert: new Date().toISOString(), feed }));

  // Für den Import: bei Karussell-Posts alle Bilder holen (Videos -> Vorschaubild)
  const mitBildern = [];
  for (const p of posts) {
    let bilder = [p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url];
    if (p.media_type === 'CAROUSEL_ALBUM') {
      const k = await fetch(`https://graph.instagram.com/${p.id}/children?fields=media_type,media_url,thumbnail_url&access_token=${token}`);
      if (k.ok) {
        const { data = [] } = await k.json();
        bilder = data.map((c) => (c.media_type === 'VIDEO' ? c.thumbnail_url : c.media_url));
      }
    }
    mitBildern.push({
      id: p.id,
      caption: p.caption || '',
      permalink: p.permalink,
      timestamp: p.timestamp,
      bilder: bilder.filter(Boolean)
    });
  }
  await env.DATEN.put('posts', JSON.stringify({ aktualisiert: new Date().toISOString(), posts: mitBildern }));
}

/** erste Textzeile ohne Hashtags/Emojis als Bildbeschreibung */
function titelAus(caption) {
  const zeile = caption.split('\n').map((z) => z.replace(/#[\p{L}\d_]+/gu, '').trim()).find((z) => z.length > 2) || '';
  const sauber = zeile.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
  return sauber.length > 80 ? sauber.slice(0, 77) + '…' : sauber;
}

/* ---------------- Helfer ---------------- */

function erlaubterUrsprung(request, env) {
  const origin = request.headers.get('Origin') || '';
  return (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).includes(origin);
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const erlaubt = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  return {
    'Access-Control-Allow-Origin': erlaubt.includes(origin) ? origin : erlaubt[0] || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin'
  };
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
