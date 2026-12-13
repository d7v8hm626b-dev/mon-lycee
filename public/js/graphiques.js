// Graphiques en SVG faits maison : courbes qui se dessinent, jauges qui se remplissent, barres.

import { s, h, dateDeCle, jourCourt, fmt, animationsOn } from './ui.js';

let compteur = 0;

/** Chemin "lissé" qui passe par tous les points sans inventer de bosses. */
function cheminLisse(pts) {
  const n = pts.length;
  if (n < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const dx = [];
  const pente = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    pente[i] = dx[i] ? (pts[i + 1].y - pts[i].y) / dx[i] : 0;
  }
  const t = [pente[0]];
  for (let i = 1; i < n - 1; i++) t[i] = pente[i - 1] * pente[i] <= 0 ? 0 : (pente[i - 1] + pente[i]) / 2;
  t[n - 1] = pente[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (pente[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / pente[i];
    const b = t[i + 1] / pente[i];
    const somme = a * a + b * b;
    if (somme > 9) {
      const k = 3 / Math.sqrt(somme);
      t[i] = k * a * pente[i];
      t[i + 1] = k * b * pente[i];
    }
  }
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h3 = dx[i] / 3;
    d += ` C${(pts[i].x + h3).toFixed(1)} ${(pts[i].y + t[i] * h3).toFixed(1)} ${(pts[i + 1].x - h3).toFixed(1)} ${(pts[i + 1].y - t[i + 1] * h3).toFixed(1)} ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

/**
 * Courbe interactive.
 * points : [{ date: 'AAAA-MM-JJ', valeur, ... }]
 * surSelection(point, index) : appelée quand on touche / glisse sur un point.
 */
export function courbe({ points, couleur = 'var(--accent)', hauteur = 210, min = null, max = null, references = [], surSelection, pointsNotes = null }) {
  const id = `g${++compteur}`;
  const L = 340;
  const H = hauteur;
  const gauche = 28;
  const droite = 12;
  const haut = 14;
  const bas = 26;
  const toutes = [...points.map((p) => p.valeur), ...references.map((r) => r.valeur), ...(pointsNotes || []).map((p) => p.valeur)];
  let vmin = min ?? Math.max(0, Math.floor(Math.min(...toutes) - 1));
  let vmax = max ?? Math.min(20, Math.ceil(Math.max(...toutes) + 1));
  if (vmax - vmin < 4) {
    const milieu = (vmax + vmin) / 2;
    vmin = Math.max(0, Math.floor(milieu - 2));
    vmax = Math.min(20, vmin + 4);
  }
  const temps = points.map((p) => dateDeCle(p.date).getTime());
  const t0 = Math.min(...temps);
  const t1 = Math.max(...temps);
  const x = (t) => (t1 === t0 ? (gauche + L - droite) / 2 : gauche + ((t - t0) / (t1 - t0)) * (L - droite - gauche));
  const y = (v) => haut + (1 - (v - vmin) / (vmax - vmin)) * (H - haut - bas);

  const svg = s('svg', { class: 'graphique', viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': 'Courbe d’évolution' });
  const defs = s('defs', {},
    s('linearGradient', { id: `${id}-aire`, x1: '0', y1: '0', x2: '0', y2: '1' },
      s('stop', { offset: '0%', style: { 'stop-color': couleur, 'stop-opacity': '0.32' } }),
      s('stop', { offset: '100%', style: { 'stop-color': couleur, 'stop-opacity': '0' } }),
    ),
  );
  svg.append(defs);

  // Grille horizontale + valeurs
  const pas = vmax - vmin > 8 ? 4 : 2;
  for (let v = Math.ceil(vmin / pas) * pas; v <= vmax; v += pas) {
    svg.append(s('line', { class: 'grille', x1: gauche, x2: L - droite, y1: y(v), y2: y(v) }));
    const t = s('text', { class: 'axe', x: gauche - 7, y: y(v) + 4, 'text-anchor': 'end' });
    t.textContent = v;
    svg.append(t);
  }

  // Lignes de référence (objectif, moyenne de classe...)
  for (const r of references) {
    if (r.valeur < vmin || r.valeur > vmax) continue;
    svg.append(s('line', { class: 'ligne-ref', x1: gauche, x2: L - droite, y1: y(r.valeur), y2: y(r.valeur), style: { stroke: r.couleur || 'var(--texte-3)' } }));
    const t = s('text', { class: 'axe', x: L - droite, y: y(r.valeur) - 5, 'text-anchor': 'end', style: { fill: r.couleur || 'var(--texte-3)', 'font-weight': '700' } });
    t.textContent = r.libelle;
    svg.append(t);
  }

  // Dates (début et fin)
  if (points.length) {
    const premier = s('text', { class: 'axe', x: x(t0), y: H - 6, 'text-anchor': points.length > 1 ? 'start' : 'middle' });
    premier.textContent = jourCourt(points[0].date);
    svg.append(premier);
    if (points.length > 1) {
      const dernier = s('text', { class: 'axe', x: x(t1), y: H - 6, 'text-anchor': 'end' });
      dernier.textContent = jourCourt(points[points.length - 1].date);
      svg.append(dernier);
    }
  }

  // Notes individuelles (petits points discrets)
  for (const p of pointsNotes || []) {
    svg.append(s('circle', { cx: x(dateDeCle(p.date).getTime()), cy: y(p.valeur), r: 3, style: { fill: couleur, opacity: '0.35' } }));
  }

  // Aire + courbe
  if (points.length > 1) {
    const d = cheminLisse(points.map((p, i) => ({ x: x(temps[i]), y: y(p.valeur) })));
    svg.append(s('path', { class: 'aire', d: `${d} L${x(t1)} ${H - bas} L${x(t0)} ${H - bas} Z`, fill: `url(#${id}-aire)` }));
    svg.append(s('path', { class: 'courbe dessine', d, pathLength: '1', style: { stroke: couleur, '--long': '1' } }));
  }

  // Repère vertical + points
  const guide = s('line', { x1: 0, x2: 0, y1: haut, y2: H - bas, style: { stroke: 'var(--texte-3)', 'stroke-width': '1', opacity: '0' } });
  svg.append(guide);
  const cercles = points.map((p, i) => {
    const c = s('circle', { class: 'point', cx: x(temps[i]), cy: y(p.valeur), r: points.length > 25 ? 3.5 : 5, style: { fill: 'var(--surface)', stroke: couleur, 'stroke-width': '2.5' } });
    svg.append(c);
    return c;
  });

  let actif = -1;
  const choisir = (i) => {
    if (i === actif || i < 0) return;
    actif = i;
    cercles.forEach((c, k) => c.classList.toggle('actif', k === i));
    guide.setAttribute('x1', x(temps[i]));
    guide.setAttribute('x2', x(temps[i]));
    guide.style.opacity = '0.5';
    if (surSelection) surSelection(points[i], i);
  };
  const viser = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * L;
    let meilleur = 0;
    let ecart = Infinity;
    temps.forEach((t, i) => {
      const dx = Math.abs(x(t) - px);
      if (dx < ecart) { ecart = dx; meilleur = i; }
    });
    choisir(meilleur);
  };
  svg.addEventListener('pointerdown', viser);
  svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') viser(e); });
  svg.choisir = choisir;
  return svg;
}

/** Jauge circulaire qui se remplit. */
export function anneau({ valeur, max = 20, taille = 120, epaisseur = 12, couleur = 'var(--accent)', contenu = null }) {
  const r = (taille - epaisseur) / 2;
  const c = 2 * Math.PI * r;
  const frac = valeur == null ? 0 : Math.max(0, Math.min(1, valeur / max));
  const arc = s('circle', {
    class: 'valeur-jauge', cx: taille / 2, cy: taille / 2, r, fill: 'none', 'stroke-width': epaisseur,
    'stroke-dasharray': c.toFixed(2), style: { 'stroke-dashoffset': c.toFixed(2), stroke: couleur },
  });
  const svg = s('svg', { width: taille, height: taille, viewBox: `0 0 ${taille} ${taille}` },
    s('circle', { class: 'fond-jauge', cx: taille / 2, cy: taille / 2, r, fill: 'none', 'stroke-width': epaisseur }),
    arc,
  );
  if (animationsOn()) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      arc.style.strokeDashoffset = (c * (1 - frac)).toFixed(2);
    }));
  } else {
    arc.style.transition = 'none';
    arc.style.strokeDashoffset = (c * (1 - frac)).toFixed(2);
  }
  return h('div', { class: 'jauge', style: { width: `${taille}px`, height: `${taille}px` } }, svg, h('div', { class: 'centre-jauge' }, contenu));
}

