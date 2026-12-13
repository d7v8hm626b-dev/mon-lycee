// Onglet Notes : matières, courbes, simulateur et coach Parcoursup.

import { h, remplir, majuscule, icone, fmt, fmt1, signe, jourCourt, classeNote } from '../ui.js';
import { store } from '../store.js';
import {
  bilan, periodeCourante, periodesUtiles, evolution, simuler, noteNecessaire, moyennesParParent, sur20,
} from '../calculs.js';
import { infoMatiere, logoMatiere } from '../matieres.js';
import { courbe, anneau } from '../graphiques.js';
import { ligneNote, bannieresEtat } from './accueil.js';

const ONGLETS = [
  ['matieres', 'Matières'],
  ['courbes', 'Courbes'],
  ['simulateur', 'Simuler'],
  ['coach', 'Coach'],
];

let periodeId = null;
const ouvertes = new Set();
let matiereCourbe = null;
const simu = { matiere: null, note: 14, coef: 1, mode: 'matiere', cible: 12, matiereCible: null, coefCible: 1 };

export const FORMATIONS = [
  {
    id: 'ect', nom: 'Prépa ECT', emoji: '🎓', desc: 'Prépa économique et commerciale, voie technologique',
    conseil: 'La régularité compte beaucoup, avec les maths, le droit-éco, le management et les deux langues.',
    matieres: { maths: 3, droit: 3, management: 3, anglais: 2, lv2: 2, philo: 2, hg: 1 },
  },
  {
    id: 'gea', nom: 'BUT GEA', emoji: '📊', desc: 'Gestion des entreprises et des administrations',
    conseil: 'Le management et la gestion, les maths, l’expression écrite et l’anglais sont regardés de près.',
    matieres: { management: 3, maths: 2, droit: 2, rh: 2, anglais: 2, philo: 1 },
  },
  {
    id: 'eco', nom: 'Licence Éco-Gestion', emoji: '📈', desc: 'Économie et gestion à l’université',
    conseil: 'Les maths sont très importantes, avec l’économie, l’anglais et la méthode de travail.',
    matieres: { maths: 3, droit: 2, management: 2, anglais: 2, philo: 1, hg: 1 },
  },
  {
    id: 'aes', nom: 'Licence AES', emoji: '🏛️', desc: 'Administration économique et sociale',
    conseil: 'Le droit-éco, l’histoire-géo, l’expression écrite (philo) et l’anglais comptent beaucoup.',
    matieres: { droit: 3, hg: 2, philo: 2, anglais: 2, management: 1, maths: 1 },
  },
  {
    id: 'droit', nom: 'Licence de Droit', emoji: '⚖️', desc: 'Droit à l’université',
    conseil: 'L’expression écrite et l’argumentation (philo), le droit-éco et l’histoire-géo sont essentiels.',
    matieres: { philo: 3, droit: 3, hg: 2, anglais: 2, emc: 1, francais: 2 },
  },
];

function choisirPeriode(periodes, avecAnnee = false) {
  const ids = periodes.map((p) => p.id);
  if (avecAnnee) ids.push('annee');
  if (!ids.includes(periodeId)) periodeId = periodeCourante(store.pronote)?.id || ids[0] || null;
  return periodeId;
}

function pucesPeriodes(periodes, avecAnnee = false) {
  const liste = [...periodes.map((p) => [p.id, p.nom]), ...(avecAnnee && periodes.length > 1 ? [['annee', 'Année']] : [])];
  if (liste.length < 2) return null;
  return h('div', { class: 'puces', style: { marginBottom: '12px' } }, liste.map(([id, nom]) => h('button', {
    class: `puce ${id === periodeId ? 'active' : ''}`,
    onclick: () => { periodeId = id; store.notifier(); },
  }, nom)));
}

// ---------------------------------------------------------------------
// Matières
// ---------------------------------------------------------------------
function bandeNote(v) {
  if (v >= 16) return { nom: '16+', couleur: '#10b981' };
  if (v >= 14) return { nom: '14-16', couleur: '#22c55e' };
  if (v >= 12) return { nom: '12-14', couleur: '#84cc16' };
  if (v >= 10) return { nom: '10-12', couleur: '#eab308' };
  if (v >= 8) return { nom: '8-10', couleur: '#f97316' };
  return { nom: '<8', couleur: '#ef4444' };
}

