// Ce qui se passe un jour donné : cours Pronote + tes événements (y compris ceux répétés chaque semaine)
// + devoirs et tâches.

import { store } from './store.js';
import { cleJour, dateDeCle } from './ui.js';
import { infoMatiere } from './matieres.js';

export const CATEGORIES = {
  revision: { nom: 'Révision', emoji: '📚', couleur: '#7c6cff', aide: 'Un créneau pour réviser. Depuis l’agenda, tu pourras lancer un Pomodoro dessus.' },
  examen: { nom: 'Contrôle', emoji: '📝', couleur: '#ef4444', aide: 'Un DS, une interro ou un oral à ne pas oublier (pense à planifier une révision avant).' },
  sport: { nom: 'Sport', emoji: '🏃', couleur: '#22c55e', aide: 'Entraînement, match, footing… Après, tu pourras le compter dans l’onglet Sport.' },
  activite: { nom: 'Activité', emoji: '🎨', couleur: '#f59e0b', aide: 'Club, musique, job, permis… tout ce qui revient souvent.' },
  trajet: { nom: 'Trajet', emoji: '🚌', couleur: '#64748b', aide: 'Le temps de trajet (bus, train, retour à la maison…).' },
  perso: { nom: 'Perso', emoji: '⭐', couleur: '#f06bb8', aide: 'Tout le reste : rendez-vous, anniversaire, sortie…' },
};

// Rappel par défaut (minutes avant ; null = pas de rappel). Le serveur utilise les mêmes valeurs.
export const RAPPELS_DEFAUT = { revision: 0, examen: 10, sport: 30, activite: 30, trajet: 10, perso: 30 };
export const CHOIX_RAPPEL = [[null, 'Non'], [0, 'À l’heure'], [10, '10 min avant'], [30, '30 min avant'], [60, '1 h avant']];

export const AIDE_TACHE = 'Une tâche, c’est quelque chose à faire avant une date, sans heure précise (ex : finir un exposé). Elle s’affiche dans « À faire » et sur l’accueil, et tu la coches quand c’est fait.';

function aHeure(cle, hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  const d = dateDeCle(cle);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

function jourDeSemaine(date) {
  return (date.getDay() + 6) % 7; // lundi = 0
}

export function evenementTombeLe(e, cle) {
  if (e.repetition === 'hebdo') {
    if (cle < e.jour || (e.jusqua && cle > e.jusqua)) return false;
    if ((e.exceptions || []).includes(cle)) return false;
    return jourDeSemaine(dateDeCle(e.jour)) === jourDeSemaine(dateDeCle(cle));
  }
  return e.jour === cle;
}

export function occurrencePerso(e, cle) {
  const cat = CATEGORIES[e.categorie] || CATEGORIES.perso;
  const debut = aHeure(cle, e.debut);
  let fin = aHeure(cle, e.fin);
  // Fin avant le début (ex : 23 h → 0 h 30) = l'événement se termine le lendemain.
  if (fin.getTime() === debut.getTime()) fin = new Date(debut.getTime() + 30 * 60000);
  else if (fin < debut) fin = new Date(fin.getTime() + 24 * 3600000);
  const info = e.matiere ? infoMatiere(e.matiere) : null;
  return {
    type: 'perso',
    id: `${e.id}:${cle}`,
    cle,
    titre: e.titre || (info ? `${cat.nom} ${info.court}` : cat.nom),
    debut,
    fin,
    couleur: e.couleur || (info ? info.couleur : cat.couleur),
    emoji: cat.emoji,
    info,
    categorie: e.categorie,
    sous: [info ? info.nom : cat.nom, e.lieu].filter(Boolean).join(' · '),
    evenement: e,
    fait: (e.faits || []).includes(cle),
  };
}

function occurrenceCours(c) {
  const info = infoMatiere(c.matiere);
  return {
    type: 'cours',
    id: c.id,
    titre: c.type === 'cours' ? info.nom : c.matiere,
    debut: new Date(c.debut),
    fin: new Date(c.fin),
    couleur: c.type === 'cours' ? info.couleur : '#64748b',
    emoji: c.type === 'cours' ? info.emoji : '📌',
    info: c.type === 'cours' ? info : null,
    sous: [c.salle, c.prof].filter(Boolean).join(' · '),
    annule: c.annule,
    statut: c.statut,
    controle: c.controle,
    cours: c,
  };
}

/** Tout ce qui est prévu ce jour-là, trié par heure. */
export function occurrencesDuJour(cle) {
  const res = [];
  for (const e of store.liste('evenements')) {
    if (evenementTombeLe(e, cle)) res.push(occurrencePerso(e, cle));
  }
  if (store.reglages().agenda.afficherCours) {
    for (const c of store.pronote?.edt || []) {
      if (cleJour(new Date(c.debut)) === cle) res.push(occurrenceCours(c));
    }
  }
  return res.sort((a, b) => a.debut - b.debut || (a.type === 'cours' ? -1 : 1));
}

/** Devoirs Pronote + tes tâches à rendre ce jour-là. */
export function devoirsDuJour(cle) {
  const res = [];
  for (const d of store.pronote?.devoirs || []) {
    if (d.pourLe !== cle) continue;
    const coche = store.trouver('taches', `pronote:${d.id}`);
    res.push({
      id: `pronote:${d.id}`,
      source: 'pronote',
      matiere: d.matiere,
      titre: infoMatiere(d.matiere).nom,
      description: d.description,
      fait: coche ? Boolean(coche.fait) : d.fait,
    });
  }
  for (const t of store.liste('taches')) {
    if (t.source === 'pronote' || t.echeance !== cle) continue;
    res.push({ id: t.id, source: 'perso', matiere: t.matiere, titre: t.titre, description: t.description || '', fait: Boolean(t.fait) });
  }
  return res;
}

export function basculerFait(devoir) {
  if (devoir.source === 'pronote') store.definir('taches', devoir.id, { source: 'pronote', fait: !devoir.fait });
  else store.modifier('taches', devoir.id, { fait: !devoir.fait });
}

/** Les devoirs à venir (pas faits), du plus proche au plus lointain. */
export function devoirsAVenir(jours = 14) {
  const res = [];
  const debut = new Date();
  for (let i = 0; i <= jours; i++) {
    const cle = cleJour(new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i));
    for (const d of devoirsDuJour(cle)) if (!d.fait) res.push({ ...d, pourLe: cle });
  }
  return res;
}
