// Calculs de moyennes, tendance, simulateur et objectifs.
// Les moyennes "officielles" viennent de Pronote. Pour simuler, on recalcule avec
// la même méthode que Pronote (coefficients, notes sur 10 ramenées sur 20, bonus,
// notes facultatives), puis on corrige le petit écart éventuel avec le chiffre officiel.

import { cleJour, plusJours } from './ui.js';

const STATUTS_COMPTES = new Set(['note', 'absent_zero', 'non_rendu_zero']);

export function sur20(n) {
  if (!n || n.valeur == null) return null;
  return (n.valeur / (n.sur || 20)) * 20;
}

/** Moyenne d'une liste de notes, façon Pronote. */
export function moyenneDesNotes(notes) {
  const comptent = notes.filter((n) => n.valeur != null && STATUTS_COMPTES.has(n.statut || 'note'));
  let points = 0;
  let poids = 0;
  const ajouter = (n) => {
    const ramenee = n.ramene || (n.sur || 20) === 20;
    const p = (n.coef ?? 1) * (ramenee ? 1 : (n.sur || 20) / 20);
    points += sur20(n) * p;
    poids += p;
  };
  comptent.filter((n) => !n.bonus && !n.optionnel).forEach(ajouter);
  const facultatives = comptent.filter((n) => n.optionnel && !n.bonus).sort((a, b) => sur20(b) - sur20(a));
  for (const n of facultatives) {
    const avant = poids ? points / poids : -1;
    const p = (n.coef ?? 1);
    if (!poids || (points + sur20(n) * p) / (poids + p) > avant) ajouter(n);
  }
  if (!poids) return null;
  let moy = points / poids;
  for (const n of comptent.filter((x) => x.bonus)) {
    const v = sur20(n);
    if (v > 10) moy += ((v - 10) * (n.coef ?? 1)) / poids;
  }
  return Math.min(20, moy);
}