function couleurMoyenne(v) {
  if (v == null) return 'var(--texte)';
  if (v >= 14) return 'var(--vert)';
  if (v < 10) return 'var(--rouge)';
  return 'var(--texte)';
}

function pastilleEcart(v, classe) {
  if (v == null || classe == null) return null;
  const d = v - classe;
  const bon = d >= 0;
  return h('span', { class: `pastille-ecart ${bon ? 'bon' : 'mauvais'}`, title: 'Écart avec la moyenne de la classe' },
    bon ? '▲' : '▼', ` ${fmt(Math.abs(d), 1)}`);
}

function resumePeriode(b) {
  const matieres = b.matieres.filter((m) => m.moi != null);
  const notes = b.notes.filter((n) => n.valeur != null);
  const meilleure = [...matieres].sort((x, y) => y.moi - x.moi)[0];
  const faible = [...matieres].sort((x, y) => x.moi - y.moi)[0];
  const devant = matieres.filter((m) => m.classe != null && m.moi >= m.classe).length;
  const avecClasse = matieres.filter((m) => m.classe != null).length;

  const bandes = ['<8', '8-10', '10-12', '12-14', '14-16', '16+'];
  const compte = Object.fromEntries(bandes.map((x) => [x, 0]));
  const couleurs = {};
  for (const n of notes) {
    const bd = bandeNote(sur20(n));
    compte[bd.nom] += 1;
    couleurs[bd.nom] = bd.couleur;
  }
  const maxCompte = Math.max(1, ...Object.values(compte));
  const histogramme = h('div', { class: 'histogramme' }, bandes.map((x, i) => h('div', { class: 'colonne-histo' },
    h('span', { class: 'nb' }, compte[x] || ''),
    h('div', { class: 'barre-histo', style: { height: `${Math.max(4, (compte[x] / maxCompte) * 64)}px`, background: couleurs[x] || bandeNote([4, 9, 11, 13, 15, 17][i]).couleur, opacity: compte[x] ? '1' : '0.25', animationDelay: `${i * 60}ms` } }),
    h('span', { class: 'libelle' }, x),
  )));

  const tuile = (emoji, titre, valeur, sous, couleur) => h('div', { class: 'tuile-stat' },
    h('div', { class: 'tete' }, h('span', {}, emoji), titre),
    h('div', { class: 'valeur', style: { color: couleur || 'var(--texte)' } }, valeur),
    h('div', { class: 'sous tronque' }, sous),
  );

  return h('div', { class: 'carte anim resume-notes', style: { '--i': 0 } },
    h('div', { class: 'ligne-flex', style: { gap: '16px' } },
      anneau({
        valeur: b.generale, max: 20, taille: 104, epaisseur: 11, couleur: 'url(#degrade-jauge)',
        contenu: h('div', {}, h('div', { style: { fontSize: '26px', fontWeight: '850', letterSpacing: '-0.03em' } }, fmt(b.generale, 2)), h('div', { class: 'tres-petit texte-3' }, '/ 20')),
      }),
      h('div', { class: 'flex-1' },
        h('div', { class: 'gras', style: { fontSize: '18px' } }, 'Moyenne générale'),
        h('div', { class: 'texte-2 petit' }, `${notes.length} notes · ${matieres.length} matières`),
        b.generaleClasse != null ? h('div', { class: 'ligne-flex', style: { gap: '8px', marginTop: '8px' } },
          h('span', { class: 'petit texte-2' }, `Classe ${fmt(b.generaleClasse)}`), pastilleEcart(b.generale, b.generaleClasse)) : null,
      ),
    ),
    h('div', { class: 'tuiles-stats' },
      meilleure ? tuile('🏆', 'Point fort', fmt(meilleure.moi, 1), infoMatiere(meilleure.matiere).nom, 'var(--vert)') : null,
      faible ? tuile('🎯', 'À booster', fmt(faible.moi, 1), infoMatiere(faible.matiere).nom, faible.moi < 10 ? 'var(--rouge)' : 'var(--orange)') : null,
      avecClasse ? tuile('👥', 'Vs classe', `${devant}/${avecClasse}`, 'matières devant', 'var(--accent-texte)') : null,
    ),
    notes.length ? h('div', { style: { marginTop: '16px' } },
      h('div', { class: 'petit gras texte-2', style: { marginBottom: '8px' } }, 'Répartition de tes notes'),
      histogramme,
    ) : null,
  );
}

