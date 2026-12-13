// Noms lisibles, logos et couleurs des matières (à partir des noms Pronote).
// Les logos sont dessinés en SVG : ils s'affichent pareil sur PC et sur iPhone
// (contrairement aux emojis drapeaux, que Windows ne sait pas afficher).

import { h } from './ui.js';

// Dessins des logos (traits blancs sur une tuile de couleur), grille 24 × 24.
const LOGOS = {
  maths: '<path d="M17 5H7l6 7-6 7h10"/>',
  droit: '<path d="M12 4v16M8.5 20h7M5 7.5h14"/><path d="M5 7.5 2.5 13a2.6 2.6 0 0 0 5 0zM19 7.5 16.5 13a2.6 2.6 0 0 0 5 0z"/>',
  management: '<path d="M3 20h18"/><path d="M6 20v-6M11 20V9M16 20v-9"/><path d="m5 9 5-4 4 3 5-4"/>',
  rh: '<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.3"/><path d="M15.8 14.3A4.6 4.6 0 0 1 21 19"/>',
  gf: '<path d="M17 6.5a6.5 6.5 0 1 0 0 11"/><path d="M4 10.5h9M4 13.5h9"/>',
  mercatique: '<path d="M3.5 10.5v3a1 1 0 0 0 1 1H7l5 4V5.5l-5 4H4.5a1 1 0 0 0-1 1z"/><path d="M15.5 9a3.6 3.6 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  sig: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 19.5h20M10 8.5l-2 2 2 2M14 8.5l2 2-2 2"/>',
  philo: '<path d="M20.5 11.5a8 8 0 0 1-11.7 7.1L3.5 20l1.3-4.6A8 8 0 1 1 20.5 11.5z"/><path d="M10 9.3a2.2 2.2 0 1 1 3.3 1.9c-.8.4-1.2 1-1.2 1.8M12.1 15.4h.01"/>',
  francais: '<path d="M2.5 5.5h6a3.5 3.5 0 0 1 3.5 3.5v11a2.7 2.7 0 0 0-2.7-2.7H2.5z"/><path d="M21.5 5.5h-6A3.5 3.5 0 0 0 12 9v11a2.7 2.7 0 0 1 2.7-2.7h6.8z"/>',
  hg: '<circle cx="11" cy="9.5" r="6.3"/><path d="M4.7 9.5h12.6M11 3.2c-1.9 1.7-2.8 3.8-2.8 6.3s.9 4.6 2.8 6.3M11 3.2c1.9 1.7 2.8 3.8 2.8 6.3s-.9 4.6-2.8 6.3"/><path d="M18.6 4.4a9 9 0 0 1-11.9 12.9"/><path d="M11 18.6v2.4M7.5 21h7"/>',
  eps: '<path d="M2.5 12h4l2.5-6.5 5 13 2.5-6.5h5"/>',
  emc: '<path d="M3 20.5h18M5.5 20.5V11M10 20.5V11M14 20.5V11M18.5 20.5V11"/><path d="M12 3.5 3 8.5h18z"/>',
  sciences: '<path d="M9 3h6M10 3v6.5L4.6 18.4A1.8 1.8 0 0 0 6.2 21h11.6a1.8 1.8 0 0 0 1.6-2.6L14 9.5V3"/><path d="M7.2 15h9.6"/>',
  eco: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  livre: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M6.5 17A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5"/>',
};

// Petits drapeaux dessinés (pas d'emoji : Windows ne sait pas afficher les drapeaux emoji).
// cadre = [x, y, largeur, hauteur] ; l'oral a un drapeau plus petit et une bulle de parole.
const CADRE_NORMAL = [2.5, 5.5, 19, 13];
const CADRE_ORAL = [1.8, 3, 15.5, 10.6];
const BULLE = '<path d="M13.6 13.2h7.1a1.6 1.6 0 0 1 1.6 1.6v3.7a1.6 1.6 0 0 1-1.6 1.6h-3.6l-2.7 2.2v-2.2h-.8a1.6 1.6 0 0 1-1.6-1.6v-3.7a1.6 1.6 0 0 1 1.6-1.6z" fill="#fff" stroke="none"/><circle cx="14.8" cy="16.65" r=".85" style="fill:var(--couleur)" stroke="none"/><circle cx="17.15" cy="16.65" r=".85" style="fill:var(--couleur)" stroke="none"/><circle cx="19.5" cy="16.65" r=".85" style="fill:var(--couleur)" stroke="none"/>';

function bord([x, y, l, ht]) {
  return `<rect x="${x}" y="${y}" width="${l}" height="${ht}" rx="2" fill="none" stroke="#fff" stroke-width="1.5"/>`;
}

// Un <svg> imbriqué découpe tout ce qui dépasse du drapeau (sans identifiant, donc réutilisable).
function cadre([x, y, l, ht], contenu) {
  return `<svg x="${x}" y="${y}" width="${l}" height="${ht}" viewBox="${x} ${y} ${l} ${ht}" overflow="hidden">${contenu}</svg>${bord([x, y, l, ht])}`;
}

