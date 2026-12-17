/**
 * Instagram -> Beispiele auf der Website
 *
 * Läuft als GitHub Action (.github/workflows/instagram.yml) alle 30 Minuten.
 * Holt die neuesten Insta-Posts vom Worker (GET /posts), macht aus jedem neuen Post
 * ein Beispiel in dekoseidank/daten/produkte.json und speichert die Fotos in
 * dekoseidank/fotos/insta/. Den Commit und das Neu-Veröffentlichen macht der Workflow.
 *
 * Kategorie und Saison werden aus Hashtags und Text erkannt (siehe KATEGORIEN unten).
 * Korrekturen macht Martina einfach im CMS. Ein Post mit #nichtaufwebsite wird übersprungen.
 * Einmal übernommene Posts merkt sich daten/insta-importiert.json: Was im CMS gelöscht
 * wird, kommt also nicht wieder.
 *
 * Lokal testen:  API_URL=https://dekoseidank-api.<name>.workers.dev node scripts/insta-import.mjs
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const WURZEL = new URL('../dekoseidank/', import.meta.url);
const DATEI = new URL('daten/produkte.json', WURZEL);
const ERLEDIGT = new URL('daten/insta-importiert.json', WURZEL);
const FOTO_ORDNER = new URL('fotos/insta/', WURZEL);
const MAX_BILDER_PRO_POST = 6;
const UEBERSPRINGEN = /#nichtaufwebsite\b/i;

// Kategorie -> Suchwörter (als Hashtag oder im Text, klein geschrieben)
export const KATEGORIEN = {
  'Kränze': ['kranz', 'kränze', 'türkranz', 'adventskranz', 'wreath'],
  'Gestecke': ['gesteck', 'gestecke', 'tischdeko', 'tischgesteck', 'adventsgesteck'],
  'Sträuße': ['strauß', 'strauss', 'sträuße', 'blumenstrauß', 'bouquet'],
  'Holz & Hängedeko': ['holz', 'holzdeko', 'hängedeko', 'baumscheibe', 'treibholz', 'holzstern', 'holzsterne'],
  'Filz & Feste': ['filz', 'geburtstag', 'taufe', 'kommunion', 'konfirmation', 'hochzeit', 'fest', 'feste']
};
const SAISON_WOERTER = {
  'Frühling': ['frühling', 'oster', 'ostern', 'spring'],
  'Sommer': ['sommer', 'summer'],
  'Herbst': ['herbst', 'herbstdeko', 'erntedank', 'autumn'],
  'Winter': ['winter', 'advent', 'adventszeit', 'weihnachten', 'weihnachtsdeko', 'christmas']
};

/* ---------- Post -> Beispiel ---------- */

export function beispielAus(post, bilder) {
  const caption = post.caption || '';
  const woerter = [...new Set(caption.toLowerCase().match(/\p{L}+/gu) || [])];
  // auch zusammengesetzte Wörter: "Osterkranz" -> kranz, "Holzherz" -> holz
  const trifft = (wort, w) => wort === w || (w.length >= 4 && (wort.endsWith(w) || wort.startsWith(w)));
  const passt = (liste) => liste.some((w) => woerter.some((wort) => trifft(wort, w)));

  const kategorien = Object.entries(KATEGORIEN).filter(([, l]) => passt(l)).map(([k]) => k);
  const saison = Object.entries(SAISON_WOERTER).find(([, l]) => passt(l))?.[0] || saisonAusDatum(post.timestamp);

  const zeilen = caption.split('\n').map((z) => z.trim());
  const istMaterial = (z) => /^material(ien)?\s*:/i.test(z);
  const material = ohneHashtags((zeilen.find(istMaterial) || '').replace(/^material(ien)?\s*:\s*/i, ''));
  const name = titelAus(caption) || 'Neues von Deko sei Dank';
  const kurztext = zeilen
    .filter((z) => !istMaterial(z))
    .map(ohneHashtags)
    .filter((z) => z && z !== name)
    .join(' ')
    .slice(0, 400);

  return {
    id: slug(name),
    name,
    kurztext,
    beschreibung: '',
    material,
    groesse: '',
    kategorien,
    saison,
    bilder,
    instagram: post.permalink || ''
  };
}

