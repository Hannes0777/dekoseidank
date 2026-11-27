/* =========================================================
   Deko sei Dank – main.js
   Inhalte kommen aus daten/*.json (gepflegt im CMS unter /admin):
     produkte.json   alle Stücke (Schrank, Inspiration, Produktseiten)
     termine.json    Märkte
     allgemein.json  Kontakt, Saison-Hinweis, Über-mich-Text …
   Optional: Instagram-Leiste über den Worker (CONFIG.API_URL).
   ========================================================= */

const CONFIG = {
  // Adresse deines Workers (siehe worker/README.md), z. B.
  // 'https://dekoseidank-api.<dein-name>.workers.dev'
  // Leer = Formular öffnet das Mailprogramm, Insta-Leiste zeigt Produktfotos
  API_URL: '',
  INSTAGRAM: 'https://www.instagram.com/dekoseidank/'
};

const ARTEN = ['Kränze', 'Gestecke', 'Sträuße', 'Holz & Hängedeko', 'Filz & Feste'];
const SAISONS = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
const PASTELL = ['#D5E2CB', '#F6D3DE', '#F6E6C3', '#D6E0EE', '#F3E2C6', '#E8C7D6'];

/* ---------- kleine Helfer ---------- */
function el(tag, attrs = {}, ...kinder) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const kind of kinder.flat()) {
    if (kind === null || kind === undefined || kind === '') continue;
    node.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  return node;
}
const ladeJson = (pfad) => fetch(pfad, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
const slug = (t) => String(t).toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const produktLink = (p) => `produkt.html?id=${encodeURIComponent(p.id)}`;
const istPlatzhalter = (t) => !t || /^\s*\[[^\]]*\]\s*(€)?\s*$/s.test(t);
// Bilder aus dem CMS können mit oder ohne führenden Slash kommen
const bildPfad = (b) => (b || '').replace(/^\/+/, '').replace(/^dekoseidank\//, '');

/* ---------- Menü auf dem Handy ---------- */
function initMenue() {
  const knopf = document.querySelector('.nav-toggle');
  const nav = document.getElementById('hauptmenue');
  if (!knopf || !nav) return;
  knopf.addEventListener('click', () => {
    const offen = knopf.getAttribute('aria-expanded') === 'true';
    knopf.setAttribute('aria-expanded', String(!offen));
    knopf.setAttribute('aria-label', offen ? 'Menü öffnen' : 'Menü schließen');
    nav.classList.toggle('is-open', !offen);
  });
  nav.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => {
      knopf.setAttribute('aria-expanded', 'false');
      nav.classList.remove('is-open');
    })
  );
}

/* ---------- Kontaktdaten etc. (überall) ---------- */
function fuelleAllgemein(a) {
  const tel = a.telefon || '';
  const mail = a.email || '';
  document.querySelectorAll('[data-feld="telefon"]').forEach((n) => (n.textContent = istPlatzhalter(tel) ? '' : tel));
  document.querySelectorAll('[data-feld="email"]').forEach((n) => (n.textContent = istPlatzhalter(mail) ? '' : mail));
  document.querySelectorAll('[data-feld="telefon-link"]').forEach((n) => {
    if (!istPlatzhalter(tel)) n.href = 'tel:' + tel.replace(/[^\d+]/g, '');
  });
  document.querySelectorAll('[data-feld="email-link"]').forEach((n) => {
    if (!istPlatzhalter(mail)) n.href = 'mailto:' + mail;
  });

  const hinweis = document.getElementById('saison-hinweis');
  if (hinweis) {
    if (a.saisonHinweis) hinweis.textContent = a.saisonHinweis;
    else hinweis.hidden = true;
  }
  const acker = document.getElementById('acker-saison');
  if (acker && a.ackerSaison) { acker.textContent = 'Saison: ' + a.ackerSaison; acker.hidden = false; }
  const ueber = document.getElementById('ueber-mich');
  if (ueber && a.ueberMich) ueber.textContent = a.ueberMich;
  const foto = document.querySelector('.about-photo');
  if (foto && a.fotoMartina) {
    foto.textContent = '';
    foto.removeAttribute('role');
    foto.append(el('img', { src: bildPfad(a.fotoMartina), alt: 'Martina Ehmann', loading: 'lazy' }));
  }
}

