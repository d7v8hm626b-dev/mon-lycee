// Côté "jeu" : points d'expérience, niveaux, séries, records et badges.

import { cleJour, plusJours, debutSemaine, fmt, signe } from './ui.js';
import { sur20, bilan, periodeCourante, tendance } from './calculs.js';
import { bilanControles, detecterControles, preparation, joursRestants, nomControle } from './controles.js';
import { bilanDefis, XP_DEFI } from './sport-donnees.js';

const actifs = (perso, nom) => (perso?.[nom] || []).filter((e) => !e.supprime);

export function niveauDe(xp) {
  let niveau = 1;
  let seuil = 0;
  let pas = 100;
  while (xp >= seuil + pas) {
    seuil += pas;
    niveau += 1;
    pas += 100;
  }
  return { niveau, depuis: xp - seuil, pour: pas };
}

export function calculerXP(pronote, perso, reglages = null) {
  let xp = 0;
  for (const n of pronote?.notes || []) {
    const v = sur20(n);
    if (v == null) continue;
    xp += v >= 16 ? 30 : v >= 14 ? 20 : v >= 12 ? 10 : 3;
  }
  xp += actifs(perso, 'pomodoros').length * 10;
  xp += actifs(perso, 'seances').reduce((a, s) => a + Math.min(30, Math.round((s.duree || 0) / 5)), 0);
  xp += actifs(perso, 'sessionsFiches').reduce((a, s) => a + (s.nb || 0), 0);
  xp += actifs(perso, 'taches').filter((t) => t.fait).length * 5;
  // Contrôles : arriver préparé rapporte gros (et encore plus pour un bac blanc).
  for (const c of actifs(perso, 'controles')) if (preparation(perso, c).pret) xp += c.type === 'bac' ? 100 : 40;
  // Sport : chaque défi de la semaine relevé rapporte des XP.
  xp += bilanDefis(perso, (reglages || perso?.reglages)?.sport?.objectifMinutes || 180).reussis * XP_DEFI;
  return { xp, ...niveauDe(xp) };
}

function serieDeJours(jours) {
  const ens = new Set(jours);
  let jour = new Date();
  if (!ens.has(cleJour(jour))) jour = plusJours(jour, -1);
  let n = 0;
  while (ens.has(cleJour(jour))) {
    n += 1;
    jour = plusJours(jour, -1);
  }
  return n;
}

export function minutesSportParSemaine(perso) {
  const res = new Map();
  for (const s of actifs(perso, 'seances')) {
    const cle = cleJour(debutSemaine(new Date(`${s.date}T12:00:00`)));
    res.set(cle, (res.get(cle) || 0) + (s.duree || 0));
  }
  return res;
}

export function series(pronote, perso, reglages) {
  // Révision : jours avec au moins un pomodoro ou une session de fiches.
  const joursRevision = [
    ...actifs(perso, 'pomodoros').map((p) => cleJour(new Date(p.debut))),
    ...actifs(perso, 'sessionsFiches').map((s) => s.date),
  ];
  const revision = serieDeJours(joursRevision);

  // Bonnes notes (≥ 12) d'affilée, en partant de la plus récente.
  const notes = (pronote?.notes || []).filter((n) => sur20(n) != null).sort((a, b) => (a.date < b.date ? 1 : -1));
  let bonnesNotes = 0;
  for (const n of notes) {
    if (sur20(n) >= 12) bonnesNotes += 1;
    else break;
  }

  // Sport : semaines où l'objectif est atteint, d'affilée.
  const objectif = reglages?.sport?.objectifMinutes || 180;
  const parSemaine = minutesSportParSemaine(perso);
  let semaine = debutSemaine();
  if ((parSemaine.get(cleJour(semaine)) || 0) < objectif) semaine = plusJours(semaine, -7);
  let sport = 0;
  while ((parSemaine.get(cleJour(semaine)) || 0) >= objectif) {
    sport += 1;
    semaine = plusJours(semaine, -7);
  }
  return { revision, bonnesNotes, sport };
}

export function records(pronote) {
  let meilleureMoyenne = null;
  for (const h of pronote?.historique || []) if (meilleureMoyenne == null || h.generale > meilleureMoyenne) meilleureMoyenne = h.generale;
  for (const m of Object.values(pronote?.moyennes || {})) if (m.generale != null && (meilleureMoyenne == null || m.generale > meilleureMoyenne)) meilleureMoyenne = m.generale;
  let meilleureNote = null;
  for (const n of pronote?.notes || []) {
    const v = sur20(n);
    if (v != null && (meilleureNote == null || v > meilleureNote)) meilleureNote = v;
  }
  return { meilleureMoyenne, meilleureNote };
}