function vueMatieres(naviguer) {
  const pronote = store.pronote;
  const b = bilan(pronote, periodeId);
  if (!b.matieres.length) return h('div', { class: 'carte' }, h('p', { class: 'texte-2' }, 'Pas encore de notes pour cette période.'));
  const cartes = b.matieres.map((m, i) => {
    const info = infoMatiere(m.matiere);
    const ouverte = ouvertes.has(m.matiere);
    const v = m.moi;
    const nbNotes = m.notes.filter((n) => n.valeur != null).length;
    let courbeMatiere = null;
    if (ouverte) {
      const points = m.notes.filter((n) => n.valeur != null).map((n) => ({ date: n.date, valeur: sur20(n), notes: [n] })).sort((x, y) => (x.date < y.date ? -1 : 1));
      if (points.length >= 2) {
        courbeMatiere = courbe({
          points, couleur: info.couleur, hauteur: 150,
          references: m.classe != null ? [{ valeur: m.classe, libelle: 'classe', couleur: 'var(--texte-3)' }] : [],
        });
      }
    }
    return h('div', { class: 'matiere anim', style: { '--i': Math.min(i + 1, 10), '--couleur': info.couleur } },
      h('div', {
        class: 'matiere-tete',
        role: 'button',
        'aria-expanded': String(ouverte),
        onclick: () => { if (ouverte) ouvertes.delete(m.matiere); else ouvertes.add(m.matiere); store.notifier(); },
      },
      logoMatiere(info),
      h('div', { class: 'flex-1' },
        h('div', { class: 'nom tronque' }, info.nom),
        h('div', { class: 'petit texte-2' }, `${nbNotes} note${nbNotes > 1 ? 's' : ''}`, m.classe != null ? ` · classe ${fmt(m.classe)}` : ''),
        h('div', { class: 'barre-comparaison' },
          h('div', { class: 'remplie', style: { width: `${((v || 0) / 20) * 100}%` } }),
          m.classe != null ? h('div', { class: 'repere', style: { left: `${(m.classe / 20) * 100}%` } }) : null,
        ),
      ),
      h('div', { class: 'bloc-moyenne' },
        h('div', { class: 'moy', style: { color: couleurMoyenne(v) } }, fmt(v)),
        pastilleEcart(v, m.classe),
      )),
      ouverte ? h('div', { class: 'matiere-notes' },
        courbeMatiere ? h('div', { style: { padding: '10px 0 2px' } }, courbeMatiere) : null,
        h('div', { class: 'liste' }, m.notes.map((n) => ligneNote(n, { avecMatiere: false }))),
        h('div', { class: 'ligne-flex', style: { justifyContent: 'flex-end', gap: '8px', paddingTop: '6px' } },
          h('button', { class: 'bouton petit secondaire', onclick: () => { matiereCourbe = m.matiere.split('>')[0].trim(); naviguer('#/notes/courbes'); } }, icone('courbes'), 'Courbe'),
          h('button', { class: 'bouton petit secondaire', onclick: () => { simu.matiere = m.matiere; naviguer('#/notes/simulateur'); } }, icone('calculette'), 'Simuler'),
        ),
      ) : null,
    );
  });
  return h('div', {}, resumePeriode(b), cartes,
    h('p', { class: 'centre texte-3 tres-petit', style: { marginTop: '6px' } }, 'Touche une matière pour voir ses notes et sa courbe. ▲▼ = écart avec la moyenne de la classe (trait sur la barre).'));
}