/* ---------- Karten ---------- */
function produktKarte(p, i) {
  return el('a', { class: 'card' + (p.verkauft ? ' is-sold' : ''), href: produktLink(p), style: `background:${PASTELL[i % PASTELL.length]}` },
    el('div', { class: 'card-img' },
      el('img', { src: bildPfad(p.bilder?.[0]), alt: p.name, loading: 'lazy' }),
      p.verkauft ? el('span', { class: 'sold-tag' }, 'Verkauft') : null
    ),
    el('div', { class: 'card-body' },
      el('h3', {}, p.name),
      p.material ? el('p', { class: 'material' }, p.material) : null,
      p.preis ? el('p', { class: 'price' }, p.preis) : null
    )
  );
}

function galerieKachel(p, i) {
  return el('a', { class: 'tile', href: produktLink(p), style: `background:${PASTELL[i % PASTELL.length]}` },
    el('img', { src: bildPfad(p.bilder?.[0]), alt: p.name, loading: 'lazy' }),
    el('span', { class: 'tile-caption' }, el('span', {}, p.name), el('span', { class: 'season-tag' }, p.saison || 'Ganzjährig'))
  );
}

/* ---------- Startseite ---------- */
function renderSchrank(produkte) {
  const ziel = document.getElementById('schrank-liste');
  if (!ziel) return;
  ziel.innerHTML = '';
  const imSchrank = produkte.filter((p) => p.imSchrank);
  if (!imSchrank.length) {
    ziel.append(el('p', { class: 'empty-note' }, 'Gerade wird neu eingeräumt. Schauen Sie bald wieder vorbei!'));
    return;
  }
  imSchrank.forEach((p, i) => ziel.append(produktKarte(p, i)));
}

function initInspiration(produkte) {
  const galerie = document.getElementById('galerie');
  if (!galerie) return;
  const zustand = { art: 'Alle', saison: 'Alle' };
  const leer = document.getElementById('galerie-leer');
  const artBox = document.getElementById('filter-art');
  const saisonBox = document.getElementById('filter-saison');

  function chips(box, liste, schluessel) {
    box.innerHTML = '';
    ['Alle', ...liste].forEach((label) => {
      box.append(el('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(zustand[schluessel] === label),
        onclick: () => { zustand[schluessel] = label; zeichnen(); }
      }, label));
    });
  }

  function zeichnen() {
    chips(artBox, ARTEN, 'art');
    chips(saisonBox, SAISONS, 'saison');
    const treffer = produkte.filter((p) =>
      (zustand.art === 'Alle' || p.art === zustand.art) &&
      (zustand.saison === 'Alle' || p.saison === zustand.saison || p.saison === 'Ganzjährig')
    );
    galerie.innerHTML = '';
    treffer.forEach((p, i) => galerie.append(galerieKachel(p, i)));
    leer.hidden = treffer.length > 0;
  }
  zeichnen();
}

function renderTermine(termine) {
  const ziel = document.getElementById('termine-liste');
  if (!ziel) return;
  ziel.innerHTML = '';
  const heute = new Date().toISOString().slice(0, 10);
  const kommende = termine
    .filter((t) => !t.datum || t.datum >= heute)
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
  if (!kommende.length) {
    ziel.append(el('div', { class: 'termin' }, 'Gerade stehen keine Märkte an. Der Schrank ist aber jeden Tag für Sie offen!'));
    return;
  }
  kommende.forEach((t) => {
    const datum = /^\d{4}-\d{2}-\d{2}/.test(t.datum || '')
      ? new Date(t.datum).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
      : t.datum;
    ziel.append(el('div', { class: 'termin' },
      el('div', { class: 'termin-datum' }, datum),
      el('div', { class: 'termin-info' },
        el('div', { class: 'strong' }, t.titel),
        t.ort ? el('div', { class: 'termin-ort' }, t.ort) : null,
        t.zeit ? el('div', { class: 'termin-ort' }, t.zeit) : null
      )
    ));
  });
}