export const BADGES = [
  { id: 'premiere-note', emoji: '🎒', titre: 'C’est parti', desc: 'Première note dans l’appli', test: (c) => c.nbNotes >= 1 },
  { id: 'note-16', emoji: '🌟', titre: 'Excellence', desc: 'Une note de 16 ou plus', test: (c) => c.meilleureNote >= 16 },
  { id: 'note-20', emoji: '💯', titre: 'Parfait', desc: 'Un 20/20', test: (c) => c.meilleureNote >= 20 },
  { id: 'serie-3', emoji: '🔥', titre: 'En feu', desc: '3 bonnes notes (≥ 12) d’affilée', test: (c) => c.serieNotes >= 3 },
  { id: 'serie-5', emoji: '☄️', titre: 'Inarrêtable', desc: '5 bonnes notes d’affilée', test: (c) => c.serieNotes >= 5 },
  { id: 'moy-12', emoji: '✅', titre: 'Solide', desc: 'Moyenne générale de 12 ou plus', test: (c) => c.moyenne >= 12 },
  { id: 'moy-14', emoji: '🏅', titre: 'Mention bien', desc: 'Moyenne générale de 14 ou plus', test: (c) => c.moyenne >= 14 },
  { id: 'moy-16', emoji: '🏆', titre: 'Mention très bien', desc: 'Moyenne générale de 16 ou plus', test: (c) => c.moyenne >= 16 },
  { id: 'progres', emoji: '📈', titre: 'En progrès', desc: 'Moyenne en hausse sur une semaine', test: (c) => c.tendance > 0.05 },
  { id: 'pomo-1', emoji: '🍅', titre: 'Premier pomodoro', desc: 'Une séance de travail terminée', test: (c) => c.nbPomodoros >= 1 },
  { id: 'pomo-25', emoji: '⏱️', titre: 'Concentré', desc: '25 pomodoros terminés', test: (c) => c.nbPomodoros >= 25 },
  { id: 'pomo-100', emoji: '🧠', titre: 'Machine à réviser', desc: '100 pomodoros terminés', test: (c) => c.nbPomodoros >= 100 },
  { id: 'regulier-5', emoji: '📅', titre: 'Régulier', desc: '5 jours de révision d’affilée', test: (c) => c.serieRevision >= 5 },
  { id: 'fiches-50', emoji: '🃏', titre: 'Mémoire d’éléphant', desc: '50 fiches révisées', test: (c) => c.nbFichesRevisees >= 50 },
  { id: 'sport-1', emoji: '👟', titre: 'En mouvement', desc: 'Première séance de sport', test: (c) => c.nbSeances >= 1 },
  { id: 'sport-semaine', emoji: '💪', titre: 'Semaine sportive', desc: 'Objectif sport de la semaine atteint', test: (c) => c.serieSport >= 1 },
  { id: 'sport-4', emoji: '🥇', titre: 'Athlète', desc: '4 semaines d’objectif sport d’affilée', test: (c) => c.serieSport >= 4 },
  { id: 'defi-1', emoji: '🎯', titre: 'Défi relevé', desc: 'Réussir un défi sport de la semaine', test: (c) => c.defisReussis >= 1 },
  { id: 'semaine-parfaite', emoji: '🌟', titre: 'Semaine parfaite', desc: 'Réussir les 3 défis sport d’une semaine', test: (c) => c.semainesParfaites >= 1 },
  { id: 'taches-10', emoji: '📝', titre: 'Organisé', desc: '10 tâches cochées', test: (c) => c.nbTaches >= 10 },
  { id: 'controle-planifie', emoji: '🗓️', titre: 'Stratège', desc: 'Planifier ses révisions avant un contrôle', test: (c) => c.nbControlesPlanifies >= 1 },
  { id: 'controle-1', emoji: '🎯', titre: 'Préparé', desc: 'Être prêt pour un contrôle (jauge pleine)', test: (c) => c.nbControlesPrepares >= 1 },
  { id: 'controle-5', emoji: '🛡️', titre: 'Jamais pris au dépourvu', desc: '5 contrôles bien préparés', test: (c) => c.nbControlesPrepares >= 5 },
  { id: 'bac-blanc', emoji: '🎓', titre: 'Bac blanc maîtrisé', desc: 'Être prêt pour un bac blanc', test: (c) => c.bacPrepare },
];