// ---------------------------------------------------------------------
// Courbes
// ---------------------------------------------------------------------
function vueCourbes() {
  const pronote = store.pronote;
  const b = bilan(pronote, periodeId);
  const parents = [...new Set(b.matieres.map((m) => m.matiere.split('>')[0].trim()))];
  if (matiereCourbe && !parents.includes(matiereCourbe)) matiereCourbe = null;
  const info = matiereCourbe ? infoMatiere(matiereCourbe) : null;
  const couleur = info ? info.couleur : 'var(--accent)';
  const points = evolution(pronote, periodeId, matiereCourbe);
  const detail = h('div', { class: 'info-bulle' }, 'Touche la courbe (ou glisse ton doigt) pour voir le détail.');

  const puces = h('div', { class: 'puces', style: { marginBottom: '12px' } },
    h('button', { class: `puce ${!matiereCourbe ? 'active' : ''}`, onclick: () => { matiereCourbe = null; store.notifier(); } }, 'Générale'),
    parents.map((p) => {
      const i = infoMatiere(p);
      return h('button', { class: `puce ${matiereCourbe === p ? 'active' : ''}`, onclick: () => { matiereCourbe = p; store.notifier(); } },
        h('span', { class: 'pastille', style: { '--couleur': i.couleur } }), i.court);
    }),
  );

  let graphique;
  if (points.length >= 1) {
    const references = [];
    if (!matiereCourbe && b.generaleClasse != null && periodeId !== 'annee') references.push({ valeur: b.generaleClasse, libelle: 'classe', couleur: 'var(--texte-3)' });
    const notesPoints = matiereCourbe
      ? b.notes.filter((n) => n.matiere.split('>')[0].trim() === matiereCourbe && n.valeur != null).map((n) => ({ date: n.date, valeur: sur20(n) }))
      : null;
    graphique = courbe({
      points,
      couleur,
      references,
      pointsNotes: notesPoints,
      surSelection: (p) => {
        remplir(detail, h('div', { class: 'ligne-flex entre' }, h('b', {}, jourCourt(p.date)), h('b', { style: { color: couleur } }, `${matiereCourbe ? 'Moyenne' : 'Générale'} : ${fmt(p.valeur)}`)),
          ...p.notes.map((n) => h('div', { class: 'petit texte-2', style: { marginTop: '4px' } },
            `${infoMatiere(n.matiere).nom} : `, h('b', { style: { color: 'var(--texte)' } }, `${fmt(n.valeur)}/${fmt(n.sur)}`),
            n.coef !== 1 ? ` (coef ${fmt(n.coef)})` : '', n.commentaire ? ` · ${n.commentaire}` : '')),
        );
      },
    });
  }
  const derniere = points.length ? points[points.length - 1].valeur : null;
  const premiere = points.length ? points[0].valeur : null;

  const carte = h('div', { class: 'carte anim', style: { '--i': 0 } },
    h('div', { class: 'carte-titre' },
      h('div', {},
        h('h2', {}, info ? info.nom : 'Moyenne générale'),
        h('div', { class: 'petit texte-2' }, points.length > 1 ? `Depuis le ${jourCourt(points[0].date)} : ` : '',
          points.length > 1 ? h('b', { class: derniere >= premiere ? 'vert' : 'rouge' }, signe(derniere - premiere)) : ''),
      ),
      h('div', { style: { fontSize: '30px', fontWeight: '850', color: couleur, fontVariantNumeric: 'tabular-nums' } }, fmt(derniere)),
    ),
    graphique || h('p', { class: 'texte-2 petit' }, 'Pas encore assez de notes pour tracer une courbe.'),
    graphique ? detail : null,
  );

  return h('div', {}, puces, carte, comparaisonPeriodes(1));
}