async function renderFeed(produkte) {
  const ziel = document.getElementById('insta-feed');
  if (!ziel) return;
  let feed = null;
  if (CONFIG.API_URL) {
    try {
      const r = await fetch(CONFIG.API_URL + '/daten');
      if (r.ok) feed = (await r.json()).feed;
    } catch (e) { /* Worker nicht erreichbar -> Fallback */ }
  }
  if (!feed || !feed.length) {
    feed = produkte.slice(0, 6).map((p) => ({ name: p.name, bild: bildPfad(p.bilder?.[0]) }));
  }
  ziel.innerHTML = '';
  feed.slice(0, 6).forEach((f, i) => {
    ziel.append(el('a', {
      href: f.link || CONFIG.INSTAGRAM, target: '_blank', rel: 'noopener',
      style: `background:${PASTELL[i % PASTELL.length]}`, 'aria-label': `${f.name} auf Instagram ansehen`
    }, el('img', { src: f.bild, alt: f.name, loading: 'lazy' })));
  });
}

/* ---------- Anfrage-Formular ---------- */
function initFormular(allgemein) {
  const form = document.getElementById('anfrage-form');
  if (!form) return;
  const status = document.getElementById('form-status');

  // von der Produktseite kommend: Wunsch vorausfüllen
  const produkt = new URLSearchParams(location.search).get('produkt');
  if (produkt) {
    form.wuensche.value = `Ich hätte gern etwas Ähnliches wie „${produkt}“.\n`;
    if (/kranz|gesteck/i.test(produkt)) form.art.value = 'Kranz / Gesteck';
    else if (/strau/i.test(produkt)) form.art.value = 'Blumenstrauß';
    else form.art.value = 'Etwas anderes';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d.website) return; // Spam-Bot

    if (CONFIG.API_URL) {
      status.textContent = 'Wird gesendet …';
      const knopf = form.querySelector('button[type="submit"]');
      knopf.disabled = true;
      try {
        const res = await fetch(CONFIG.API_URL + '/anfrage', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d)
        });
        const antwort = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(antwort.fehler || res.status);
        form.reset();
        status.textContent = 'Danke! Ihre Anfrage ist angekommen. Martina meldet sich bald bei Ihnen.';
      } catch (err) {
        status.textContent = 'Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal oder rufen Sie an.';
      } finally {
        knopf.disabled = false;
      }
      return;
    }

    // Fallback ohne Worker: E-Mail-Programm öffnen
    const text = `Hallo Martina,\n\nich hätte gern: ${d.art}\nAbholung am: ${d.datum}\n\nWünsche:\n${d.wuensche || '-'}\n\nName: ${d.name}\nKontakt: ${d.kontakt}`;
    location.href = `mailto:${istPlatzhalter(allgemein.email) ? '' : allgemein.email}?subject=${encodeURIComponent('Vorbestellung: ' + d.art)}&body=${encodeURIComponent(text)}`;
  });
}

/* ---------- Karte erst nach Klick (Datenschutz) ---------- */
function initKarte() {
  const knopf = document.getElementById('karte-laden');
  if (!knopf) return;
  knopf.addEventListener('click', () => {
    knopf.replaceWith(el('iframe', {
      title: 'Karte: Im Hau 14, Rudersberg-Mannenberg', loading: 'lazy',
      src: 'https://www.google.com/maps?q=Im+Hau+14,+73635+Rudersberg&output=embed'
    }));
  });
}