/** Barres verticales (minutes de sport par semaine, temps de révision par matière...). */
export function barres({ donnees, hauteur = 150, format = (v) => fmt(v, 0), objectif = null }) {
  const L = 340;
  const H = hauteur;
  const bas = 22;
  const haut = 18;
  const max = Math.max(1, objectif || 0, ...donnees.map((d) => d.valeur));
  const largeur = (L - 10) / Math.max(1, donnees.length);
  const svg = s('svg', { class: 'graphique', viewBox: `0 0 ${L} ${H}` });
  if (objectif) {
    const yo = haut + (1 - objectif / max) * (H - haut - bas);
    svg.append(s('line', { class: 'ligne-ref', x1: 0, x2: L, y1: yo, y2: yo, style: { stroke: 'var(--vert)' } }));
  }
  donnees.forEach((d, i) => {
    const hb = (d.valeur / max) * (H - haut - bas);
    const xb = 5 + i * largeur + largeur * 0.18;
    const lb = largeur * 0.64;
    svg.append(s('rect', {
      class: 'barre-anim', x: xb, y: H - bas - hb, width: lb, height: Math.max(0, hb), rx: Math.min(8, lb / 3),
      style: { fill: d.couleur || 'var(--accent)', 'animation-delay': `${i * 50}ms` },
    }));
    const etiquette = s('text', { class: 'axe', x: xb + lb / 2, y: H - 6, 'text-anchor': 'middle' });
    etiquette.textContent = d.libelle;
    svg.append(etiquette);
    if (d.valeur > 0) {
      const v = s('text', { class: 'axe', x: xb + lb / 2, y: H - bas - hb - 5, 'text-anchor': 'middle', style: { fill: 'var(--texte-2)', 'font-weight': '700' } });
      v.textContent = format(d.valeur);
      svg.append(v);
    }
  });
  return svg;
}