function comparaisonPeriodes(i) {
  const pronote = store.pronote;
  const periodes = periodesUtiles(pronote).filter((p) => pronote.moyennes?.[p.id]?.generale != null);
  if (periodes.length < 2) return null;
  const [p1, p2] = periodes.slice(-2);
  const a = moyennesParParent(pronote, [p1.id]);
  const b = moyennesParParent(pronote, [p2.id]);
  const parents = [...new Set([...a.keys(), ...b.keys()])];
  const rangee = (nom, v1, v2, couleur) => h('div', { class: 'rangee' },
    h('div', { class: 'nom tronque' }, nom),
    h('div', { class: 'duo' },
      h('div', { class: 'b', style: { width: `${((v1 || 0) / 20) * 82}%`, background: 'var(--surface-3)' } }, h('span', { class: 'v' }, fmt(v1))),
      h('div', { class: 'b', style: { width: `${((v2 || 0) / 20) * 82}%`, background: couleur, animationDelay: '120ms' } }, h('span', { class: 'v' }, fmt(v2), v1 != null && v2 != null ? ` (${signe(v2 - v1)})` : '')),
    ),
  );
  return h('div', { class: 'carte anim barres-comparaison', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, `${p1.nom} vs ${p2.nom}`)),
    h('div', { class: 'ligne-flex petit texte-2', style: { marginBottom: '12px', gap: '14px' } },
      h('span', { class: 'ligne-flex', style: { gap: '6px' } }, h('span', { class: 'pastille', style: { '--couleur': 'var(--surface-3)' } }), p1.nom),
      h('span', { class: 'ligne-flex', style: { gap: '6px' } }, h('span', { class: 'pastille' }), p2.nom),
    ),
    rangee('Générale', pronote.moyennes[p1.id].generale, pronote.moyennes[p2.id].generale, 'var(--accent)'),
    parents.map((p) => rangee(infoMatiere(p).court, a.get(p), b.get(p), infoMatiere(p).couleur)),
  );
}

// ---------------------------------------------------------------------
// Simulateur
// ---------------------------------------------------------------------
function selectMatiere(matieres, valeur, surChangement) {
  return h('select', { onchange: (e) => surChangement(e.target.value) },
    matieres.map((m) => h('option', { value: m.matiere, selected: m.matiere === valeur }, infoMatiere(m.matiere).nom)));
}

function choixCoef(valeur, surChangement) {
  return h('div', { class: 'puces' }, [0.5, 1, 2, 3, 4].map((c) => h('button', {
    class: `puce ${c === valeur ? 'active' : ''}`, onclick: () => surChangement(c),
  }, `coef ${fmt(c)}`)));
}

function fleche(avant, apres, titre, estimation = false) {
  const delta = apres != null && avant != null ? apres - avant : null;
  return h('div', {},
    h('div', { class: 'petit texte-2 gras centre' }, titre, estimation ? ' (estimation)' : ''),
    h('div', { class: 'resultat-simu' },
      h('div', { class: 'val texte-2' }, fmt(avant)),
      icone('droite'),
      h('div', { class: `val ${delta > 0.004 ? 'vert' : delta < -0.004 ? 'rouge' : ''}` }, fmt(apres)),
    ),
    delta != null ? h('div', { class: `centre gras petit ${delta > 0.004 ? 'vert' : delta < -0.004 ? 'rouge' : 'texte-2'}` }, Math.abs(delta) < 0.005 ? 'aucun changement' : `${signe(delta)} point${Math.abs(delta) >= 2 ? 's' : ''}`) : null,
  );
}