/* ---------- Produktseite ---------- */
function renderProduktseite(produkte) {
  const id = new URLSearchParams(location.search).get('id');
  const p = produkte.find((x) => x.id === id);
  if (!p) { document.getElementById('nicht-gefunden').hidden = false; return; }

  document.title = `${p.name} – Deko sei Dank`;
  document.querySelector('meta[name="description"]')?.setAttribute('content', p.kurztext || p.name);

  const bilder = (p.bilder || []).map(bildPfad).filter(Boolean);
  const haupt = document.getElementById('hauptbild');
  haupt.src = bilder[0] || '';
  haupt.alt = p.name;

  const thumbs = document.getElementById('thumbs');
  if (bilder.length > 1) {
    bilder.forEach((b, i) => {
      const knopf = el('button', {
        type: 'button', class: 'thumb', 'aria-label': `Bild ${i + 1} anzeigen`, 'aria-pressed': String(i === 0),
        onclick: () => {
          haupt.src = b;
          thumbs.querySelectorAll('.thumb').forEach((t) => t.setAttribute('aria-pressed', 'false'));
          knopf.setAttribute('aria-pressed', 'true');
        }
      }, el('img', { src: b, alt: '' }));
      thumbs.append(knopf);
    });
  } else {
    thumbs.hidden = true;
  }

  document.getElementById('p-kicker').textContent = [p.art, p.saison].filter(Boolean).join(' · ');
  document.getElementById('p-name').textContent = p.name;
  document.getElementById('p-preis').textContent = p.preis || '';
  document.getElementById('p-kurztext').textContent = p.kurztext || '';
  const beschr = document.getElementById('p-beschreibung');
  if (p.beschreibung) beschr.textContent = p.beschreibung; else beschr.hidden = true;

  const status = document.getElementById('p-status');
  if (p.verkauft) status.append(el('span', { class: 'status status-weg' }, 'Leider schon verkauft'));
  else if (p.imSchrank) status.append(el('span', { class: 'status status-da' }, 'Gerade im Schrank'));
  if (p.aufBestellung) status.append(el('span', { class: 'status status-bestellung' }, 'Auf Bestellung erhältlich'));

  const details = document.getElementById('p-details');
  [['Material', p.material], ['Größe', p.groesse]].forEach(([k, v]) => {
    if (v) details.append(el('dt', {}, k), el('dd', {}, v));
  });

  document.getElementById('p-anfrage').href = `index.html?produkt=${encodeURIComponent(p.name)}#vorbestellen`;
  document.getElementById('produkt').hidden = false;

  const aehnlich = produkte.filter((x) => x.id !== p.id && x.art === p.art)
    .concat(produkte.filter((x) => x.id !== p.id && x.art !== p.art && x.saison === p.saison))
    .slice(0, 4);
  if (aehnlich.length) {
    const ziel = document.getElementById('aehnlich');
    aehnlich.forEach((x, i) => ziel.append(galerieKachel(x, i)));
    document.getElementById('aehnlich-bereich').hidden = false;
  }
}

/* ---------- Start ---------- */
async function start() {
  const jahr = document.getElementById('jahr');
  if (jahr) jahr.textContent = new Date().getFullYear();
  initMenue();
  initKarte();

  const [prod, term, allgemein] = await Promise.all([
    ladeJson('daten/produkte.json'),
    ladeJson('daten/termine.json'),
    ladeJson('daten/allgemein.json')
  ]);
  const produkte = (prod.produkte || [])
    .filter((p) => p && p.name)
    .map((p) => {
      // Platzhalter wie "[PREIS] €" oder "[Text von Martina]" nicht anzeigen
      const q = { ...p, id: p.id || slug(p.name) };
      for (const k of ['preis', 'kurztext', 'beschreibung', 'material', 'groesse']) if (istPlatzhalter(q[k])) q[k] = '';
      return q;
    });

  fuelleAllgemein(allgemein);

  if (document.body.dataset.seite === 'produkt') {
    renderProduktseite(produkte);
    return;
  }

  initFormular(allgemein);
  renderSchrank(produkte);
  initInspiration(produkte);
  renderTermine(term.termine || []);
  renderFeed(produkte);

  // nach dem Nachladen zum Anker springen (z. B. von der Produktseite zu #vorbestellen)
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

document.addEventListener('DOMContentLoaded', start);
