/**
 * Instagram -> Beispiele auf der Website
 *
 * Läuft als GitHub Action (.github/workflows/instagram.yml) alle 3 Stunden.
 * Holt die neuesten Insta-Posts über Behold (JSON-Feed, BEHOLD_URL unten) oder, falls
 * API_URL gesetzt ist, vom eigenen Worker (GET /posts), macht aus jedem neuen Post
 * ein Beispiel in dekoseidank/daten/produkte.json und speichert die Fotos in
 * dekoseidank/fotos/insta/. Den Commit und das Neu-Veröffentlichen macht der Workflow.
 *
 * Kategorie und Saison kommen aus den Hashtags (siehe KATEGORIEN unten), z. B. #kranz #frühling.
 * Erste Zeile = Name, der Rest (ohne Hashtags) = Beschreibung. #schrank = steht gerade im Schrank.
 * Korrekturen macht Martina einfach im CMS. Ein Post mit #nichtaufwebsite wird übersprungen.
 * Einmal übernommene Posts merkt sich daten/insta-importiert.json: Was im CMS gelöscht
 * wird, kommt also nicht wieder.
 *
 * Lokal testen:  BEHOLD_URL=https://feeds.behold.so/<id> node scripts/insta-import.mjs
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const WURZEL = new URL('../dekoseidank/', import.meta.url);
const DATEI = new URL('daten/produkte.json', WURZEL);
const ERLEDIGT = new URL('daten/insta-importiert.json', WURZEL);
const FOTO_ORDNER = new URL('fotos/insta/', WURZEL);
// Adresse des JSON-Feeds aus Behold (app.behold.so -> Feed vom Typ JSON -> Feed URL)
const BEHOLD_URL = 'https://feeds.behold.so/rrAZFh6DpzlSrybVwhl0';
// Nur Posts ab diesem Tag übernehmen (ältere stehen schon von Hand als Beispiele drin)
const IMPORT_AB = '2026-12-25';
const MAX_BILDER_PRO_POST = 6;
const UEBERSPRINGEN = /#nichtaufwebsite\b/i;

// Hashtag -> Kategorie / Saison (klein geschrieben, ohne #). Mehrere Hashtags = mehrere Kategorien.
// Beispiel-Post:  "Osterkranz mit Moos / Gebunden aus … / #kranz #frühling"
export const KATEGORIEN = {
  'Kränze': ['kranz', 'kränze', 'kraenze'],
  'Gestecke': ['gesteck', 'gestecke', 'tischdeko'],
  'Sträuße': ['strauß', 'strauss', 'sträuße', 'straeusse', 'blumenstrauß'],
  'Holz & Hängedeko': ['holz', 'holzdeko', 'hängedeko', 'haengedeko'],
  'Filz & Feste': ['filz', 'feste', 'fest']
};
const SAISONS = {
  'Frühling': ['frühling', 'fruehling', 'ostern'],
  'Sommer': ['sommer'],
  'Herbst': ['herbst'],
  'Winter': ['winter', 'advent', 'weihnachten'],
  'Ganzjährig': ['ganzjährig', 'ganzjaehrig']
};

// Zusammengesetzte Hashtags: Das Ende bestimmt die Kategorie (#türkranz, #adventsgesteck),
// der Anfang die Saison (#osterkranz, #herbstdeko). Ein eigener Saison-Hashtag geht immer vor.
const KATEGORIE_ENDEN = {
  'Kränze': ['kranz', 'kränze', 'kraenze'],
  'Gestecke': ['gesteck', 'gestecke'],
  'Sträuße': ['strauß', 'strauss', 'sträuße', 'straeusse']
};
const SAISON_ANFAENGE = {
  'Frühling': ['frühling', 'fruehling', 'oster'],
  'Sommer': ['sommer'],
  'Herbst': ['herbst'],
  'Winter': ['winter', 'advent', 'weihnacht']
};

/* ---------- Post -> Beispiel ---------- */