function vueSimulateur() {
  const pronote = store.pronote;
  const b = bilan(pronote, periodeId);
  const matieres = b.matieres;
  if (!matieres.length) return h('div', { class: 'carte' }, h('p', { class: 'texte-2' }, 'Il faut au moins une note pour simuler.'));
  if (!matieres.find((m) => m.matiere === simu.matiere)) simu.matiere = matieres[0].matiere;
  if (!matieres.find((m) => m.matiere === simu.matiereCible)) simu.matiereCible = simu.matiere;

  const r = simuler(pronote, periodeId, simu.matiere, simu.note, simu.coef);
  const valeurNote = h('span', { class: 'valeur-curseur' }, `${fmt(simu.note)}/20`);
  const zoneResultat = h('div', {});
  const dessinerResultat = () => {
    const res = simuler(pronote, periodeId, simu.matiere, simu.note, simu.coef);
    remplir(zoneResultat, h('div', { class: 'colonne', style: { marginTop: '8px', gap: '14px' } },
      fleche(res.avantMatiere, res.apresMatiere, `Moyenne de ${infoMatiere(simu.matiere).nom}`),
      fleche(res.avantGenerale, res.apresGenerale, 'Moyenne générale', true),
    ));
  };

  const carteEtSi = h('div', { class: 'carte anim', style: { '--i': 0 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🤔 Et si j’avais…')),
    h('div', { class: 'champ' }, h('label', {}, 'Matière'), selectMatiere(matieres, simu.matiere, (v) => { simu.matiere = v; store.notifier(); })),
    h('div', { class: 'champ' },
      h('div', { class: 'ligne-flex entre' }, h('span', { class: 'label', style: { margin: 0 } }, 'Note au prochain contrôle'), valeurNote),
      h('input', {
        type: 'range', min: '0', max: '20', step: '0.5', value: String(simu.note),
        oninput: (e) => { simu.note = Number(e.target.value); valeurNote.textContent = `${fmt(simu.note)}/20`; dessinerResultat(); },
      }),
    ),
    h('div', { class: 'champ' }, h('span', { class: 'label' }, 'Coefficient'), choixCoef(simu.coef, (c) => { simu.coef = c; store.notifier(); })),
    zoneResultat,
  );
  dessinerResultat();
  void r;

  // Objectif
  const besoin = noteNecessaire(pronote, periodeId, simu.matiereCible, simu.cible, simu.coefCible, simu.mode);
  let phrase;
  if (besoin.deja) phrase = h('div', { class: 'centre' }, h('div', { style: { fontSize: '40px' } }, '🎉'), h('b', {}, 'Objectif déjà atteint ! '), h('span', { class: 'texte-2' }, 'Même avec une mauvaise note, tu restes au-dessus.'));
  else if (besoin.impossible) phrase = h('div', { class: 'centre' }, h('div', { style: { fontSize: '40px' } }, '🧗'), h('b', {}, 'Pas possible en un seul contrôle. '), h('span', { class: 'texte-2' }, `Même avec 20, tu arriverais à ${fmt(besoin.max)}. Il faudra plusieurs bonnes notes : c’est faisable !`));
  else if (besoin.note != null) phrase = h('div', { class: 'centre' }, h('div', { class: 'petit texte-2 gras' }, 'Il te faut au moins'), h('div', { style: { fontSize: '54px', fontWeight: '850', letterSpacing: '-0.04em' }, class: classeNote(besoin.note) === 'faible' ? 'vert' : classeNote(besoin.note) === 'bien' ? 'orange' : '' }, `${fmt(besoin.note)}`, h('span', { style: { fontSize: '20px', opacity: '0.6' } }, '/20')), h('div', { class: 'petit texte-2' }, `au prochain contrôle (coef ${fmt(simu.coefCible)})`));
  else phrase = h('p', { class: 'texte-2' }, 'Pas assez de données.');

  const carteObjectif = h('div', { class: 'carte anim', style: { '--i': 1 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🎯 Combien il me faut ?')),
    h('div', { class: 'segment' },
      h('button', { class: simu.mode === 'matiere' ? 'actif' : '', onclick: () => { simu.mode = 'matiere'; store.notifier(); } }, 'Moyenne de la matière'),
      h('button', { class: simu.mode === 'generale' ? 'actif' : '', onclick: () => { simu.mode = 'generale'; store.notifier(); } }, 'Moyenne générale'),
    ),
    h('div', { class: 'champ' }, h('label', {}, simu.mode === 'matiere' ? 'Matière' : 'Matière du prochain contrôle'), selectMatiere(matieres, simu.matiereCible, (v) => { simu.matiereCible = v; store.notifier(); })),
    h('div', { class: 'champ' },
      h('span', { class: 'label' }, 'Objectif'),
      h('div', { class: 'reglage-objectif' },
        h('button', { onclick: () => { simu.cible = Math.max(5, simu.cible - 0.5); store.notifier(); }, 'aria-label': 'Moins' }, '−'),
        h('div', { class: 'val', style: { fontSize: '22px' } }, fmt(simu.cible)),
        h('button', { onclick: () => { simu.cible = Math.min(20, simu.cible + 0.5); store.notifier(); }, 'aria-label': 'Plus' }, '+'),
        h('span', { class: 'petit texte-2', style: { marginLeft: '6px' } }, simu.mode === 'matiere' ? `actuellement ${fmt(b.matieres.find((m) => m.matiere === simu.matiereCible)?.moi)}` : `actuellement ${fmt(b.generale)}`),
      ),
    ),
    h('div', { class: 'champ' }, h('span', { class: 'label' }, 'Coefficient du contrôle'), choixCoef(simu.coefCible, (c) => { simu.coefCible = c; store.notifier(); })),
    h('div', { class: 'info-bulle', style: { padding: '16px' } }, phrase),
  );

  return h('div', {}, carteEtSi, carteObjectif,
    h('p', { class: 'centre texte-3 tres-petit' }, 'La moyenne générale est une estimation : Pronote peut utiliser des coefficients par matière que l’appli ne connaît pas.'));
}

// ---------------------------------------------------------------------
// Coach Parcoursup
// ---------------------------------------------------------------------
function vueCoach() {
  const pronote = store.pronote;
  const reglages = store.reglages();
  const periodes = periodesUtiles(pronote).filter((p) => (pronote.moyennes?.[p.id]?.notes || []).length);
  const moyennes = moyennesParParent(pronote, periodes.map((p) => p.id));
  const parCle = new Map();
  for (const [parent, moy] of moyennes) {
    const info = infoMatiere(parent);
    if (!parCle.has(info.cle)) parCle.set(info.cle, { info, moy });
  }

  const cartes = FORMATIONS.map((f, i) => {
    const objectif = reglages.objectifs[f.id] ?? 12;
    let somme = 0;
    let poids = 0;
    const cles = Object.entries(f.matieres).filter(([cle]) => parCle.has(cle));
    for (const [cle, w] of cles) {
      somme += parCle.get(cle).moy * w;
      poids += w;
    }
    const score = poids ? somme / poids : null;
    const ecart = score != null ? score - objectif : null;
    const couleur = ecart == null ? 'var(--texte-3)' : ecart >= 0 ? 'var(--vert)' : ecart > -1 ? 'var(--orange)' : 'var(--rouge)';
    const statut = ecart == null ? '' : ecart >= 0 ? 'Objectif atteint ✅' : ecart > -1 ? `Tout proche : ${signe(ecart)}` : `À travailler : ${signe(ecart)}`;
    return h('div', { class: 'carte anim', style: { '--i': i + 1 } },
      h('div', { class: 'formation' },
        anneau({
          valeur: score ?? 0, max: Math.max(objectif, 0.1), taille: 84, epaisseur: 9, couleur,
          contenu: h('div', {}, h('div', { style: { fontSize: '19px', fontWeight: '850' } }, fmt(score, 1)), h('div', { class: 'tres-petit texte-3' }, `/ ${fmt(objectif)}`)),
        }),
        h('div', { class: 'infos' },
          h('h3', {}, `${f.emoji} ${f.nom}`),
          h('div', { class: 'petit texte-2' }, f.desc),
          h('div', { class: 'petit gras', style: { color: couleur, marginTop: '4px' } }, statut),
          h('div', { class: 'reglage-objectif' },
            h('span', { class: 'petit texte-2' }, 'Mon objectif'),
            h('button', { 'aria-label': 'Baisser l’objectif', onclick: () => store.changerReglages({ objectifs: { [f.id]: Math.max(8, objectif - 0.5) } }) }, '−'),
            h('span', { class: 'val' }, fmt(objectif)),
            h('button', { 'aria-label': 'Monter l’objectif', onclick: () => store.changerReglages({ objectifs: { [f.id]: Math.min(20, objectif + 0.5) } }) }, '+'),
          ),
        ),
      ),
      h('div', { class: 'matieres-cles' }, Object.entries(f.matieres).sort((a, b) => b[1] - a[1]).map(([cle, w]) => {
        const d = parCle.get(cle);
        if (!d) return null;
        return h('span', { class: 'etiquette-mini' }, h('span', { class: 'pastille', style: { '--couleur': d.info.couleur, width: '8px', height: '8px' } }), ` ${d.info.court} `, h('b', { class: d.moy >= objectif ? 'vert' : d.moy < objectif - 2 ? 'rouge' : 'orange' }, fmt(d.moy, 1)), w >= 3 ? ' ★' : '');
      })),
      h('p', { class: 'petit texte-2', style: { marginTop: '10px' } }, '💡 ', f.conseil),
    );
  });

  // Matières à remonter en priorité : importantes pour tes formations + loin de tes objectifs.
  const priorites = [];
  for (const [cle, d] of parCle) {
    let score = 0;
    let nb = 0;
    let objMax = 0;
    for (const f of FORMATIONS) {
      const w = f.matieres[cle];
      if (!w) continue;
      nb += 1;
      const obj = reglages.objectifs[f.id] ?? 12;
      objMax = Math.max(objMax, obj);
      score += w * Math.max(0, obj - d.moy);
    }
    if (['droit', 'management'].includes(cle)) score *= 1.3; // spécialités STMG : gros coefficients
    if (score > 0) priorites.push({ ...d, score, nb, ecart: objMax - d.moy, specialite: ['droit', 'management'].includes(cle) });
  }
  priorites.sort((a, b) => b.score - a.score);

  const cartePriorites = h('div', { class: 'carte anim', style: { '--i': 0 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🚀 À remonter en priorité')),
    priorites.length
      ? h('div', { class: 'liste' }, priorites.slice(0, 4).map((p, k) => h('div', { class: 'ligne' },
        logoMatiere(p.info),
        h('div', { class: 'flex-1' },
          h('div', { class: 'titre' }, `${k + 1}. ${p.info.nomParent}`, p.specialite ? h('span', { class: 'etiquette-mini', style: { marginLeft: '6px' } }, 'spécialité') : null),
          h('div', { class: 'sous' }, `Compte pour ${p.nb} formation${p.nb > 1 ? 's' : ''} sur 5 · à ${fmt(p.ecart, 1)} pt${p.ecart >= 2 ? 's' : ''} de ton objectif le plus haut`),
        ),
        h('div', { class: `note-bulle ${classeNote(p.moy)}` }, fmt(p.moy, 1)),
      )))
      : h('p', { class: 'texte-2 petit' }, 'Toutes tes matières importantes sont au niveau de tes objectifs. Bravo 🎉'),
  );

  return h('div', {},
    h('div', { class: 'banniere info' }, icone('info'), h('div', {},
      h('b', {}, 'Objectifs indicatifs. '),
      'Les valeurs de départ ne sont pas des seuils officiels d’admission : ajuste-les avec les infos des formations (portes ouvertes, fiches Parcoursup). Les formations regardent aussi tes appréciations, ta régularité et ton projet motivé.')),
    h('p', { class: 'petit texte-2', style: { margin: '0 2px 12px' } }, `Calcul sur ${periodes.map((p) => p.nom).join(' + ') || 'aucune période'} · ★ = matière très importante pour la formation.`),
    cartePriorites,
    cartes,
  );
}

// ---------------------------------------------------------------------
export function afficher(racine, { params, naviguer, boutonSynchro }) {
  const onglet = ONGLETS.some(([id]) => id === params[0]) ? params[0] : 'matieres';
  const pronote = store.pronote;
  const periodes = periodesUtiles(pronote);
  choisirPeriode(periodes, onglet === 'courbes');

  let contenu;
  if (!pronote || !pronote.notes?.length) {
    contenu = h('div', { class: 'carte' }, h('div', { class: 'vide' }, h('div', { class: 'emoji' }, '📭'), h('h3', {}, 'Pas encore de notes'), h('p', { class: 'petit' }, 'Elles apparaîtront ici dès que Pronote sera relié et synchronisé.')));
  } else if (onglet === 'matieres') contenu = h('div', {}, pucesPeriodes(periodes), vueMatieres(naviguer));
  else if (onglet === 'courbes') contenu = h('div', {}, pucesPeriodes(periodes, true), vueCourbes());
  else if (onglet === 'simulateur') {
    if (periodeId === 'annee') periodeId = periodeCourante(pronote)?.id;
    contenu = h('div', {}, pucesPeriodes(periodes), vueSimulateur());
  } else contenu = vueCoach();

  remplir(racine, h('header', { class: 'entete' }, h('h1', {}, 'Notes'), boutonSynchro()),
    ...bannieresEtat(),
    h('div', { class: 'segment' }, ONGLETS.map(([id, nom]) => h('button', { class: id === onglet ? 'actif' : '', onclick: () => naviguer(`#/notes/${id}`) }, nom))),
    contenu,
  );
}

export { fmt1 };