export function contexte(pronote, perso, reglages) {
  const p = periodeCourante(pronote);
  const b = p ? bilan(pronote, p.id) : null;
  const t = p ? tendance(pronote, p.id) : null;
  const ser = series(pronote, perso, reglages);
  const rec = records(pronote);
  const ctl = bilanControles(perso);
  const defis = bilanDefis(perso, reglages?.sport?.objectifMinutes || 180);
  return {
    defisReussis: defis.reussis,
    semainesParfaites: defis.semainesParfaites,
    nbControlesPrepares: ctl.prepares,
    nbControlesPlanifies: ctl.planifies,
    bacPrepare: ctl.bacPrepare,
    nbNotes: (pronote?.notes || []).filter((n) => n.valeur != null).length,
    meilleureNote: rec.meilleureNote ?? 0,
    moyenne: b?.generale ?? 0,
    tendance: t?.delta ?? 0,
    serieNotes: ser.bonnesNotes,
    serieRevision: ser.revision,
    serieSport: ser.sport,
    nbPomodoros: actifs(perso, 'pomodoros').length,
    nbFichesRevisees: actifs(perso, 'sessionsFiches').reduce((a, s) => a + (s.nb || 0), 0),
    nbSeances: actifs(perso, 'seances').length,
    nbTaches: actifs(perso, 'taches').filter((x) => x.fait).length,
  };
}

export function etatBadges(pronote, perso, reglages) {
  const c = contexte(pronote, perso, reglages);
  return BADGES.map((b) => ({ ...b, obtenu: Boolean(b.test(c)) }));
}

/** Message d'encouragement selon ta situation (change chaque jour). */
export function motivation(pronote, perso, reglages) {
  const p = periodeCourante(pronote);
  if (!p) return 'Relie ton Pronote pour suivre tes progrès 🚀';
  const t = tendance(pronote, p.id);
  const b = bilan(pronote, p.id);
  const ser = series(pronote, perso, reglages);
  const messages = [];
  // Un contrôle très proche passe avant tout le reste.
  const proche = detecterControles(pronote, perso).find((c) => joursRestants(c.date) <= 2);
  if (proche) {
    const prep = preparation(perso, proche);
    const j = joursRestants(proche.date);
    const quand = j === 0 ? 'aujourd’hui' : j === 1 ? 'demain' : 'dans 2 jours';
    const nom = nomControle(proche);
    if (j === 0) return prep.pret ? `🎯 ${nom} aujourd’hui : tu as bien révisé, tu es prêt. Confiance !` : `📝 ${nom} aujourd’hui : respire, relis tes fiches, tu vas assurer 💪`;
    return prep.pret
      ? `🎯 ${nom} ${quand} : tu as bien révisé, tu es prêt. Confiance !`
      : `📝 ${nom} ${quand} : encore ${prep.objectif - prep.minutes} min de révision pour être prêt. Un Pomodoro ? 🍅`;
  }
  if (t && t.delta > 0.15) messages.push(`Tu es en progrès par rapport à ${t.reference} 🚀 Continue sur cette lancée !`);
  if (t && t.delta < -0.15) messages.push(`Petite baisse par rapport à ${t.reference} : rien de grave, une bonne note et c’est reparti 💪`);
  if (ser.bonnesNotes >= 3) messages.push(`${ser.bonnesNotes} bonnes notes d’affilée 🔥 Ne lâche rien !`);
  if (ser.revision >= 2) messages.push(`${ser.revision} jours de révision d’affilée. La régularité, c’est ce qui paie 📅`);
  if (b.generale >= 14) messages.push('Tu es dans la zone « mention bien » 🏅 Garde ce rythme pour Parcoursup.');
  else if (b.generale >= 12) messages.push(`Encore ${fmt(14 - b.generale)} point${14 - b.generale >= 2 ? 's' : ''} pour viser la mention bien 🎯`);
  if (!messages.length) messages.push('Chaque séance compte : 25 minutes de travail aujourd’hui, c’est déjà une victoire ✨');
  // Les messages de tendance passent en premier ; les autres changent chaque jour.
  if (t && Math.abs(t.delta) > 0.15) return messages[0];
  const jour = Math.floor(Date.now() / 86400000);
  return messages[jour % messages.length];
}