function drapeauRoyaumeUni(c) {
  const [x, y, l, ht] = c;
  const x2 = x + l; const y2 = y + ht; const cx = x + l / 2; const cy = y + ht / 2;
  const e = ht / 13; // épaisseur relative
  return cadre(c, `<g stroke-linecap="butt" fill="none"><rect x="${x}" y="${y}" width="${l}" height="${ht}" fill="#1f3c88" stroke="none"/>`
    + `<path d="M${x} ${y}L${x2} ${y2}M${x2} ${y}L${x} ${y2}" stroke="#fff" stroke-width="${2.6 * e}"/>`
    + `<path d="M${x} ${y}L${x2} ${y2}M${x2} ${y}L${x} ${y2}" stroke="#e8112d" stroke-width="${0.9 * e}"/>`
    + `<path d="M${x} ${cy}H${x2}M${cx} ${y}V${y2}" stroke="#fff" stroke-width="${4.2 * e}"/>`
    + `<path d="M${x} ${cy}H${x2}M${cx} ${y}V${y2}" stroke="#e8112d" stroke-width="${2.3 * e}"/></g>`);
}

function drapeauBandes(c, couleurs, { vertical = false, parts = null } = {}) {
  const [x, y, l, ht] = c;
  const poids = parts || couleurs.map(() => 1);
  const total = poids.reduce((a, b) => a + b, 0);
  let pos = 0;
  const bandes = couleurs.map((coul, i) => {
    const d = pos / total; pos += poids[i]; const f = pos / total;
    return vertical
      ? `<rect x="${x + l * d}" y="${y}" width="${l * (f - d) + 0.05}" height="${ht}" fill="${coul}" stroke="none"/>`
      : `<rect x="${x}" y="${y + ht * d}" width="${l}" height="${ht * (f - d) + 0.05}" fill="${coul}" stroke="none"/>`;
  }).join('');
  return cadre(c, bandes);
}

const DRAPEAUX = {
  anglais: drapeauRoyaumeUni,
  espagnol: (c) => drapeauBandes(c, ['#c60b1e', '#ffc400', '#c60b1e'], { parts: [1, 2, 1] }),
  allemand: (c) => drapeauBandes(c, ['#1a1a1a', '#dd0000', '#ffce00']),
  italien: (c) => drapeauBandes(c, ['#009246', '#ffffff', '#ce2b37'], { vertical: true }),
};

function logoLangue(langue) {
  return { normal: DRAPEAUX[langue](CADRE_NORMAL), oral: DRAPEAUX[langue](CADRE_ORAL) + BULLE };
}

function logoTexte(lettres) {
  return `<text x="12" y="16.2" text-anchor="middle" font-size="11.5" font-weight="800" letter-spacing="-0.3" fill="currentColor" stroke="none">${lettres}</text>`;
}

const REGLES = [
  [/^MATH/i, 'Mathématiques', 'Maths', '📐', 'maths', LOGOS.maths],
  [/DROIT/i, 'Droit & Économie', 'Droit-éco', '⚖️', 'droit', LOGOS.droit],
  [/MSGN|MANAGEMENT|SC\.? ?GESTION|SCIENCES DE GESTION/i, 'Management (MSGN)', 'MSGN', '📊', 'management', LOGOS.management],
  [/RESS|\bRH\b|COMMUNICAT/i, 'RH & Communication', 'RH & Com', '🤝', 'rh', LOGOS.rh],
  [/GEST.*FIN|FINANCE/i, 'Gestion & Finance', 'Gestion-fin', '💶', 'gf', LOGOS.gf],
  [/MERCATIQUE|MARKETING/i, 'Mercatique', 'Mercatique', '🛍️', 'mercatique', LOGOS.mercatique],
  [/SYST.*INFO|\bSIG\b/i, 'Systèmes d’information', 'SIG', '💻', 'sig', LOGOS.sig],
  [/PHILO/i, 'Philosophie', 'Philo', '💭', 'philo', LOGOS.philo],
  [/FRAN/i, 'Français', 'Français', '📖', 'francais', LOGOS.francais],
  [/HIST|GEOGRAPHIE/i, 'Histoire-Géographie', 'Histoire-géo', '🌍', 'hg', LOGOS.hg],
  [/ANGLAIS/i, 'Anglais', 'Anglais', '🇬🇧', 'anglais', logoLangue('anglais')],
  [/ESPAGNOL/i, 'Espagnol', 'Espagnol', '🇪🇸', 'lv2', logoLangue('espagnol')],
  [/ALLEMAND/i, 'Allemand', 'Allemand', '🇩🇪', 'lv2', logoLangue('allemand')],
  [/ITALIEN/i, 'Italien', 'Italien', '🇮🇹', 'lv2', logoLangue('italien')],
  [/ARABE/i, 'Arabe', 'Arabe', '🌙', 'lv2', logoTexte('AR')],
  [/PHYSIQUE.*SPORT|\bEPS\b|ED\.? ?PHYS/i, 'EPS', 'EPS', '🏃', 'eps', LOGOS.eps],
  [/MORAL|\bEMC\b|CIVIQUE/i, 'EMC', 'EMC', '🏛️', 'emc', LOGOS.emc],
  [/PHYSIQUE|CHIMIE|SCIENCE|SVT|BIO/i, 'Sciences', 'Sciences', '🔬', 'sciences', LOGOS.sciences],
  [/ECONOMI/i, 'Économie', 'Éco', '📈', 'eco', LOGOS.eco],
];

