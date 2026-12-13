// Contrôles à venir : repérés tout seuls dans Pronote (devoirs, cours marqués "contrôle")
// et dans tes événements « Contrôle », avec une jauge de préparation et un plan de révision.

import { cleJour, dateDeCle, plusJours } from './ui.js';
import { infoMatiere } from './matieres.js';

// Mots qui annoncent un contrôle (du plus important au plus général).
const TYPES = [
  { cle: 'bac', nom: 'Bac blanc', re: /bac\s*blanc|[ée]preuve\s+commune/i, objectif: 180, plan: [10, 7, 5, 3, 1] },
  { cle: 'ds', nom: 'DS', re: /devoir\s+surveill|(^|[^\p{L}])dst?([^\p{L}]|$)/iu, objectif: 100, plan: [5, 3, 1] },
  { cle: 'controle', nom: 'Contrôle', re: /contr[ôo]le/i, objectif: 75, plan: [4, 2, 1] },
  { cle: 'evaluation', nom: 'Évaluation', re: /[ée]valuation|(^|[^\p{L}])[ée]val([^\p{L}]|$)/iu, objectif: 75, plan: [4, 2, 1] },
  { cle: 'examen', nom: 'Examen', re: /examen|partiel/i, objectif: 100, plan: [5, 3, 1] },
  { cle: 'oral', nom: 'Oral', re: /grand\s+oral|(^|[^\p{L}])oral([^\p{L}]|$)|expos[ée]/iu, objectif: 75, plan: [4, 2, 1] },
  { cle: 'interro', nom: 'Interro', re: /interro/i, objectif: 50, plan: [2, 1] },
  { cle: 'qcm', nom: 'QCM', re: /(^|[^\p{L}])qcm([^\p{L}]|$)/iu, objectif: 50, plan: [2, 1] },
  { cle: 'test', nom: 'Test', re: /(^|[^\p{L}])test([^\p{L}]|$)/iu, objectif: 50, plan: [2, 1] },
];
const TYPE_PAR_DEFAUT = TYPES.find((t) => t.cle === 'controle');

// « Correction du contrôle » n'est pas un contrôle.
const FAUX_POSITIF = /corr(ection|iger|ig[ée]e?s?)\s+(du|de\s+la|de\s+l['’]|des|le|la|l['’]|mon|ton|son)?\s*(contr|ds\b|dst\b|devoir|interro|[ée]val|bac|qcm|test|examen)/i;

export function typeControle(texte) {
  if (!texte || FAUX_POSITIF.test(texte)) return null;
  return TYPES.find((t) => t.re.test(texte)) || null;
}

/** « Contrôle d’Anglais », « Bac blanc de Management », ou le titre choisi dans l’agenda. */
export function nomControle(c) {
  if (c.source === 'perso' && c.titre && !TYPES.some((t) => t.nom === c.titre)) return c.titre;
  if (!c.matiere) return c.titre || 'Contrôle';
  const m = infoMatiere(c.matiere).court;
  return `${c.titre} ${/^[aeiouyéèêh]/i.test(m) ? 'd’' : 'de '}${m}`;
}

export function typeParCle(cle) {
  return TYPES.find((t) => t.cle === cle) || TYPE_PAR_DEFAUT;
}

const parent = (matiere) => String(matiere || '').split('>')[0].trim();