function moyenne(liste) {
  const ok = liste.filter((x) => x != null && Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
}

/** Moyenne générale "modèle" : moyenne des matières (les sous-matières écrit/oral comptent pour une). */
export function generaleModele(notes) {
  const parMatiere = new Map();
  for (const n of notes) {
    if (!parMatiere.has(n.matiere)) parMatiere.set(n.matiere, []);
    parMatiere.get(n.matiere).push(n);
  }
  const parParent = new Map();
  for (const [matiere, liste] of parMatiere) {
    const m = moyenneDesNotes(liste);
    if (m == null) continue;
    const parent = matiere.split('>')[0].trim();
    if (!parParent.has(parent)) parParent.set(parent, []);
    parParent.get(parent).push(m);
  }
  return moyenne([...parParent.values()].map(moyenne));
}

// ---------------------------------------------------------------------
// Périodes
// ---------------------------------------------------------------------

export function notesDePeriode(pronote, periodeId) {
  if (!pronote) return [];
  if (periodeId === 'annee') return pronote.notes || [];
  const cles = new Set(pronote.moyennes?.[periodeId]?.notes || []);
  return (pronote.notes || []).filter((n) => cles.has(n.cle));
}

/** Période qui contient aujourd'hui ; sinon la dernière qui a des notes. */
export function periodeCourante(pronote) {
  const periodes = pronote?.periodes || [];
  if (!periodes.length) return null;
  const auj = cleJour();
  const enCours = periodes.filter((p) => p.debut <= auj && auj <= p.fin && /trim|sem/i.test(p.nom));
  const avecNotes = (p) => (pronote.moyennes?.[p.id]?.notes || []).length > 0;
  if (enCours.length) return enCours.find(avecNotes) || enCours[0];
  const passees = periodes.filter(avecNotes);
  return passees[passees.length - 1] || periodes[0];
}

export function periodePrecedente(pronote, periodeId) {
  const periodes = (pronote?.periodes || []).filter((p) => /trim|sem/i.test(p.nom));
  const i = periodes.findIndex((p) => p.id === periodeId);
  for (let k = i - 1; k >= 0; k--) {
    if (pronote.moyennes?.[periodes[k].id]?.generale != null) return periodes[k];
  }
  return null;
}

/** Les périodes utiles (trimestres/semestres avec au moins une note, + la période en cours). */
export function periodesUtiles(pronote) {
  const courante = periodeCourante(pronote);
  return (pronote?.periodes || []).filter(
    (p) => (pronote.moyennes?.[p.id]?.notes || []).length > 0 || (courante && p.id === courante.id),
  );
}

// ---------------------------------------------------------------------
// Bilan d'une période
// ---------------------------------------------------------------------

export function bilan(pronote, periodeId) {
  const notes = notesDePeriode(pronote, periodeId);
  const officiel = periodeId === 'annee' ? null : pronote?.moyennes?.[periodeId];
  const noms = new Set([...(officiel?.matieres || []).map((m) => m.matiere), ...notes.map((n) => n.matiere)]);
  const matieres = [...noms].map((nom) => {
    const sesNotes = notes.filter((n) => n.matiere === nom).sort((a, b) => (a.date < b.date ? 1 : -1));
    const off = officiel?.matieres?.find((m) => m.matiere === nom);
    const modele = moyenneDesNotes(sesNotes);
    const moi = off?.moi != null ? (off.moi / (off.sur || 20)) * 20 : modele;
    return {
      matiere: nom,
      moi,
      modele,
      classe: off?.classe != null ? (off.classe / (off.sur || 20)) * 20 : null,
      max: off?.max ?? null,
      min: off?.min ?? null,
      notes: sesNotes,
    };
  });
  const modele = generaleModele(notes);
  const generale = officiel?.generale ?? modele;
  return {
    periodeId,
    notes,
    matieres,
    generale,
    generaleClasse: officiel?.generaleClasse ?? null,
    modele,
    decalage: officiel?.generale != null && modele != null ? officiel.generale - modele : 0,
  };
}

/** Moyenne générale estimée après avoir remplacé la liste des notes. */
function generaleEstimee(b, notes) {
  const m = generaleModele(notes);
  return m == null ? null : Math.max(0, Math.min(20, m + b.decalage));
}

// ---------------------------------------------------------------------
// Tendance (par rapport à la semaine dernière)
// ---------------------------------------------------------------------

export function tendance(pronote, periodeId) {
  const b = bilan(pronote, periodeId);
  if (b.generale == null) return null;
  const ilYa7j = cleJour(plusJours(new Date(), -7));
  const anciennes = b.notes.filter((n) => n.date <= ilYa7j);
  if (anciennes.length && anciennes.length < b.notes.length) {
    const avant = generaleEstimee(b, anciennes);
    if (avant != null) return { delta: b.generale - avant, reference: 'la semaine dernière', recentes: b.notes.length - anciennes.length };
  }
  if (anciennes.length === b.notes.length && b.notes.length) return { delta: 0, reference: 'la semaine dernière', recentes: 0 };
  const prec = periodePrecedente(pronote, periodeId);
  if (prec) return { delta: b.generale - pronote.moyennes[prec.id].generale, reference: prec.nom, recentes: b.notes.length };
  return null;
}

// ---------------------------------------------------------------------
// Évolution dans le temps (pour les courbes)
// ---------------------------------------------------------------------

export function evolution(pronote, periodeId, matiere = null) {
  const b = bilan(pronote, periodeId);
  const notes = b.notes
    .filter((n) => n.valeur != null && (!matiere || n.matiere === matiere || n.matiere.split('>')[0].trim() === matiere))
    .sort((x, y) => (x.date < y.date ? -1 : 1));
  const dates = [...new Set(notes.map((n) => n.date))];
  const points = [];
  for (const d of dates) {
    const jusque = notes.filter((n) => n.date <= d);
    let valeur;
    if (matiere) valeur = moyenneDesNotes(jusque);
    else valeur = generaleEstimee(b, b.notes.filter((n) => n.date <= d));
    if (valeur != null) points.push({ date: d, valeur, notes: notes.filter((n) => n.date === d) });
  }
  // Le dernier point colle au chiffre officiel de Pronote.
  if (points.length) {
    const officiel = matiere ? b.matieres.find((m) => m.matiere === matiere)?.moi : b.generale;
    if (officiel != null && !matiere) points[points.length - 1].valeur = officiel;
  }
  return points;
}

// ---------------------------------------------------------------------
// Simulateur
// ---------------------------------------------------------------------

function noteFictive(matiere, valeur, coef) {
  return { matiere, valeur, sur: 20, coef, statut: 'note', ramene: false, bonus: false, optionnel: false, date: cleJour() };
}

export function simuler(pronote, periodeId, matiere, valeur, coef) {
  const b = bilan(pronote, periodeId);
  const sesNotes = b.notes.filter((n) => n.matiere === matiere);
  const offMatiere = b.matieres.find((m) => m.matiere === matiere);
  const ecartMatiere = offMatiere?.moi != null && offMatiere?.modele != null ? offMatiere.moi - offMatiere.modele : 0;
  const avantMatiere = offMatiere?.moi ?? null;
  const apresModele = moyenneDesNotes([...sesNotes, noteFictive(matiere, valeur, coef)]);
  const apresMatiere = apresModele == null ? null : Math.max(0, Math.min(20, apresModele + ecartMatiere));
  const avantGenerale = b.generale;
  const apresGenerale = generaleEstimee(b, [...b.notes, noteFictive(matiere, valeur, coef)]);
  return { avantMatiere, apresMatiere, avantGenerale, apresGenerale };
}

/** Note à avoir au prochain contrôle (coef donné) pour atteindre la cible. */
export function noteNecessaire(pronote, periodeId, matiere, cible, coef, mode = 'matiere') {
  const f = (x) => {
    const r = simuler(pronote, periodeId, matiere, x, coef);
    return mode === 'matiere' ? r.apresMatiere : r.apresGenerale;
  };
  const a0 = f(0);
  const a20 = f(20);
  if (a20 == null) return { impossible: false, note: null };
  if (a0 != null && a0 >= cible) return { deja: true, note: 0 };
  if (a20 < cible) return { impossible: true, max: a20 };
  let bas = 0;
  let haut = 20;
  for (let i = 0; i < 40; i++) {
    const milieu = (bas + haut) / 2;
    if (f(milieu) >= cible) haut = milieu;
    else bas = milieu;
  }
  return { note: Math.ceil(haut * 4) / 4 };
}

// ---------------------------------------------------------------------
// Moyennes par grande matière (écrit + oral regroupés), sur une ou plusieurs périodes
// ---------------------------------------------------------------------

export function moyennesParParent(pronote, periodeIds) {
  const res = new Map();
  for (const pid of periodeIds) {
    const b = bilan(pronote, pid);
    const parParent = new Map();
    for (const m of b.matieres) {
      if (m.moi == null) continue;
      const parent = m.matiere.split('>')[0].trim();
      if (!parParent.has(parent)) parParent.set(parent, []);
      parParent.get(parent).push(m.moi);
    }
    for (const [parent, liste] of parParent) {
      if (!res.has(parent)) res.set(parent, []);
      res.get(parent).push(moyenne(liste));
    }
  }
  return new Map([...res].map(([k, v]) => [k, moyenne(v)]));
}