const COULEURS = {
  maths: '#4f7cff',
  droit: '#ef4444',
  management: '#f59e0b',
  rh: '#fb7a3c',
  gf: '#0ea5e9',
  mercatique: '#d946ef',
  sig: '#6366f1',
  philo: '#8b5cf6',
  francais: '#ec4899',
  hg: '#10b981',
  anglais: '#06b6d4',
  lv2: '#d9480f',
  eps: '#22c55e',
  emc: '#a855f7',
  sciences: '#14b8a6',
  eco: '#f43f5e',
};
const SECOURS = ['#4f7cff', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#06b6d4', '#ec4899', '#22c55e', '#f97316', '#6366f1'];

const cache = new Map();

function titre(texte) {
  return texte.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}

function sousNom(texte) {
  const t = texte.trim().toLowerCase();
  if (t.startsWith('ecrit') || t.startsWith('écrit')) return 'Écrit';
  if (t.startsWith('oral')) return 'Oral';
  return titre(texte.trim());
}

/**
 * À partir d'un nom Pronote ("ANGLAIS LV1 > Ecrit"), renvoie :
 * { nom, court, emoji, cle, couleur, logo, parent, sous }
 */
export function infoMatiere(nomPronote = '') {
  if (cache.has(nomPronote)) return cache.get(nomPronote);
  const [parentBrut, sousBrut] = String(nomPronote).split('>');
  const parent = parentBrut.trim();
  const regle = REGLES.find(([re]) => re.test(parent));
  let hash = 0;
  for (const c of parent) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const base = regle
    ? { nom: regle[1], court: regle[2], emoji: regle[3], cle: regle[4], logo: regle[5] }
    : { nom: titre(parent), court: titre(parent).slice(0, 14), emoji: '📘', cle: `autre-${hash}`, logo: LOGOS.livre };
  const sous = sousBrut ? sousNom(sousBrut) : null;
  // Langues : un drapeau (et une bulle de parole pour l'oral).
  if (base.logo && typeof base.logo === 'object') base.logo = sous === 'Oral' ? base.logo.oral : base.logo.normal;
  const info = {
    ...base,
    nom: sous ? `${base.nom} · ${sous}` : base.nom,
    court: sous ? `${base.court} ${sous.toLowerCase()}` : base.court,
    nomParent: base.nom,
    parent,
    sous,
    couleur: COULEURS[base.cle] || SECOURS[hash % SECOURS.length],
    pronote: nomPronote,
  };
  cache.set(nomPronote, info);
  return info;
}

/** Tuile avec le logo de la matière (taille : 'normal' ou 'petit'). */
export function logoMatiere(matiere, taille = 'normal') {
  const info = typeof matiere === 'string' ? infoMatiere(matiere) : matiere;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = info.logo;
  return h('span', { class: `logo-matiere ${taille === 'petit' ? 'petit' : ''}`, style: { '--couleur': info.couleur }, title: info.nom }, svg);
}

/** Tuile avec un emoji (pour ce qui n'est pas une matière : sport, perso...). */
export function tuileEmoji(emoji, couleur = 'var(--accent)') {
  return h('span', { class: 'icone-matiere', style: { '--couleur': couleur } }, emoji);
}

/** Liste des matières connues (pour les menus déroulants). */
export function listeMatieres(pronote) {
  const noms = new Set();
  for (const p of Object.values(pronote?.moyennes || {})) for (const m of p.matieres || []) noms.add(m.matiere.split('>')[0].trim());
  for (const n of pronote?.notes || []) noms.add(n.matiere.split('>')[0].trim());
  for (const c of pronote?.edt || []) if (c.type === 'cours') noms.add(c.matiere.split('>')[0].trim());
  const infos = [...noms].map((n) => infoMatiere(n));
  const parNom = new Map();
  for (const i of infos) if (!parNom.has(i.nom)) parNom.set(i.nom, i);
  return [...parNom.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

export const COULEURS_PERSO = ['#7c6cff', '#f06bb8', '#22c55e', '#f59e0b', '#06b6d4', '#ef4444', '#a855f7', '#64748b'];