function saisonAusDatum(ts) {
  const m = new Date(ts || Date.now()).getMonth() + 1;
  if (m >= 3 && m <= 5) return 'Frühling';
  if (m >= 6 && m <= 8) return 'Sommer';
  if (m >= 9 && m <= 11) return 'Herbst';
  return 'Winter';
}

const ohneHashtags = (z) => z
  .replace(/#[\p{L}\d_]+/gu, '')
  .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
  .replace(/\s+/g, ' ')
  .trim();

export function titelAus(caption) {
  const zeile = caption.split('\n').map(ohneHashtags).find((z) => z.length > 2) || '';
  return zeile.length > 80 ? zeile.slice(0, 77) + '…' : zeile;
}

export const slug = (t) => String(t).toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'beispiel';

/* ---------- Ablauf ---------- */

async function ladeJson(url, standard) {
  try { return JSON.parse(await readFile(url, 'utf8')); } catch { return standard; }
}

export async function main(api = process.env.API_URL) {
  if (!api) { console.log('API_URL fehlt (Repo-Variable), nichts zu tun.'); return; }

  const r = await fetch(api.replace(/\/$/, '') + '/posts');
  if (r.status === 404) { console.log('Worker hat noch keine Insta-Posts (Instagram noch nicht verbunden?).'); return; }
  if (!r.ok) throw new Error(`Worker /posts: ${r.status}`);
  const { posts = [] } = await r.json();

  const daten = await ladeJson(DATEI, { produkte: [] });
  const liste = Array.isArray(daten.produkte) ? daten.produkte : [];
  const erledigt = await ladeJson(ERLEDIGT, { ids: [] });
  const erledigtSet = new Set(erledigt.ids);
  const ab = process.env.IMPORT_AB ? new Date(process.env.IMPORT_AB) : null;
  const ids = new Set(liste.map((p) => p.id));
  const links = new Set(liste.map((p) => p.instagram).filter(Boolean));

  const neue = posts
    .filter((p) => p.id && !erledigtSet.has(p.id))
    .sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))); // älteste zuerst

  const neueBeispiele = [];
  for (const post of neue) {
    erledigtSet.add(post.id);
    if (ab && new Date(post.timestamp) < ab) continue;
    if (UEBERSPRINGEN.test(post.caption || '') || links.has(post.permalink)) continue;

    await mkdir(FOTO_ORDNER, { recursive: true });
    const bilder = [];
    for (const [i, url] of (post.bilder || []).slice(0, MAX_BILDER_PRO_POST).entries()) {
      const b = await fetch(url);
      if (!b.ok) { console.warn('Bild nicht ladbar', post.id, b.status); continue; }
      const datei = `${post.id}-${i + 1}.jpg`;
      await writeFile(new URL(datei, FOTO_ORDNER), Buffer.from(await b.arrayBuffer()));
      bilder.push(`fotos/insta/${datei}`);
    }
    if (!bilder.length) { erledigtSet.delete(post.id); continue; } // beim nächsten Lauf nochmal

    const beispiel = beispielAus(post, bilder);
    let id = beispiel.id, n = 2;
    while (ids.has(id)) id = `${beispiel.id}-${n++}`;
    beispiel.id = id;
    ids.add(id);
    neueBeispiele.push(beispiel);
    console.log(`Neu: ${beispiel.name} [${beispiel.kategorien.join(', ') || 'ohne Kategorie'}, ${beispiel.saison}]`);
  }

  if (neueBeispiele.length) {
    daten.produkte = [...neueBeispiele.reverse(), ...liste]; // neueste oben
    await writeFile(DATEI, JSON.stringify(daten, null, 2) + '\n');
  }
  const ergebnis = { ids: [...erledigtSet].slice(-1000) };
  if (ergebnis.ids.length !== erledigt.ids.length) await writeFile(ERLEDIGT, JSON.stringify(ergebnis, null, 2) + '\n');
  console.log(neueBeispiele.length ? `${neueBeispiele.length} neue Beispiele.` : 'Keine neuen Posts.');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
