/* =========================================================
   Deko sei Dank – main.js
   Lädt die Inhalte aus daten/daten.json und baut daraus:
   - "Jetzt im Schrank" (Produktkarten)
   - "Inspiration" (Galerie mit Filtern)
   - "Termine"
   - Instagram-Leiste
   Später kann daten.json automatisch vom Instagram-Worker kommen
   (einfach DATEN_URL auf die Worker-Adresse umstellen).
   ========================================================= */

const CONFIG = {
  // Woher die Inhalte kommen. Jetzt: lokale Datei. Später z. B.:
  // 'https://dekoseidank-api.<dein-name>.workers.dev/daten'
  DATEN_URL: 'daten/daten.json',

  // Wohin das Anfrage-Formular geschickt wird (dein Cloudflare Worker).
  // Leer lassen = Formular öffnet stattdessen das E-Mail-Programm.
  FORM_ENDPOINT: '',
  FORM_MAIL: '[E-MAIL VON MARTINA]',

  INSTAGRAM: 'https://www.instagram.com/dekoseidank/'
};

// Pastellfarben, die der Reihe nach vergeben werden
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
    if (kind === null || kind === undefined) continue;
    node.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  return node;
}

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

/* ---------- Jetzt im Schrank ---------- */
function renderSchrank(produkte) {
  const ziel = document.getElementById('schrank-liste');
  ziel.innerHTML = '';
  produkte.forEach((p, i) => {
    ziel.append(
      el('article', { class: 'card' + (p.verkauft ? ' is-sold' : ''), style: `background:${p.farbe || PASTELL[i % PASTELL.length]}` },
        el('div', { class: 'card-img' },
          el('img', { src: p.bild, alt: p.name, loading: 'lazy' }),
          p.verkauft ? el('span', { class: 'sold-tag' }, 'Verkauft') : null
        ),
        el('div', { class: 'card-body' },
          el('h3', {}, p.name),
          p.material ? el('p', { class: 'material' }, p.material) : null,
          p.preis ? el('p', { class: 'price' }, p.preis) : null
        )
      )
    );
  });
}

/* ---------- Inspiration mit Filtern ---------- */
function initInspiration(bilder, arten, saisons) {
  const zustand = { art: 'Alle', saison: 'Alle' };
  const galerie = document.getElementById('galerie');
  const leer = document.getElementById('galerie-leer');
  const artBox = document.getElementById('filter-art');
  const saisonBox = document.getElementById('filter-saison');

  function chips(box, liste, schluessel) {
    box.innerHTML = '';
    ['Alle', ...liste].forEach((label) => {
      box.append(
        el('button', {
          type: 'button',
          class: 'chip',
          'aria-pressed': String(zustand[schluessel] === label),
          onclick: () => { zustand[schluessel] = label; zeichnen(); }
        }, label)
      );
    });
  }

  function zeichnen() {
    chips(artBox, arten, 'art');
    chips(saisonBox, saisons, 'saison');
    const treffer = bilder.filter((b) =>
      (zustand.art === 'Alle' || b.art === zustand.art) &&
      (zustand.saison === 'Alle' || b.saison === zustand.saison || b.saison === 'Ganzjährig')
    );
    galerie.innerHTML = '';
    treffer.forEach((b, i) => {
      galerie.append(
        el('figure', { style: `background:${b.farbe || PASTELL[i % PASTELL.length]}` },
          el('img', { src: b.bild, alt: b.name, loading: 'lazy' }),
          el('figcaption', {}, el('span', {}, b.name), el('span', { class: 'season-tag' }, b.saison))
        )
      );
    });
    leer.hidden = treffer.length > 0;
  }

  zeichnen();
}

/* ---------- Termine ---------- */
function renderTermine(termine) {
  const ziel = document.getElementById('termine-liste');
  ziel.innerHTML = '';
  if (!termine.length) {
    ziel.append(el('div', { class: 'termin' }, 'Gerade keine Termine. Der Schrank ist aber jeden Tag offen!'));
    return;
  }
  termine.forEach((t) => {
    ziel.append(
      el('div', { class: 'termin' },
        el('div', { class: 'termin-datum' }, t.datum),
        el('div', { class: 'termin-info' },
          el('div', { class: 'strong' }, t.titel),
          t.ort ? el('div', { class: 'termin-ort' }, t.ort) : null
        )
      )
    );
  });
}

/* ---------- Instagram-Leiste ---------- */
function renderFeed(feed) {
  const ziel = document.getElementById('insta-feed');
  ziel.innerHTML = '';
  feed.slice(0, 6).forEach((f, i) => {
    ziel.append(
      el('a', { href: f.link || CONFIG.INSTAGRAM, target: '_blank', rel: 'noopener', style: `background:${PASTELL[i % PASTELL.length]}`, 'aria-label': f.name + ' auf Instagram ansehen' },
        el('img', { src: f.bild, alt: f.name, loading: 'lazy' })
      )
    );
  });
}

/* ---------- Anfrage-Formular ---------- */
function initFormular() {
  const form = document.getElementById('anfrage-form');
  const status = document.getElementById('form-status');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d.website) return; // Spam-Bot hat das versteckte Feld ausgefüllt

    // Variante 1: an deinen Worker schicken
    if (CONFIG.FORM_ENDPOINT) {
      status.textContent = 'Wird gesendet …';
      try {
        const res = await fetch(CONFIG.FORM_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(d)
        });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        status.textContent = 'Danke! Ihre Anfrage ist angekommen. Martina meldet sich bald bei Ihnen.';
      } catch (err) {
        status.textContent = 'Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal oder rufen Sie an.';
      }
      return;
    }

    // Variante 2 (Fallback): E-Mail-Programm öffnen
    const text =
      `Hallo Martina,\n\nich hätte gern: ${d.art}\nAbholung am: ${d.datum}\n\nWünsche:\n${d.wuensche || '-'}\n\n` +
      `Name: ${d.name}\nKontakt: ${d.kontakt}`;
    window.location.href =
      `mailto:${CONFIG.FORM_MAIL}?subject=${encodeURIComponent('Vorbestellung: ' + d.art)}&body=${encodeURIComponent(text)}`;
  });
}

/* ---------- Karte erst nach Klick (Datenschutz) ---------- */
function initKarte() {
  const knopf = document.getElementById('karte-laden');
  if (!knopf) return;
  knopf.addEventListener('click', () => {
    const iframe = el('iframe', {
      title: 'Karte: Im Hau 14, Rudersberg-Mannenberg',
      loading: 'lazy',
      src: 'https://www.google.com/maps?q=Im+Hau+14,+73635+Rudersberg&output=embed'
    });
    knopf.replaceWith(iframe);
  });
}

/* ---------- Start ---------- */
async function start() {
  document.getElementById('jahr').textContent = new Date().getFullYear();
  initMenue();
  initFormular();
  initKarte();

  try {
    const res = await fetch(CONFIG.DATEN_URL, { cache: 'no-cache' });
    const daten = await res.json();
    if (daten.saisonHinweis) document.getElementById('saison-hinweis').textContent = daten.saisonHinweis;
    renderSchrank(daten.schrank || []);
    initInspiration(daten.inspiration || [], daten.arten || [], daten.saisons || []);
    renderTermine(daten.termine || []);
    renderFeed(daten.feed || []);
  } catch (err) {
    console.error('Daten konnten nicht geladen werden:', err);
  }
}

document.addEventListener('DOMContentLoaded', start);
