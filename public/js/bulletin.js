// Analyse d'un bulletin, faite par l'appli elle-même (sans IA, sans abonnement) :
// tes moyennes, la classe, le trimestre d'avant, et les mots utilisés par tes profs.

import { infoMatiere } from './matieres.js';
import { bilan, periodesUtiles } from './calculs.js';
import { cleJour } from './ui.js';

// Ce que les profs écrivent souvent. On cherche d'abord les tournures négatives,
// puis on les efface du texte pour ne pas les compter comme positives (« peu satisfaisant »…).
export const THEMES_A_AMELIORER = [
  { id: 'progresser', emoji: '🚀', nom: 'Peut mieux faire', re: /progr[èe]s [àa] faire|des progr[èe]s (sont )?(attendus|n[ée]cessaires|possibles|[àa] faire)|peut (mieux faire|progresser|faire mieux)|doi(t|vent) progresser|[àa] confirmer/, conseil: 'Tes profs voient que tu peux faire mieux : fixe-toi +1 point dans ces matières pour le prochain trimestre.' },
  { id: 'resultats', emoji: '📉', nom: 'Résultats fragiles', re: /peu satisfaisant|insatisfaisant|pas satisfaisant|d[ée]cevant|fragile|insuffisan|en difficult[ée]|difficult[ée]s|difficile|faible/, conseil: 'Reprends les bases : refais les exercices corrigés et n’hésite pas à demander de l’aide au prof.' },
  { id: 'travail', emoji: '📚', nom: 'Travail personnel', re: /manque de travail|travail (insuffisant|irr[ée]gulier|superficiel)|(doit|doivent|faut|devra|il faudra) (travailler|fournir|s'investir|redoubler|se mettre au travail)|plus de travail|davantage de travail|efforts? ([àa] fournir|n[ée]cessaires?|attendus?)|manque d'investissement|manque d'implication/, conseil: 'Plus de travail à la maison : vise 2 Pomodoros par semaine dans ces matières.' },
  { id: 'regularite', emoji: '📅', nom: 'Régularité', re: /irr[ée]guli|manque de r[ée]gularit[ée]|plus de r[ée]gularit[ée]|in[ée]gal|en dents de scie|par [àa]-coups/, conseil: 'Un peu chaque jour plutôt que tout la veille : un Pomodoro par jour, 5 jours sur 7.' },
  { id: 'participation', emoji: '🙋', nom: 'Participation', re: /particip(er|ation) (davantage|plus|insuffisante|trop rare|timide|[àa] d[ée]velopper)|participe (peu|trop peu|rarement|pas)|plus de participation|trop discr[èe]te?|discr[èe]te? en classe|oser (davantage )?prendre la parole|prendre (davantage|plus) la parole/, conseil: 'Lève la main au moins une fois par cours : les profs le remarquent tout de suite.' },
  { id: 'bavardages', emoji: '🤐', nom: 'Bavardages', re: /bavard|dissip|agit[ée]|bruyant|discussions? (en classe|avec)/, conseil: 'Les bavardages sont signalés : installe-toi devant et range ton téléphone.' },
  { id: 'concentration', emoji: '🎧', nom: 'Concentration', re: /concentr|manque d'attention|inattenti|distrai|dispers[ée]|(plus|davantage) attentif|tête ailleurs/, conseil: 'Téléphone en mode avion pendant le travail, et des pauses courtes (méthode Pomodoro).' },
  { id: 'lecons', emoji: '🧠', nom: 'Apprendre les leçons', re: /le[çc]ons?|apprendre|m[ée]moris|connaissances? (fragiles?|insuffisantes?|[àa] consolider)|approfondi|consolid|vocabulaire/, conseil: 'Fais des fiches et révise-les avec les fiches de l’appli (répétition espacée).' },
  { id: 'methode', emoji: '🧩', nom: 'Méthode', re: /m[ée]thod|r[ée]daction|argument|structur|construi|organis|rigueur|manque de soin|pr[ée]cision|cas pratique/, conseil: 'Revois la méthode avec ton prof (corrigés, plan type) et entraîne-toi sur un sujet par semaine.' },
  { id: 'devoirs', emoji: '📝', nom: 'Devoirs rendus', re: /travail non (fait|rendu)|devoirs? non (faits?|rendus?)|oubli|pas (fait|rendu)|en retard dans/, conseil: 'Coche tes devoirs dans l’appli : tu verras tout de suite ce qui manque.' },
  { id: 'absences', emoji: '⏰', nom: 'Absences et retards', re: /absen|retards? (nombreux|r[ée]p[ée]t[ée]s|fr[ée]quents)|nombreux retards|ponctualit/, conseil: 'Absences et retards se voient dans le dossier Parcoursup : attention à la ponctualité.' },
];
export const THEMES_POSITIFS = [
  { id: 'serieux', emoji: '🎯', nom: 'ton sérieux', re: /s[ée]rieu(x|se|sement)|appliqu[ée]|consciencieu|rigoureu/ },
  { id: 'travail', emoji: '💪', nom: 'ton travail', re: /bon(ne)? travail|bon investissement|travail (s[ée]rieux|r[ée]gulier|soutenu|efficace|de qualit[ée])|travailleu(r|se)|investi|implication|volontaire|motiv[ée]|efforts? (soutenus?|r[ée]guliers?|constants?|appr[ée]ci[ée]s?)/ },
  { id: 'participation', emoji: '🙋', nom: 'ta participation', re: /bonne participation|participation (active|pertinente|constructive|r[ée]guli[èe]re|orale)|participe (bien|activement|volontiers|avec)|\bparticipe\b|dynamique|bon investissement [àa] l'oral/ },
  { id: 'progres', emoji: '📈', nom: 'tes progrès', re: /en progr[èe]s|en progression|progr[èe]s (nets?|r[ée]els?|encourageants?|notables?)|de (r[ée]els )?progr[èe]s|s'am[ée]liore|am[ée]lioration/ },
  { id: 'resultats', emoji: '⭐', nom: 'tes résultats', re: /tr[èe]s bon|excellent|tr[èe]s bien|bravo|satisfaisant|bon trimestre|bons? r[ée]sultats?|bon ensemble|bon niveau|r[ée]sultats corrects|solide/ },
  { id: 'attitude', emoji: '😊', nom: 'ton attitude', re: /agr[ée]able|attitude (positive|exemplaire|constructive)|comportement (exemplaire|irr[ée]prochable)|bon comportement|bon [ée]tat d'esprit/ },
  { id: 'autonomie', emoji: '🧭', nom: 'ton autonomie', re: /autonom/ },
];
const MENTIONS = [
  { re: /f[ée]licitation/i, nom: 'Félicitations', bon: true },
  { re: /compliment/i, nom: 'Compliments', bon: true },
  { re: /encouragement/i, nom: 'Encouragements', bon: true },
  { re: /avertissement/i, nom: 'Avertissement', bon: false },
  { re: /mise en garde/i, nom: 'Mise en garde', bon: false },
];

const normaliser = (t) => String(t || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');

/** Les thèmes trouvés dans une appréciation : { negatifs: [...ids], positifs: [...ids] }. */
export function themes(texte) {
  let t = normaliser(texte);
  const negatifs = [];
  for (const th of THEMES_A_AMELIORER) {
    const re = new RegExp(th.re.source, 'g');
    if (re.test(t)) {
      negatifs.push(th.id);
      t = t.replace(new RegExp(th.re.source, 'g'), ' ');
    }
  }
  const positifs = THEMES_POSITIFS.filter((th) => th.re.test(t)).map((th) => th.id);
  return { negatifs, positifs };
}

function mentionDe(appreciations) {
  for (const a of appreciations || []) {
    const texte = `${a.nom || ''} ${a.texte || ''}`;
    if (!/mention|conseil|f[ée]licitation|compliment|encouragement|avertissement|mise en garde/i.test(texte)) continue;
    const m = MENTIONS.find((x) => x.re.test(a.texte || '') || x.re.test(texte));
    if (m) return m;
  }
  return null;
}

const nb = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

export function bulletinDe(pronote, periode) {
  const liste = pronote?.bulletins?.periodes || [];
  return liste.find((b) => b.id === periode.id) || liste.find((b) => b.nom === periode.nom) || null;
}

/** Les périodes qu'on peut analyser, et celle à montrer par défaut. */
export function periodesBulletin(pronote) {
  const periodes = periodesUtiles(pronote).filter((p) => (pronote?.moyennes?.[p.id]?.matieres || []).some((m) => m.moi != null) || bulletinDe(pronote, p));
  const auj = cleJour();
  const avecBulletin = periodes.filter((p) => bulletinDe(pronote, p)?.matieres?.length);
  const finies = periodes.filter((p) => p.fin && p.fin < auj);
  const defaut = avecBulletin[avecBulletin.length - 1] || finies[finies.length - 1] || periodes[periodes.length - 1] || null;
  return { periodes, defaut };
}

/** L'analyse complète d'un trimestre. */
export function analyserBulletin(pronote, periodeId) {
  const toutes = pronote?.periodes || [];
  const i = toutes.findIndex((p) => p.id === periodeId);
  const periode = toutes[i];
  if (!periode) return null;
  const precedente = i > 0 ? toutes[i - 1] : null;
  const b = bulletinDe(pronote, periode);
  const officiel = bilan(pronote, periodeId);
  const avant = precedente ? bilan(pronote, precedente.id) : null;
  const bAvant = precedente ? bulletinDe(pronote, precedente) : null;

  // Matières : le bulletin si on l'a, sinon les moyennes Pronote du trimestre.
  const source = b?.matieres?.length
    ? b.matieres.map((m) => ({ matiere: m.matiere, moi: nb(m.moi), classe: nb(m.classe), min: nb(m.min), max: nb(m.max), appreciations: m.appreciations || [], profs: m.profs || [] }))
    : officiel.matieres.filter((m) => m.moi != null).map((m) => ({ matiere: m.matiere, moi: m.moi, classe: m.classe, min: m.min, max: m.max, appreciations: [], profs: [] }));
  const moyenneAvant = (nom) => {
    const cle = infoMatiere(nom).cle;
    const sous = infoMatiere(nom).sous;
    const trouve = (liste) => (liste || []).find((m) => m.matiere === nom && m.moi != null)
      || (liste || []).find((m) => m.moi != null && infoMatiere(m.matiere).cle === cle && infoMatiere(m.matiere).sous === sous);
    const x = trouve(bAvant?.matieres) || trouve(avant?.matieres);
    return x ? nb(x.moi) : null;
  };
  const matieres = source.filter((m) => m.moi != null || m.appreciations.length).map((m) => {
    const info = infoMatiere(m.matiere);
    const precedenteMoy = moyenneAvant(m.matiere);
    const delta = m.moi != null && precedenteMoy != null ? m.moi - precedenteMoy : null;
    const th = themes(m.appreciations.join(' '));
    const ecart = m.moi != null && m.classe != null ? m.moi - m.classe : null;
    let statut = 'ok';
    if (m.moi != null && (m.moi >= 14 || (ecart != null && ecart >= 2))) statut = 'fort';
    if (m.moi != null && (m.moi < 10 || (ecart != null && ecart <= -2))) statut = 'remonter';
    else if (statut !== 'fort' && ((delta != null && delta <= -1) || (ecart != null && ecart < -0.5) || th.negatifs.length >= 2)) statut = 'surveiller';
    return { ...m, info, precedenteMoy, delta, ecart, themes: th, statut };
  });

  const generale = nb(officiel.generale);
  const generaleClasse = nb(officiel.generaleClasse);
  const generaleAvant = avant ? nb(avant.generale) : null;
  const appreciations = b?.appreciations || [];
  const mention = mentionDe(appreciations);
  const themesGeneraux = themes(appreciations.filter((a) => !/mention/i.test(a.nom || '')).map((a) => a.texte).join(' '));
  const fmt1 = (x) => (x == null ? '–' : x.toFixed(1).replace(/\.0$/, '').replace('.', ','));
  const signe = (x) => `${x >= 0 ? '+' : '−'}${fmt1(Math.abs(x))}`;
  const court = (m) => m.info.court.charAt(0).toUpperCase() + m.info.court.slice(1);

  // ✅ Ce qui va bien
  const forces = [];
  if (mention?.bon) forces.push({ emoji: '🏅', texte: `${mention.nom} du conseil de classe : bravo !` });
  if (generale != null && generaleClasse != null && generale >= generaleClasse) forces.push({ emoji: '📊', texte: `Moyenne générale ${fmt1(generale)} : ${fmt1(generale - generaleClasse)} point${generale - generaleClasse >= 2 ? 's' : ''} au-dessus de la classe (${fmt1(generaleClasse)}).` });
  if (generale != null && generaleAvant != null && generale - generaleAvant >= 0.3) forces.push({ emoji: '📈', texte: `Ta moyenne générale monte : ${signe(generale - generaleAvant)} depuis le ${precedente.nom.toLowerCase()}.` });
  const fortes = matieres.filter((m) => m.statut === 'fort').sort((a, c) => c.moi - a.moi);
  if (fortes.length) forces.push({ emoji: '⭐', texte: `Tes points forts : ${fortes.slice(0, 4).map((m) => `${court(m)} (${fmt1(m.moi)})`).join(', ')}.` });
  const progres = matieres.filter((m) => m.delta != null && m.delta >= 1).sort((a, c) => c.delta - a.delta);
  if (progres.length) forces.push({ emoji: '🚀', texte: `En progrès : ${progres.slice(0, 4).map((m) => `${court(m)} (${signe(m.delta)})`).join(', ')}.` });
  const positifsCompte = new Map();
  for (const m of matieres) for (const id of m.themes.positifs) positifsCompte.set(id, [...(positifsCompte.get(id) || []), court(m)]);
  for (const id of themesGeneraux.positifs) positifsCompte.set(id, [...(positifsCompte.get(id) || []), 'appréciation générale']);
  const positifsTries = [...positifsCompte].sort((a, c) => c[1].length - a[1].length).slice(0, 3);
  if (positifsTries.length) {
    forces.push({ emoji: '💬', texte: `Tes profs soulignent ${positifsTries.map(([id, ou]) => `${THEMES_POSITIFS.find((t) => t.id === id).nom} (${[...new Set(ou)].slice(0, 3).join(', ')})`).join(', ')}.` });
  }

  // ⚠️ Ce qu'il faut améliorer
  const ameliorer = [];
  if (mention && !mention.bon) ameliorer.push({ emoji: '⚠️', texte: `${mention.nom} du conseil de classe : c’est le moment de réagir, le prochain trimestre compte pour Parcoursup.` });
  if (generale != null && generaleClasse != null && generale < generaleClasse) ameliorer.push({ emoji: '📊', texte: `Moyenne générale ${fmt1(generale)}, sous celle de la classe (${fmt1(generaleClasse)}).` });
  if (generale != null && generaleAvant != null && generale - generaleAvant <= -0.3) ameliorer.push({ emoji: '📉', texte: `Ta moyenne générale baisse : ${signe(generale - generaleAvant)} depuis le ${precedente.nom.toLowerCase()}.` });
  const aRemonter = matieres.filter((m) => m.statut === 'remonter').sort((a, c) => a.moi - c.moi);
  if (aRemonter.length) ameliorer.push({ emoji: '🎯', texte: `À remonter : ${aRemonter.slice(0, 4).map((m) => `${court(m)} (${fmt1(m.moi)})`).join(', ')}.` });
  const baisses = matieres.filter((m) => m.delta != null && m.delta <= -1).sort((a, c) => a.delta - c.delta);
  if (baisses.length) ameliorer.push({ emoji: '📉', texte: `En baisse : ${baisses.slice(0, 4).map((m) => `${court(m)} (${signe(m.delta)})`).join(', ')}.` });
  const negatifsCompte = new Map();
  for (const m of matieres) for (const id of m.themes.negatifs) negatifsCompte.set(id, [...(negatifsCompte.get(id) || []), court(m)]);
  for (const id of themesGeneraux.negatifs) negatifsCompte.set(id, [...(negatifsCompte.get(id) || []), 'appréciation générale']);
  const negatifsTries = [...negatifsCompte].sort((a, c) => c[1].length - a[1].length);
  for (const [id, ou] of negatifsTries.slice(0, 3)) {
    const th = THEMES_A_AMELIORER.find((t) => t.id === id);
    ameliorer.push({ emoji: th.emoji, texte: `${th.nom} (${[...new Set(ou)].slice(0, 3).join(', ')}) : ${th.conseil}` });
  }

  // 🎯 Ton plan pour le trimestre suivant (3 actions concrètes)
  const plan = [];
  const cible = aRemonter[0] || baisses[0] || matieres.filter((m) => m.statut === 'surveiller').sort((a, c) => (a.moi ?? 20) - (c.moi ?? 20))[0];
  if (cible) plan.push({ emoji: '🍅', texte: `2 Pomodoros par semaine en ${court(cible)}, objectif ${fmt1(Math.min(20, Math.max(10, (cible.moi ?? 9) + 1)))} au prochain trimestre.`, matiere: cible.info.parent, action: 'planifier' });
  if (negatifsTries.length) {
    const th = THEMES_A_AMELIORER.find((t) => t.id === negatifsTries[0][0]);
    plan.push({ emoji: th.emoji, texte: th.conseil });
  }
  if (fortes.length) plan.push({ emoji: '⭐', texte: `Garde ton niveau en ${court(fortes[0])} : ce sont ces matières qui tirent ta moyenne vers le haut.` });
  if (mention?.bon && mention.nom !== 'Félicitations') plan.push({ emoji: '🏅', texte: `Vise ${mention.nom === 'Encouragements' ? 'les Compliments' : 'les Félicitations'} au prochain conseil de classe.` });
  if (plan.length < 3) plan.push({ emoji: '📅', texte: 'Un peu chaque jour : 25 minutes de travail perso, 5 jours sur 7. C’est la régularité qui fait la différence.' });

  return {
    periode, precedente, bulletin: b, publie: Boolean(b && (b.matieres?.length || b.appreciations?.length)),
    generale, generaleClasse, generaleAvant, mention, appreciations, matieres,
    forces: forces.slice(0, 5), ameliorer: ameliorer.slice(0, 6), plan: plan.slice(0, 4),
  };
}
