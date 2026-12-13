// Outils d'interface : éléments, icônes, formats, fenêtres du bas, messages, confettis.

const SVG_NS = 'http://www.w3.org/2000/svg';

// Les animations d'entrée ne se jouent qu'en arrivant sur un écran,
// pas à chaque petite mise à jour (sinon tout "saute").
let animationsActives = true;
export function activerAnimations(oui) {
  animationsActives = oui;
}
export function animationsOn() {
  return animationsActives && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Crée un élément HTML. Le texte est toujours inséré comme texte (jamais comme HTML). */
export function h(tag, props, ...enfants) {
  const el = document.createElement(tag);
  appliquerProps(el, props);
  ajouterEnfants(el, enfants);
  return el;
}

function appliquerProps(el, props) {
  if (!props) return;
  for (const [cle, val] of Object.entries(props)) {
    if (val == null || val === false) continue;
    if (cle === 'class') el.setAttribute('class', val);
    else if (cle === 'style' && typeof val === 'object') {
      for (const [p, v] of Object.entries(val)) {
        if (v == null) continue;
        if (p.startsWith('--')) el.style.setProperty(p, v);
        else el.style[p] = v;
      }
    } else if (cle.startsWith('on') && typeof val === 'function') el.addEventListener(cle.slice(2).toLowerCase(), val);
    else if (cle === 'value' || cle === 'checked' || cle === 'disabled' || cle === 'selected') el[cle] = val;
    else el.setAttribute(cle, val === true ? '' : val);
  }
}

/** Remplace le contenu d'un élément (en ignorant les valeurs vides : null, false...). */
export function remplir(el, ...enfants) {
  el.replaceChildren();
  ajouterEnfants(el, enfants);
  return el;
}

/** "dimanche 13 décembre" → "Dimanche 13 décembre" */
export function majuscule(texte) {
  const s = String(texte || '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function ajouterEnfants(el, enfants) {
  for (const e of enfants.flat(Infinity)) {
    if (e == null || e === false || e === true) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
}

/** Crée un élément SVG. */
export function s(tag, props, ...enfants) {
  const el = document.createElementNS(SVG_NS, tag);
  if (props) {
    for (const [cle, val] of Object.entries(props)) {
      if (val == null || val === false) continue;
      if (cle.startsWith('on') && typeof val === 'function') el.addEventListener(cle.slice(2).toLowerCase(), val);
      else if (cle === 'style' && typeof val === 'object') {
        for (const [p, v] of Object.entries(val)) el.style.setProperty(p, v);
      } else el.setAttribute(cle, val);
    }
  }
  for (const e of enfants.flat(Infinity)) if (e) el.append(e);
  return el;
}

// ---------------------------------------------------------------------
// Icônes (dessinées à la main, style "trait")
// ---------------------------------------------------------------------
const ICONES = {
  accueil: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  notes: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  agenda: '<rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  revisions: '<path d="M9 18h6M10 21.5h4"/><path d="M12 2.5a6.8 6.8 0 0 0-4 12.3V16h8v-1.2a6.8 6.8 0 0 0-4-12.3z"/>',
  sport: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  reglages: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gauche: '<path d="m15 18-6-6 6-6"/>',
  droite: '<path d="m9 18 6-6-6-6"/>',
  bas: '<path d="m6 9 6 6 6-6"/>',
  coche: '<path d="M20 6 9 17l-5-5"/>',
  croix: '<path d="M18 6 6 18M6 6l12 12"/>',
  rafraichir: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  cadenas: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  hausse: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  baisse: '<path d="m3 7 6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
  stable: '<path d="M4 12h16"/><path d="m16 8 4 4-4 4"/>',
  lecture: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
  reinit: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v6h6"/>',
  passer: '<path d="m5 4 10 8-10 8z"/><path d="M19 5v14"/>',
  poubelle: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>',
  crayon: '<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  cloche: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  flamme: '<path d="M12 22c4 0 7-2.8 7-7 0-4-3-6.5-4-10-2 2-3 4-3 6-1.5-1-2-2.5-2-4-3 2.5-5 5.5-5 8 0 4.2 3 7 7 7z"/>',
  trophee: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  cible: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  etoiles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v4M17 5h4"/>',
  horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lieu: '<path d="M12 22s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  alerte: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
  effacer: '<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m12 9 6 6M18 9l-6 6"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  lien: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5"/>',
  livre: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M6.5 17A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  cartes: '<rect x="2.5" y="6.5" width="14" height="14" rx="2.5"/><path d="M7.5 3.5h11a2.5 2.5 0 0 1 2.5 2.5v11"/>',
  liste: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  sortie: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lune: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
  calculette: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  toque: '<path d="M22 9 12 4 2 9l10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>',
  matieres: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  courbes: '<path d="M3 20h18"/><path d="M5 16c3-8 5-8 7-4s4 4 7-6"/>',
};

export function icone(nom, props = {}) {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('fill', 'none');
  el.setAttribute('stroke', 'currentColor');
  el.setAttribute('stroke-width', props.epaisseur || '2');
  el.setAttribute('stroke-linecap', 'round');
  el.setAttribute('stroke-linejoin', 'round');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = ICONES[nom] || '';
  return el;
}

// ---------------------------------------------------------------------
// Formats
// ---------------------------------------------------------------------
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const nombre1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function fmt(x, decimales = 2) {
  if (x == null || !Number.isFinite(x)) return '–';
  const facteur = 10 ** decimales;
  return nombre.format(Math.round(x * facteur) / facteur);
}
export function fmt1(x) {
  if (x == null || !Number.isFinite(x)) return '–';
  return nombre1.format(x);
}
export function signe(x, decimales = 2) {
  if (x == null || !Number.isFinite(x)) return '';
  return `${x > 0 ? '+' : x < 0 ? '−' : '±'}${fmt(Math.abs(x), decimales)}`;
}

/** "2026-12-13" → objet Date (à minuit, heure locale). */
export function dateDeCle(cle) {
  const [a, m, j] = cle.split('-').map(Number);
  return new Date(a, m - 1, j);
}
/** Date → "2026-12-13" (heure locale). */
export function cleJour(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function plusJours(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}
export function debutSemaine(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const fJourLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const fJourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const fJourSemaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
const fHeure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const jourLong = (d) => fJourLong.format(typeof d === 'string' ? dateDeCle(d.slice(0, 10)) : d);
export const jourCourt = (d) => fJourCourt.format(typeof d === 'string' ? dateDeCle(d.slice(0, 10)) : d);
export const jourSemaine = (d) => fJourSemaine.format(d).replace('.', '');
export const heure = (d) => fHeure.format(typeof d === 'string' ? new Date(d) : d).replace(':', 'h');

export function ilYa(iso) {
  if (!iso) return 'jamais';
  const sec = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (sec < 60) return 'à l’instant';
  const min = Math.round(sec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24);
  return j === 1 ? 'hier' : `il y a ${j} jours`;
}

export function fmtDuree(minutes) {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}

export function idUnique() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function classeNote(sur20) {
  if (sur20 == null) return '';
  if (sur20 >= 14) return 'bien';
  if (sur20 >= 10) return 'moyen';
  return 'faible';
}

// ---------------------------------------------------------------------
// Fenêtre du bas ("feuille")
// ---------------------------------------------------------------------
export function feuille(titre, construire) {
  const fond = h('div', { class: 'fond-feuille' });
  const panneau = h('div', { class: 'feuille', role: 'dialog', 'aria-modal': 'true', 'aria-label': titre || 'Fenêtre' });
  let fermee = false;
  const fermer = () => {
    if (fermee) return;
    fermee = true;
    panneau.classList.add('ferme');
    fond.classList.add('ferme');
    document.removeEventListener('keydown', echap);
    setTimeout(() => { fond.remove(); panneau.remove(); }, 230);
  };
  const echap = (e) => { if (e.key === 'Escape') fermer(); };
  fond.addEventListener('click', fermer);
  panneau.append(h('div', { class: 'poignee' }));
  if (titre) panneau.append(h('h2', {}, titre));
  panneau.append(construire(fermer));
  document.body.append(fond, panneau);
  document.addEventListener('keydown', echap);

  // Glisser vers le bas pour fermer.
  let depart = null;
  panneau.addEventListener('touchstart', (e) => {
    if (panneau.scrollTop <= 0 && !e.target.closest('input, textarea, select, .pas-de-glisse')) depart = e.touches[0].clientY;
  }, { passive: true });
  panneau.addEventListener('touchmove', (e) => {
    if (depart == null) return;
    const dy = e.touches[0].clientY - depart;
    if (dy > 0) panneau.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panneau.addEventListener('touchend', (e) => {
    if (depart == null) return;
    const dy = e.changedTouches[0].clientY - depart;
    depart = null;
    if (dy > 110) fermer();
    else panneau.style.transform = '';
  });
  return fermer;
}

export function confirmer(message, { texteOui = 'Oui', danger = false } = {}) {
  return new Promise((ok) => {
    feuille(null, (fermer) => h('div', {},
      h('p', { style: { fontSize: '17px', fontWeight: '650', margin: '6px 0 18px' } }, message),
      h('div', { class: 'deux-colonnes' },
        h('button', { class: 'bouton secondaire', onclick: () => { fermer(); ok(false); } }, 'Annuler'),
        h('button', { class: `bouton ${danger ? 'danger' : ''}`, onclick: () => { fermer(); ok(true); } }, texteOui),
      ),
    ));
  });
}

// ---------------------------------------------------------------------
// Petits messages en haut de l'écran
// ---------------------------------------------------------------------
export function toast(message, duree = 2600) {
  let zone = document.querySelector('.toasts');
  if (!zone) {
    zone = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.append(zone);
  }
  const t = h('div', { class: 'toast' }, message);
  zone.append(t);
  setTimeout(() => {
    t.classList.add('sortie');
    setTimeout(() => t.remove(), 260);
  }, duree);
}

// ---------------------------------------------------------------------
// Confettis 🎉
// ---------------------------------------------------------------------
export function confettis(nombre = 70) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const couleurs = ['#7c6cff', '#f06bb8', '#34d399', '#fbbf24', '#38bdf8', '#fb7185'];
  for (let i = 0; i < nombre; i++) {
    const c = h('i', {
      class: 'confetti',
      style: {
        left: `${Math.random() * 100}vw`,
        background: couleurs[i % couleurs.length],
        '--x': `${(Math.random() - 0.5) * 200}px`,
        '--r': `${Math.random() * 900 - 450}deg`,
        '--d': `${1.6 + Math.random() * 1.4}s`,
        animationDelay: `${Math.random() * 0.3}s`,
      },
    });
    document.body.append(c);
    setTimeout(() => c.remove(), 3400);
  }
}

// ---------------------------------------------------------------------
// Animation d'un nombre qui monte
// ---------------------------------------------------------------------
export function animerNombre(el, cible, { decimales = 2, duree = 900, suffixe = '' } = {}) {
  if (cible == null || !Number.isFinite(cible)) {
    el.textContent = '–';
    return;
  }
  if (!animationsOn()) {
    el.textContent = fmt(cible, decimales) + suffixe;
    return;
  }
  const debut = performance.now();
  const etape = (t) => {
    const p = Math.min(1, (t - debut) / duree);
    const e = 1 - (1 - p) ** 3;
    el.textContent = fmt(cible * e, decimales) + suffixe;
    if (p < 1) requestAnimationFrame(etape);
  };
  requestAnimationFrame(etape);
}

/**
 * Coche une case avec une petite animation, puis lance l'action.
 * Si "retirer" est vrai, la ligne glisse et disparaît avant la mise à jour.
 */
export function cocherAnime(bouton, ligne, action, { retirer = false } = {}) {
  if (bouton.dataset.occupe) return;
  bouton.dataset.occupe = '1';
  const coche = !bouton.classList.contains('cochee');
  bouton.classList.toggle('cochee', coche);
  bouton.classList.remove('pop');
  void bouton.offsetWidth;
  bouton.classList.add('pop');
  if (ligne) ligne.classList.toggle('fait', coche);
  if (retirer && coche && ligne) {
    setTimeout(() => ligne.classList.add('disparait'), 380);
    setTimeout(action, 760);
  } else setTimeout(action, 320);
}

export function videEtat(emoji, titre, texte, action) {
  return h('div', { class: 'vide' },
    h('div', { class: 'emoji' }, emoji),
    h('h3', {}, titre),
    texte ? h('p', { class: 'petit' }, texte) : null,
    action ? h('div', { style: { marginTop: '14px' } }, action) : null,
  );
}

/** Petit son (sans fichier) : utilisé par le minuteur. */
let contexteAudio = null;
export function debloquerSon() {
  try {
    contexteAudio = contexteAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (contexteAudio.state === 'suspended') contexteAudio.resume();
  } catch {}
}
export function jouerSon(type = 'fin') {
  try {
    debloquerSon();
    const notes = type === 'fin' ? [660, 880, 1100] : [520, 660];
    notes.forEach((f, i) => {
      const o = contexteAudio.createOscillator();
      const g = contexteAudio.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = contexteAudio.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(contexteAudio.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch {}
}
