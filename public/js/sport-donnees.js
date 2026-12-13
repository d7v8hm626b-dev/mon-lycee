// Sport : semaines, défis de la semaine (qui rapportent des XP) et petites statistiques.

import { cleJour, dateDeCle, plusJours, debutSemaine } from './ui.js';

export const TYPES_SPORT = {
  course: ['🏃', 'Course'],
  muscu: ['🏋️', 'Muscu'],
  foot: ['⚽', 'Foot'],
  basket: ['🏀', 'Basket'],
  natation: ['🏊', 'Natation'],
  velo: ['🚴', 'Vélo'],
  boxe: ['🥊', 'Boxe'],
  danse: ['💃', 'Danse'],
  marche: ['🚶', 'Marche'],
  etirements: ['🧘', 'Étirements'],
  autre: ['✨', 'Autre'],
};

/** Devine le sport à partir du titre d'un événement de l'agenda (« Foot avec les potes » → foot). */
export function devinerSport(texte = '') {
  const t = String(texte).toLowerCase();
  const regles = [
    [/foot|futsal|five/, 'foot'], [/basket/, 'basket'], [/muscu|salle de sport|fitness|crossfit|gym(?!nase)/, 'muscu'],
    [/course|running|footing|jogging|\brun\b|cross/, 'course'], [/natation|piscine|nage|nager/, 'natation'],
    [/v[ée]lo|vtt|bike|cycl/, 'velo'], [/boxe|mma|judo|karat|combat|lutte|taekwondo/, 'boxe'], [/danse|dance/, 'danse'],
    [/marche|rando|balade/, 'marche'], [/yoga|[ée]tirement|stretch|pilates/, 'etirements'],
  ];
  return (regles.find(([re]) => re.test(t)) || [null, 'autre'])[1];
}

const actives = (perso) => (perso?.seances || []).filter((s) => !s.supprime && s.date);
export const cleSemaine = (cle) => cleJour(debutSemaine(dateDeCle(cle)));

export function seancesParSemaine(perso) {
  const res = new Map();
  for (const s of actives(perso)) {
    const k = cleSemaine(s.date);
    if (!res.has(k)) res.set(k, []);
    res.get(k).push(s);
  }
  return res;
}

function joursDeSuite(seances) {
  const jours = [...new Set(seances.map((s) => s.date))].sort();
  let meilleur = jours.length ? 1 : 0;
  let courant = 1;
  for (let i = 1; i < jours.length; i++) {
    const ecart = Math.round((dateDeCle(jours[i]) - dateDeCle(jours[i - 1])) / 86400000);
    courant = ecart === 1 ? courant + 1 : 1;
    meilleur = Math.max(meilleur, courant);
  }
  return meilleur;
}

const minutes = (liste) => liste.reduce((a, s) => a + (s.duree || 0), 0);

// Les défis possibles. « cible » peut dépendre de ton objectif de la semaine.
const DEFIS = [
  { id: 'objectif', emoji: '🎯', titre: 'Atteindre ton objectif de la semaine', cible: (obj) => obj, mesure: minutes, unite: 'min' },
  { id: 'seances3', emoji: '📅', titre: 'Faire 3 séances', cible: () => 3, mesure: (s) => s.length },
  { id: 'heure', emoji: '⏱️', titre: 'Une séance d’au moins 1 h', cible: () => 1, mesure: (s) => (s.some((x) => (x.duree || 0) >= 60) ? 1 : 0) },
  { id: 'varier', emoji: '🔀', titre: 'Varier : 2 sports différents', cible: () => 2, mesure: (s) => new Set(s.map((x) => x.type)).size },
  { id: 'intense', emoji: '🥵', titre: 'Une séance intense', cible: () => 1, mesure: (s) => (s.some((x) => x.intensite === 'intense') ? 1 : 0) },
  { id: 'suite', emoji: '🔗', titre: 'Bouger 2 jours de suite', cible: () => 2, mesure: joursDeSuite },
  { id: 'souplesse', emoji: '🧘', titre: 'Une séance d’étirements ou de marche', cible: () => 1, mesure: (s) => (s.some((x) => ['etirements', 'marche'].includes(x.type)) ? 1 : 0) },
];
export const XP_DEFI = 20;

function hachage(texte) {
  let x = 2166136261;
  for (const c of String(texte)) {
    x ^= c.codePointAt(0);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x;
}

/** Les 3 défis d'une semaine : ton objectif + 2 autres qui changent chaque semaine. */
export function defisDeLaSemaine(lundiCle, seances, objectif) {
  const autres = DEFIS.slice(1);
  const x = hachage(`defis|${lundiCle}`);
  const a = autres[x % autres.length];
  const b = autres.filter((d) => d !== a)[(x >>> 8) % (autres.length - 1)];
  return [DEFIS[0], a, b].map((d) => {
    const cible = d.cible(objectif);
    const valeur = d.mesure(seances || []);
    return { id: d.id, emoji: d.emoji, titre: d.titre, cible, valeur, unite: d.unite || null, fait: valeur >= cible, part: Math.min(1, cible ? valeur / cible : 0) };
  });
}

/** Pour les XP et les badges : défis réussis (toutes les semaines). */
export function bilanDefis(perso, objectif) {
  let reussis = 0;
  let semainesParfaites = 0;
  for (const [lundi, seances] of seancesParSemaine(perso)) {
    const defis = defisDeLaSemaine(lundi, seances, objectif);
    const n = defis.filter((d) => d.fait).length;
    reussis += n;
    if (n === defis.length) semainesParfaites += 1;
  }
  return { reussis, semainesParfaites };
}

/** Statistiques du mois en cours. */
export function statsDuMois(perso) {
  const debut = cleJour(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const duMois = actives(perso).filter((s) => s.date >= debut);
  const parType = new Map();
  for (const s of duMois) parType.set(s.type, (parType.get(s.type) || 0) + (s.duree || 0));
  const prefere = [...parType].sort((a, b) => b[1] - a[1])[0];
  const record = actives(perso).reduce((m, s) => ((s.duree || 0) > (m?.duree || 0) ? s : m), null);
  return { minutes: minutes(duMois), seances: duMois.length, prefere: prefere ? prefere[0] : null, record };
}

/** Minutes de sport par jour (pour la carte d'activité). */
export function minutesParJour(perso) {
  const res = new Map();
  for (const s of actives(perso)) res.set(s.date, (res.get(s.date) || 0) + (s.duree || 0));
  return res;
}

export function semainesPassees(nb = 12) {
  const lundi = debutSemaine();
  return Array.from({ length: nb }, (_, i) => plusJours(lundi, -7 * (nb - 1 - i)));
}