/** Tous les contrôles à venir (aujourd'hui compris), triés par date. */
export function detecterControles(pronote, perso) {
  const auj = cleJour();
  const parCle = new Map();
  const ajouter = (c) => {
    if (!c.date || c.date < auj) return;
    // Même jour + même matière = le même contrôle, d'où qu'il vienne (identifiant stable).
    const cle = `ctl-${c.date}-${infoMatiere(parent(c.matiere)).cle}`;
    const existant = parCle.get(cle);
    // Un devoir Pronote (avec sa description) est plus précis qu'un simple cours marqué "contrôle".
    if (!existant || (existant.source !== 'devoir' && c.source === 'devoir')) parCle.set(cle, { ...c, id: cle, heure: c.heure || existant?.heure });
  };

  for (const d of pronote?.devoirs || []) {
    const type = typeControle(`${d.description || ''}`);
    if (!type) continue;
    ajouter({ source: 'devoir', date: d.pourLe, matiere: parent(d.matiere), type: type.cle, titre: type.nom, description: d.description || '' });
  }
  for (const c of pronote?.edt || []) {
    if (c.type !== 'cours' || !c.controle || c.annule) continue;
    ajouter({ source: 'cours', date: cleJour(new Date(c.debut)), heure: c.debut, matiere: parent(c.matiere), type: 'controle', titre: 'Contrôle', description: 'Marqué « contrôle » dans ton emploi du temps Pronote.' });
  }
  for (const e of (perso?.evenements || []).filter((x) => !x.supprime && x.categorie === 'examen')) {
    const type = typeControle(e.titre || '') || TYPE_PAR_DEFAUT;
    ajouter({ source: 'perso', evenementId: e.id, date: e.jour, matiere: parent(e.matiere), type: type.cle, titre: e.titre || type.nom, description: e.note || '' });
  }
  return [...parCle.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Minutes de Pomodoro sur la matière du contrôle, dans les 14 jours avant (jusqu'au jour même). */
export function minutesPreparation(perso, controle) {
  const fin = plusJours(dateDeCle(controle.date), 1).getTime();
  const debut = plusJours(dateDeCle(controle.date), -14).getTime();
  const cible = infoMatiere(parent(controle.matiere)).cle;
  return (perso?.pomodoros || [])
    .filter((p) => !p.supprime && p.matiere && p.debut >= debut && p.debut < fin && infoMatiere(parent(p.matiere)).cle === cible)
    .reduce((somme, p) => somme + (p.duree || 0), 0);
}

export function suiviControle(perso, id) {
  return (perso?.controles || []).find((c) => c.id === id && !c.supprime) || null;
}

/** Où en est la préparation : minutes faites, objectif, prêt ou pas. */
export function preparation(perso, controle) {
  const type = typeParCle(controle.type);
  const minutes = minutesPreparation(perso, controle);
  const suivi = suiviControle(perso, controle.id);
  const pret = Boolean(suivi && suivi.pretManuel) || minutes >= type.objectif;
  return { minutes, objectif: type.objectif, pret, manuel: Boolean(suivi && suivi.pretManuel), part: Math.min(1, minutes / type.objectif) };
}

export function joursRestants(date) {
  return Math.round((dateDeCle(date) - dateDeCle(cleJour())) / 86400000);
}

/** Créneaux de révision proposés avant le contrôle (jamais dans le passé). */
export function planRevision(controle) {
  const type = typeParCle(controle.type);
  const auj = cleJour();
  const jours = [...new Set(type.plan.map((j) => cleJour(plusJours(dateDeCle(controle.date), -j))))].filter((j) => j >= auj && j < controle.date);
  if (!jours.length && controle.date >= auj) jours.push(auj);
  return jours.sort();
}

/** Garde une trace des contrôles repérés (pour les badges, même une fois passés). Renvoie les changements à faire. */
export function controlesAMemoriser(pronote, perso) {
  const auj = cleJour();
  const detectes = detecterControles(pronote, perso);
  const connus = new Map((perso?.controles || []).map((c) => [c.id, c]));
  const changements = [];
  for (const c of detectes) {
    const k = connus.get(c.id);
    if (!k || k.supprime || k.type !== c.type || k.titre !== c.titre) {
      changements.push({ id: c.id, date: c.date, matiere: c.matiere, type: c.type, titre: c.titre, source: c.source });
    }
  }
  // Un contrôle à venir qui a disparu de Pronote (déplacé ou annulé) n'est plus suivi.
  const ids = new Set(detectes.map((c) => c.id));
  for (const k of connus.values()) {
    if (!k.supprime && k.date >= auj && !ids.has(k.id) && !k.pretManuel) changements.push({ id: k.id, supprime: true });
  }
  return changements;
}

/** Pour les points et badges : combien de contrôles ont été bien préparés (passés ou à venir). */
export function bilanControles(perso) {
  const suivis = (perso?.controles || []).filter((c) => !c.supprime);
  let prepares = 0;
  let bacPrepare = false;
  for (const c of suivis) {
    if (preparation(perso, c).pret) {
      prepares += 1;
      if (c.type === 'bac') bacPrepare = true;
    }
  }
  return { suivis: suivis.length, prepares, bacPrepare, planifies: new Set((perso?.evenements || []).filter((e) => !e.supprime && e.controleId).map((e) => e.controleId)).size };
}