export function beispielAus(post, bilder) {
  const caption = (post.caption || '').normalize('NFC');
  const tags = new Set((caption.toLowerCase().match(/#[\p{L}\d_]+/gu) || []).map((t) => t.slice(1)));
  const passt = (liste) => liste.some((w) => tags.has(w));

  const endetAuf = (liste = []) => [...tags].some((t) => liste.some((w) => t.endsWith(w)));
  const beginntMit = (liste) => [...tags].some((t) => liste.some((w) => t.startsWith(w)));

  const kategorien = Object.entries(KATEGORIEN).filter(([k, l]) => passt(l) || endetAuf(KATEGORIE_ENDEN[k])).map(([k]) => k);
  const saison = Object.entries(SAISONS).find(([, l]) => passt(l))?.[0]
    || Object.entries(SAISON_ANFAENGE).find(([, l]) => beginntMit(l))?.[0]
    || 'Ganzjährig';
  const imSchrank = tags.has('schrank'); // #schrank -> oben unter „Jetzt im Schrank“

  const zeilen = caption.split('\n').map((z) => z.trim());
  const istMaterial = (z) => /^material(ien)?\s*:/i.test(z);
  const material = ohneHashtags((zeilen.find(istMaterial) || '').replace(/^material(ien)?\s*:\s*/i, ''));
  const name = titelAus(caption) || 'Neues von Deko sei Dank';
  // alles nach der ersten Zeile (ohne Hashtags) ist die Beschreibung
  const ersteZeile = zeilen.findIndex((z) => ohneHashtags(z).length > 2);
  const beschreibung = zeilen
    .slice(ersteZeile + 1)
    .filter((z) => !istMaterial(z))
    .map(ohneHashtags)
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);

  return {
    id: slug(name),
    name,
    kurztext: '',
    beschreibung,
    material,
    groesse: '',
    imSchrank,
    kategorien,
    saison,
    bilder,
    instagram: post.permalink || ''
  };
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

/* ---------- Quellen ---------- */

/** Behold-Post -> gleiches Format wie vom Worker. „sizes“ sind verkleinerte Bilder, bei Videos das Vorschaubild. */
export function ausBehold(p) {
  const bild = (m) => m.sizes?.large?.mediaUrl || m.sizes?.full?.mediaUrl || (m.mediaType === 'VIDEO' ? m.thumbnailUrl : m.mediaUrl);
  const medien = p.children?.length ? p.children : [p];
  return {
    id: p.id,
    caption: p.caption || '',
    permalink: p.permalink,
    timestamp: p.timestamp,
    bilder: medien.map(bild).filter(Boolean)
  };
}

async function holePosts(behold, api) {
  if (behold) {
    const r = await fetch(behold);
    if (!r.ok) throw new Error(`Behold: ${r.status}`);
    const d = await r.json();
    const posts = Array.isArray(d) ? d : d.posts;
    if (!Array.isArray(posts)) throw new Error('Behold: keine Posts in der Antwort. Ist es ein JSON-Feed (kein Widget)?');
    return posts.map(ausBehold);
  }
  const r = await fetch(api.replace(/\/$/, '') + '/posts');
  if (r.status === 404) { console.log('Worker hat noch keine Insta-Posts (Instagram noch nicht verbunden?).'); return []; }
  if (!r.ok) throw new Error(`Worker /posts: ${r.status}`);
  return (await r.json()).posts || [];
}

const ENDUNG = { 'image/webp': 'webp', 'image/png': 'png' };

/* ---------- Ablauf ---------- */

async function ladeJson(url, standard) {
  try { return JSON.parse(await readFile(url, 'utf8')); } catch { return standard; }
}

export async function main(behold = process.env.BEHOLD_URL || BEHOLD_URL, api = process.env.API_URL) {
  if (!behold && !api) { console.log('Keine Quelle: BEHOLD_URL ist leer, nichts zu tun.'); return; }
  const posts = await holePosts(behold, api);

  const daten = await ladeJson(DATEI, { produkte: [] });
  const liste = Array.isArray(daten.produkte) ? daten.produkte : [];
  const erledigt = await ladeJson(ERLEDIGT, { ids: [] });
  const erledigtSet = new Set(erledigt.ids);
  const ab = new Date(process.env.IMPORT_AB || IMPORT_AB);
  const ids = new Set(liste.map((p) => p.id));
  const links = new Set(liste.map((p) => p.instagram).filter(Boolean));

  const neue = posts
    .filter((p) => p.id && !erledigtSet.has(p.id))
    .sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))); // älteste zuerst

  const neueBeispiele = [];
  for (const post of neue) {
    // Ohne Text gibt es weder Name noch Kategorie: noch nicht übernehmen. Ergänzt Martina den Text später, kommt der Post dann.
    if (!titelAus(post.caption || '')) { console.log('Ohne Text, übersprungen:', post.permalink); continue; }
    erledigtSet.add(post.id);
    if (new Date(post.timestamp) < ab) continue;
    if (UEBERSPRINGEN.test(post.caption || '') || links.has(post.permalink)) continue;

    await mkdir(FOTO_ORDNER, { recursive: true });
    const bilder = [];
    for (const [i, url] of (post.bilder || []).slice(0, MAX_BILDER_PRO_POST).entries()) {
      const b = await fetch(url);
      if (!b.ok) { console.warn('Bild nicht ladbar', post.id, b.status); continue; }
      const typ = (b.headers.get('content-type') || '').split(';')[0];
      const datei = `${post.id}-${i + 1}.${ENDUNG[typ] || 'jpg'}`;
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
