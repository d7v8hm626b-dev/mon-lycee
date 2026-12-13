'use strict';
// Rappels envoyés par le serveur, même téléphone verrouillé :
//  📍 le prochain cours (matière, heure, salle), quelques minutes avant ;
//  ☀️ le résumé de la journée, le matin ;
//  🔄 les changements d'emploi du temps (cours annulé, changement de salle…) ;
//  📝 les contrôles qui approchent, avec un message selon ta préparation ;
//  🚀 des « boosts » surprise quand ta soirée a l'air libre.

const { FUSEAU, jourParis } = require('./outils');
const { nomCourt } = require('./notifications');

const PREFERENCES_DEFAUT = {
  notes: true, cours: true, avance: 10, matin: true, heureMatin: '07:00', changements: true, controles: true, boost: true, agenda: true,
  boostFrequence: 'parfois', boostMoment: 'soir',
};

// Rappel par défaut des événements de l'agenda (minutes avant ; null = pas de rappel).
const RAPPELS_DEFAUT = { revision: 0, examen: 10, sport: 30, activite: 30, trajet: 10, perso: 30 };
const CATEGORIES = { revision: ['📚', 'Révision'], examen: ['📝', 'Contrôle'], sport: ['🏃', 'Sport'], activite: ['🎨', 'Activité'], trajet: ['🚌', 'Trajet'], perso: ['⭐', 'Perso'] };

function preferences(etat) {
  const r = (etat && etat.perso && etat.perso.reglages && etat.perso.reglages.notifs) || {};
  return { ...PREFERENCES_DEFAUT, ...r };
}

// ---------------------------------------------------------------------
// Dates à l'heure de Paris
// ---------------------------------------------------------------------
const fHM = new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fJourSemaine = new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, weekday: 'long' });
const fJourNumero = new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, weekday: 'long', day: 'numeric' });
const fParties = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSEAU, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

function minutesParis(date) {
  const [h, m] = fHM.format(date).split(':').map(Number);
  return h * 60 + m;
}

function heureTexte(date) {
  const [h, m] = fHM.format(date).split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

/** 0 = lundi … 6 = dimanche, vu depuis Paris. */
function jourSemaineParis(date) {
  return JOURS.indexOf(fJourSemaine.format(date));
}

function ecartJours(cleA, cleB) {
  return Math.round((Date.parse(`${cleB}T12:00:00Z`) - Date.parse(`${cleA}T12:00:00Z`)) / 86400000);
}

function decalageParis(date) {
  const p = Object.fromEntries(fParties.formatToParts(date).map((x) => [x.type, x.value]));
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute)) - Math.floor(date.getTime() / 60000) * 60000;
}

/** "2026-12-14" + "18:30" (heure de Paris) → Date. */
function dateParis(cle, hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  const utc = Date.UTC(Number(cle.slice(0, 4)), Number(cle.slice(5, 7)) - 1, Number(cle.slice(8, 10)), h || 0, m || 0);
  const essai = new Date(utc - decalageParis(new Date(utc)));
  return new Date(utc - decalageParis(essai));
}

function quand(date, maintenant) {
  const j = ecartJours(jourParis(maintenant), jourParis(date));
  if (j === 0) return 'aujourd’hui';
  if (j === 1) return 'demain';
  return fJourNumero.format(date);
}

/** Petit nombre pseudo-aléatoire mais stable pour un texte donné (le même toute la journée). */
function hachage(texte) {
  let x = 2166136261;
  for (const c of String(texte)) {
    x ^= c.codePointAt(0);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x;
}

const parent = (m) => String(m || '').split('>')[0].trim();
const cleMatiere = (m) => nomCourt(parent(m)).toLowerCase();
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const de = (mot) => (/^[aeiouyéèêh]/i.test(mot) ? `d’${mot}` : `de ${mot}`);

function prenom(etat) {
  const nom = (etat.eleve && etat.eleve.nom) || '';
  return nom.split(/\s+/).find((m) => /\p{Ll}/u.test(m)) || '';
}

// ---------------------------------------------------------------------
// Contrôles (même détection que dans l'appli : public/js/controles.js)
// ---------------------------------------------------------------------
const TYPES = [
  { cle: 'bac', nom: 'Bac blanc', re: /bac\s*blanc|[ée]preuve\s+commune/i, objectif: 180 },
  { cle: 'ds', nom: 'DS', re: /devoir\s+surveill|(^|[^\p{L}])dst?([^\p{L}]|$)/iu, objectif: 100 },
  { cle: 'controle', nom: 'Contrôle', re: /contr[ôo]le/i, objectif: 75 },
  { cle: 'evaluation', nom: 'Évaluation', re: /[ée]valuation|(^|[^\p{L}])[ée]val([^\p{L}]|$)/iu, objectif: 75 },
  { cle: 'examen', nom: 'Examen', re: /examen|partiel/i, objectif: 100 },
  { cle: 'oral', nom: 'Oral', re: /grand\s+oral|(^|[^\p{L}])oral([^\p{L}]|$)|expos[ée]/iu, objectif: 75 },
  { cle: 'interro', nom: 'Interro', re: /interro/i, objectif: 50 },
  { cle: 'qcm', nom: 'QCM', re: /(^|[^\p{L}])qcm([^\p{L}]|$)/iu, objectif: 50 },
  { cle: 'test', nom: 'Test', re: /(^|[^\p{L}])test([^\p{L}]|$)/iu, objectif: 50 },
];
const FAUX_POSITIF = /corr(ection|iger|ig[ée]e?s?)\s+(du|de\s+la|de\s+l['’]|des|le|la|l['’]|mon|ton|son)?\s*(contr|ds\b|dst\b|devoir|interro|[ée]val|bac|qcm|test|examen)/i;

function typeControle(texte) {
  if (!texte || FAUX_POSITIF.test(texte)) return null;
  return TYPES.find((t) => t.re.test(texte)) || null;
}
const typeParCle = (cle) => TYPES.find((t) => t.cle === cle) || TYPES[2];

function controlesAVenir(etat, maintenant = new Date()) {
  const auj = jourParis(maintenant);
  const parCle = new Map();
  const ajouter = (c) => {
    if (!c.date || c.date < auj) return;
    const cle = `${c.date}|${cleMatiere(c.matiere)}`;
    const existant = parCle.get(cle);
    if (!existant || (existant.source !== 'devoir' && c.source === 'devoir')) parCle.set(cle, c);
  };
  for (const d of etat.devoirs || []) {
    const type = typeControle(d.description || '');
    if (type) ajouter({ source: 'devoir', date: d.pourLe, matiere: parent(d.matiere), type: type.cle, titre: type.nom });
  }
  for (const c of etat.edt || []) {
    if (c.type === 'cours' && c.controle && !c.annule) ajouter({ source: 'cours', date: jourParis(new Date(c.debut)), matiere: parent(c.matiere), type: 'controle', titre: 'Contrôle' });
  }
  const evenements = ((etat.perso && etat.perso.evenements) || []).filter((e) => !e.supprime && e.categorie === 'examen');
  for (const e of evenements) {
    const type = typeControle(e.titre || '') || typeParCle('controle');
    ajouter({ source: 'perso', date: e.jour, matiere: parent(e.matiere), type: type.cle, titre: e.titre || type.nom });
  }
  return [...parCle.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

function preparation(etat, c) {
  const type = typeParCle(c.type);
  const perso = etat.perso || {};
  const fin = dateParis(c.date, '00:00').getTime() + 86400000;
  const debut = fin - 15 * 86400000;
  const cible = cleMatiere(c.matiere);
  const minutes = (perso.pomodoros || [])
    .filter((p) => !p.supprime && p.matiere && p.debut >= debut && p.debut < fin && cleMatiere(p.matiere) === cible)
    .reduce((s, p) => s + (p.duree || 0), 0);
  const suivi = (perso.controles || []).find((x) => !x.supprime && x.date === c.date && cleMatiere(x.matiere) === cible);
  const manuel = Boolean(suivi && suivi.pretManuel);
  return { minutes, objectif: type.objectif, pret: manuel || minutes >= type.objectif, manuel };
}

function messageControle(etat, c, j) {
  const prep = preparation(etat, c);
  const matiere = nomCourt(c.matiere);
  const nom = c.titre === 'Contrôle' ? `Contrôle ${de(matiere)}` : `${c.titre} ${de(matiere)}`;
  const reste = Math.max(0, prep.objectif - prep.minutes);
  const url = '/#/revisions/controles';
  const tag = `controle-${c.date}-${cleMatiere(c.matiere)}`;
  if (j <= 1) {
    if (prep.pret) return { titre: `🎯 ${nom} demain : tu es prêt !`, corps: `${prep.minutes ? `${prep.minutes} min révisées. ` : ''}Relis tes fiches 10 minutes, prépare tes affaires et dors bien 😴`, url, tag };
    if (prep.minutes >= prep.objectif / 2) return { titre: `📝 ${nom} demain`, corps: `Tu as fait ${prep.minutes} min sur ${prep.objectif}. Encore un Pomodoro ce soir et c’est bon 💪`, url, tag };
    return { titre: `⚠️ ${nom} demain !`, corps: prep.minutes ? `Seulement ${prep.minutes} min révisées. 25 min maintenant, ça change tout 🍅` : 'Pas encore de révision enregistrée. 25 min maintenant, ça change vraiment tout 🍅', url, tag };
  }
  if (prep.pret) return { titre: `👏 ${nom} dans ${j} jours`, corps: 'Tu es déjà prêt, bravo ! Une petite relecture la veille suffira.', url, tag };
  return {
    titre: `🗓️ ${nom} dans ${j} jours`,
    corps: `Objectif : ${prep.objectif} min de révision (encore ${reste} min). Un Pomodoro par jour et tu y seras. Planifie-les en un geste dans l’appli 👉`,
    url,
    tag,
  };
}

// ---------------------------------------------------------------------
// Emploi du temps : changements et occupation
// ---------------------------------------------------------------------
const nomCours = (c) => (c.type === 'cours' ? nomCourt(c.matiere) : c.matiere);

function changementsEdt(ancien, nouveau, maintenant = new Date()) {
  if (!Array.isArray(ancien) || !ancien.length || !Array.isArray(nouveau) || !nouveau.length) return [];
  const t = maintenant.getTime();
  const limite = t + 7 * 86400000;
  const utile = (c) => c.type === 'cours' && Date.parse(c.fin) > t && Date.parse(c.debut) < limite;
  const cle = (c) => `${c.debut}|${cleMatiere(c.matiere)}`;
  const avant = new Map(ancien.filter(utile).map((c) => [cle(c), c]));
  const apres = new Map(nouveau.filter(utile).map((c) => [cle(c), c]));
  const joursAvant = new Set(ancien.filter((c) => c.type === 'cours').map((c) => jourParis(new Date(c.debut))));
  const joursApres = new Set(nouveau.filter((c) => c.type === 'cours').map((c) => jourParis(new Date(c.debut))));
  const res = [];
  for (const [k, n] of apres) {
    const a = avant.get(k);
    if (!a) {
      if (!n.annule && joursAvant.has(jourParis(new Date(n.debut)))) res.push({ type: 'ajout', cours: n });
      continue;
    }
    if (!a.annule && n.annule) res.push({ type: 'annule', cours: n });
    else if (a.annule && !n.annule) res.push({ type: 'retabli', cours: n });
    else if (!n.annule && a.salle && n.salle && a.salle !== n.salle) res.push({ type: 'salle', cours: n, avant: a.salle });
    else if (!n.annule && n.statut && n.statut !== a.statut) res.push({ type: 'statut', cours: n });
  }
  for (const [k, a] of avant) {
    if (!apres.has(k) && !a.annule && joursApres.has(jourParis(new Date(a.debut)))) res.push({ type: 'supprime', cours: a });
  }
  return res.sort((x, y) => (x.cours.debut < y.cours.debut ? -1 : 1));
}

function texteChangement(ch, maintenant) {
  const c = ch.cours;
  const d = new Date(c.debut);
  const moment = `${quand(d, maintenant)} à ${heureTexte(d)}`;
  const nom = nomCours(c);
  switch (ch.type) {
    case 'annule': return { emoji: '❌', titre: `Cours annulé : ${nom}`, detail: `${moment}${c.statut ? ` · ${c.statut}` : ''}` };
    case 'retabli': return { emoji: '✅', titre: `Cours maintenu : ${nom}`, detail: `${moment}${c.salle ? ` · salle ${c.salle}` : ''}` };
    case 'salle': return { emoji: '🚪', titre: `Changement de salle : ${nom}`, detail: `${moment} · salle ${c.salle} (au lieu de ${ch.avant})` };
    case 'ajout': return { emoji: '➕', titre: `Cours ajouté : ${nom}`, detail: `${moment}${c.salle ? ` · salle ${c.salle}` : ''}` };
    case 'supprime': return { emoji: '🗑️', titre: `Cours retiré : ${nom}`, detail: moment };
    default: return { emoji: 'ℹ️', titre: `${nom} : ${c.statut}`, detail: `${moment}${c.salle ? ` · salle ${c.salle}` : ''}` };
  }
}

function messagesChangements(changements, maintenant = new Date()) {
  if (!changements.length) return [];
  const textes = changements.map((ch) => texteChangement(ch, maintenant));
  if (textes.length <= 3) {
    return textes.map((x, i) => ({ titre: `${x.emoji} ${x.titre}`, corps: x.detail, url: '/#/agenda', tag: `edt-${changements[i].cours.debut}` }));
  }
  return [{
    titre: `🔄 Ton emploi du temps a changé (${textes.length} modifications)`,
    corps: textes.slice(0, 3).map((x) => `${x.emoji} ${x.titre.split(' : ')[1] || x.titre} ${x.detail.split(' · ')[0]}`).join(' · ') + (textes.length > 3 ? '…' : ''),
    url: '/#/agenda',
    tag: `edt-${jourParis(maintenant)}`,
  }];
}

function evenementTombeLe(e, cle) {
  if (e.repetition === 'hebdo') {
    if (!e.jour || cle < e.jour || (e.jusqua && cle > e.jusqua)) return false;
    if ((e.exceptions || []).includes(cle)) return false;
    return jourSemaineParis(dateParis(e.jour, '12:00')) === jourSemaineParis(dateParis(cle, '12:00'));
  }
  return e.jour === cle;
}

/** Quelque chose de prévu (cours ou événement de l'agenda) entre maintenant et dans `minutes` ? */
function occupe(etat, maintenant, minutes = 45) {
  const t = maintenant.getTime();
  const fin = t + minutes * 60000;
  const chevauche = (a, b) => a < fin && b > t;
  for (const c of etat.edt || []) if (!c.annule && chevauche(Date.parse(c.debut), Date.parse(c.fin))) return true;
  const auj = jourParis(maintenant);
  const veille = jourParis(new Date(t - 86400000));
  for (const e of (etat.perso && etat.perso.evenements) || []) {
    if (e.supprime) continue;
    for (const cle of [auj, veille]) {
      if (!evenementTombeLe(e, cle)) continue;
      const d = dateParis(cle, e.debut);
      let f = dateParis(cle, e.fin);
      if (f <= d) f = new Date(f.getTime() + 86400000);
      if (chevauche(d.getTime(), f.getTime())) return true;
    }
  }
  return false;
}

/** Le message d'un rappel d'événement de ton agenda. */
function messageEvenement(e, cle, minutes) {
  const [emoji] = CATEGORIES[e.categorie] || CATEGORIES.perso;
  const matiere = e.matiere ? nomCourt(e.matiere) : null;
  const parDefaut = {
    revision: matiere ? `Révision ${de(matiere)}` : 'Révision',
    examen: matiere ? `Contrôle ${de(matiere)}` : 'Contrôle',
    sport: 'Ta séance de sport',
    activite: 'Ton activité',
    trajet: 'Ton trajet',
  }[e.categorie] || 'Ton événement';
  const titre = (e.titre || '').trim() || parDefaut;
  const debut = dateParis(cle, e.debut);
  let fin = dateParis(cle, e.fin || e.debut);
  if (fin <= debut) fin = new Date(fin.getTime() + 86400000);
  const horaire = `${heureTexte(debut)} – ${heureTexte(fin)}`;
  const lieu = e.lieu ? ` · ${e.lieu}` : '';
  const quand = minutes <= 1 ? null : minutes < 60 ? `dans ${minutes} min` : `dans ${Math.round(minutes / 60)} h`;
  const tete = quand ? `${emoji} ${titre} ${quand}` : `${emoji} C’est l’heure : ${titre}`;
  const tag = `evt-${e.id}-${cle}`;
  switch (e.categorie) {
    case 'revision':
      return { titre: tete, corps: `${horaire}${matiere && e.titre ? ` · ${matiere}` : ''} · Lance ton Pomodoro, je m’occupe du chrono 🍅`, url: '/#/revisions/pomodoro', tag };
    case 'examen':
      return { titre: tete, corps: `${horaire}${lieu} · Respire, relis tes fiches une dernière fois. Tu vas assurer 💪`, url: '/#/revisions/controles', tag };
    case 'sport':
      return { titre: tete, corps: `${horaire}${lieu} · Pense à ta gourde 💧 Après, valide ta séance pour gagner tes XP.`, url: '/#/sport', tag };
    case 'trajet':
      return { titre: tete, corps: `Départ à ${heureTexte(debut)}${lieu}`, url: '/#/agenda', tag };
    default:
      return { titre: tete, corps: `${horaire}${lieu}${e.note ? ` · ${String(e.note).slice(0, 80)}` : ''}`, url: '/#/agenda', tag };
  }
}

// ---------------------------------------------------------------------
// Boosts : un petit message surprise pour donner envie de réviser
// ---------------------------------------------------------------------
const FORMATIONS = {
  ect: 'la prépa ECT', d2: 'la prépa D2', gea: 'le BUT GEA', eco: 'la licence éco-gestion', aes: 'la licence AES', droit: 'la licence de droit',
};

function periodeActuelle(etat, auj) {
  const periodes = etat.periodes || [];
  return periodes.find((p) => p.debut <= auj && auj <= p.fin) || periodes.filter((p) => p.debut <= auj).pop() || periodes[0] || null;
}

function matiereAFaireRemonter(etat, auj) {
  const p = periodeActuelle(etat, auj);
  const m = p && etat.moyennes && etat.moyennes[p.id];
  if (!m) return null;
  const liste = (m.matieres || [])
    .filter((x) => x.moi != null && !/SPORT|EPS|PHYSIQUE\s*&\s*SPORT/i.test(x.matiere))
    .map((x) => ({ nom: nomCourt(parent(x.matiere)), moy: (x.moi / (x.sur || 20)) * 20 }))
    .sort((a, b) => a.moy - b.moy);
  return liste[0] && liste[0].moy < 13 ? liste[0] : null;
}

function joursSansRevision(etat, maintenant) {
  const jours = new Set(((etat.perso && etat.perso.pomodoros) || []).filter((p) => !p.supprime && p.debut).map((p) => jourParis(new Date(p.debut))));
  const auj = jourParis(maintenant);
  let serie = 0;
  let cle = jourParis(new Date(maintenant.getTime() - 86400000));
  while (jours.has(cle) && serie < 365) {
    serie += 1;
    cle = jourParis(new Date(dateParis(cle, '12:00').getTime() - 86400000));
  }
  const dernier = [...jours].filter((j) => j < auj).sort().pop();
  return { serie, depuis: dernier ? ecartJours(dernier, auj) : null, aujourdhui: jours.has(auj) };
}

// Combien de jours sur 100 il y a un boost, et à quel moment (début en minutes, durée de la fenêtre).
const FREQUENCES_BOOST = { rare: 25, parfois: 55, souvent: 85, chaque: 100 };
const MOMENTS_BOOST = {
  'apres-cours': { semaine: [16 * 60 + 45, 120], mercredi: [14 * 60, 180], weekend: [14 * 60, 180] },
  soir: { semaine: [17 * 60 + 45, 150], mercredi: [17 * 60 + 45, 150], weekend: [15 * 60, 240] },
  tard: { semaine: [20 * 60, 90], mercredi: [20 * 60, 90], weekend: [19 * 60, 120] },
};

/** Le boost du jour : à quelle heure, et s'il y en a un (pas tous les jours, pour rester une surprise). */
function planBoost(etat, maintenant, prefs = PREFERENCES_DEFAUT) {
  const auj = jourParis(maintenant);
  const x = hachage(`boost|${auj}`);
  const js = jourSemaineParis(maintenant);
  // Un contrôle d'aujourd'hui est déjà passé le soir : on regarde de demain à dans 4 jours.
  const controleProche = controlesAVenir(etat, maintenant).find((c) => {
    const j = ecartJours(auj, c.date);
    return j >= 1 && j <= 4 && !preparation(etat, c).pret;
  });
  const base = FREQUENCES_BOOST[prefs.boostFrequence] ?? 55;
  // Vendredi et samedi : on te laisse souffler (sauf si tu as choisi « chaque jour »).
  const chance = controleProche ? 100 : (js === 4 || js === 5) && base < 100 ? Math.round(base / 2) : base;
  if (x % 100 >= chance) return null;
  const fenetres = MOMENTS_BOOST[prefs.boostMoment] || MOMENTS_BOOST.soir;
  const [debut, duree] = js >= 5 ? fenetres.weekend : js === 2 ? fenetres.mercredi : fenetres.semaine;
  return { minute: debut + ((x >>> 8) % duree), controleProche };
}

function messageBoost(etat, maintenant, controleProche) {
  const p = prenom(etat);
  const vocatif = p ? `, ${p}` : '';
  const auj = jourParis(maintenant);
  const x = hachage(`texte|${auj}`);
  const url = '/#/revisions/pomodoro';
  if (controleProche) {
    const j = ecartJours(auj, controleProche.date);
    const matiere = nomCourt(controleProche.matiere);
    const nom = controleProche.titre === 'Contrôle' ? `ton contrôle ${de(matiere)}` : `ton ${controleProche.titre.toLowerCase()} ${de(matiere)}`;
    return {
      titre: `🚀 Allez${vocatif} ! ${nom.charAt(0).toUpperCase()}${nom.slice(1)} est ${j <= 1 ? 'demain' : `dans ${j} jours`}`,
      corps: 'Ta soirée a l’air libre : 25 minutes maintenant et tu seras bien plus serein le jour J 🍅',
      url: '/#/revisions/controles',
    };
  }
  const idees = [];
  const reglages = (etat.perso && etat.perso.reglages) || {};
  const voeux = (Array.isArray(reglages.formations) && reglages.formations.length ? reglages.formations : Object.keys(FORMATIONS)).filter((f) => FORMATIONS[f]);
  const formation = FORMATIONS[voeux[x % Math.max(1, voeux.length)]] || FORMATIONS.ect;
  const faible = matiereAFaireRemonter(etat, auj);
  const rev = joursSansRevision(etat, maintenant);
  if (rev.serie >= 2) idees.push({ titre: `🔥 ${rev.serie} jours de révision d’affilée !`, corps: `Ne casse pas ta série ce soir${vocatif} : 25 minutes suffisent.` });
  if (rev.depuis != null && rev.depuis >= 3) idees.push({ titre: `👋 Ça fait ${rev.depuis} jours${vocatif}…`, corps: 'Une petite séance de 25 min pour reprendre le rythme ? Le plus dur, c’est de lancer le chrono.' });
  if (faible) idees.push({ titre: `💡 25 min ${de(faible.nom)} ce soir${vocatif} ?`, corps: `Ta moyenne (${nombre.format(faible.moy)}) peut vite remonter avec un peu de régularité. Lance un Pomodoro, je m’occupe du chrono ⏱️` });
  idees.push({ titre: `🎯 ${formation.charAt(0).toUpperCase()}${formation.slice(1)}, ça se prépare maintenant`, corps: `Chaque soirée de travail compte pour ton dossier Parcoursup. Un Pomodoro ce soir${vocatif} ?` });
  idees.push({ titre: `⚡ Petit défi${vocatif} ?`, corps: '25 minutes de concentration, téléphone retourné. Ensuite, pause méritée. Chiche ?' });
  idees.push({ titre: `📈 Ta soirée a l’air calme${vocatif}`, corps: `C’est le moment parfait pour avancer. Un Pomodoro maintenant, et tu te rapproches de ${formation} 💪` });
  const choix = idees[x % idees.length];
  return { ...choix, url };
}

// ---------------------------------------------------------------------
// Le planificateur (vérifie chaque minute ce qu'il y a à envoyer)
// ---------------------------------------------------------------------
class Rappels {
  constructor({ synchro, notifications, journal = console }) {
    this.synchro = synchro;
    this.notifications = notifications;
    this.journal = journal;
  }

  get etat() {
    return this.synchro.etat;
  }

  deja(cle) {
    return Boolean(this.etat.rappels && this.etat.rappels[cle]);
  }

  marquer(cle, maintenant) {
    const r = this.etat.rappels && typeof this.etat.rappels === 'object' ? this.etat.rappels : {};
    r[cle] = maintenant.toISOString();
    // On oublie les vieux rappels (plus de 10 jours).
    const limite = maintenant.getTime() - 10 * 86400000;
    for (const [k, v] of Object.entries(r)) if (Date.parse(v) < limite) delete r[k];
    this.etat.rappels = r;
    this.aSauver = true;
  }

  async envoyer(message, ttl) {
    if (!this.notifications.abonnements().length) return;
    try {
      await this.notifications.envoyer({ ...message, ttl });
      this.journal.log(`🔔 ${message.titre}`);
    } catch (e) {
      this.journal.error('Rappel non envoyé :', e.message);
    }
  }

  async verifier(maintenant = new Date()) {
    const etat = this.etat;
    if (!etat.pronote && !(etat.edt || []).length) return;
    const prefs = preferences(etat);
    this.aSauver = false;
    const envois = [];
    try {
      this.coursProchain(prefs, maintenant, envois);
      this.evenementsAgenda(prefs, maintenant, envois);
      this.resumeDuMatin(prefs, maintenant, envois);
      this.controles(prefs, maintenant, envois);
      this.boost(prefs, maintenant, envois);
    } catch (e) {
      this.journal.error('Rappels :', e.message);
    }
    if (this.aSauver) await this.synchro.sauver();
    for (const [message, ttl] of envois) await this.envoyer(message, ttl);
  }

  coursProchain(prefs, maintenant, envois) {
    const avance = Number(prefs.avance) || 0;
    if (!prefs.cours || avance <= 0) return;
    const t = maintenant.getTime();
    const cours = (this.etat.edt || []).filter((c) => (c.type === 'cours' || c.type === 'activite') && !c.annule);
    for (const c of cours) {
      const debut = Date.parse(c.debut);
      const dans = debut - t;
      if (dans <= 0 || dans > avance * 60000 + 30000) continue;
      const cle = `cours:${c.debut}`;
      if (this.deja(cle)) continue;
      this.marquer(cle, maintenant);
      // Deux heures de suite, même matière, même salle : un seul rappel.
      const suite = cours.some((p) => p !== c && Math.abs(Date.parse(p.fin) - debut) <= 15 * 60000 && cleMatiere(p.matiere) === cleMatiere(c.matiere) && (p.salle || '') === (c.salle || ''));
      if (suite) continue;
      const minutes = Math.max(1, Math.round(dans / 60000));
      envois.push([{
        titre: `${c.controle ? '📝' : '📍'} ${nomCours(c)} dans ${minutes} min${c.salle ? ` · salle ${c.salle}` : ''}`,
        corps: [
          `${heureTexte(new Date(c.debut))} – ${heureTexte(new Date(c.fin))}`,
          c.prof || null,
          c.statut || null,
          c.controle ? 'Contrôle prévu : bon courage ! 💪' : null,
        ].filter(Boolean).join(' · '),
        url: '/#/agenda',
        tag: 'prochain-cours',
      }, Math.ceil(dans / 1000) + 120]);
    }
  }

  /** Tes événements de l'agenda (révision, sport, activité…) : un rappel juste avant. */
  evenementsAgenda(prefs, maintenant, envois) {
    if (!prefs.agenda) return;
    const t = maintenant.getTime();
    const jours = [jourParis(maintenant), jourParis(new Date(t + 86400000))];
    for (const e of (this.etat.perso && this.etat.perso.evenements) || []) {
      if (!e || e.supprime || !e.debut || !e.jour) continue;
      const avance = e.rappel === undefined ? (RAPPELS_DEFAUT[e.categorie] ?? 30) : e.rappel;
      if (avance == null || !Number.isFinite(Number(avance))) continue;
      const ms = Number(avance) * 60000;
      for (const cle of jours) {
        if (!evenementTombeLe(e, cle) || (e.faits || []).includes(cle)) continue;
        const dans = dateParis(cle, e.debut).getTime() - t;
        // Trop tôt, ou plus de 5 min de retard (serveur occupé) : on ne dit rien.
        if (dans > ms + 30000 || dans < ms - 5 * 60000) continue;
        const cleRappel = `evt:${e.id}:${cle}`;
        if (this.deja(cleRappel)) continue;
        this.marquer(cleRappel, maintenant);
        envois.push([messageEvenement(e, cle, Math.round(dans / 60000)), Math.max(300, Math.ceil(dans / 1000) + 600)]);
      }
    }
  }

  resumeDuMatin(prefs, maintenant, envois) {
    if (!prefs.matin) return;
    const [h, m] = String(prefs.heureMatin || '07:00').split(':').map(Number);
    const cible = (h || 0) * 60 + (m || 0);
    const minutes = minutesParis(maintenant);
    if (minutes < cible || minutes > cible + 90) return;
    const auj = jourParis(maintenant);
    const cle = `matin:${auj}`;
    if (this.deja(cle)) return;
    this.marquer(cle, maintenant);
    const duJour = (this.etat.edt || []).filter((c) => c.type === 'cours' && jourParis(new Date(c.debut)) === auj).sort((a, b) => (a.debut < b.debut ? -1 : 1));
    const actifs = duJour.filter((c) => !c.annule);
    if (!actifs.length) return;
    const premier = actifs[0];
    if (Date.parse(premier.debut) <= maintenant.getTime()) return;
    const annules = duJour.filter((c) => c.annule);
    const controles = controlesAVenir(this.etat, maintenant).filter((c) => c.date === auj);
    const fin = new Date(Math.max(...actifs.map((c) => Date.parse(c.fin))));
    envois.push([{
      titre: `☀️ Aujourd’hui : ${heureTexte(new Date(premier.debut))} – ${heureTexte(fin)} · ${actifs.length} cours`,
      corps: [
        `1er cours : ${nomCours(premier)} à ${heureTexte(new Date(premier.debut))}${premier.salle ? `, salle ${premier.salle}` : ''}`,
        controles.length ? `📝 ${controles.map((c) => `${c.titre} ${de(nomCourt(c.matiere))}`).join(', ')}` : null,
        annules.length ? `❌ ${annules.map(nomCours).join(', ')} annulé${annules.length > 1 ? 's' : ''}` : null,
      ].filter(Boolean).join(' · '),
      url: '/#/agenda',
      tag: `matin-${auj}`,
    }, 3 * 3600]);
  }

  controles(prefs, maintenant, envois) {
    if (!prefs.controles) return;
    const minutes = minutesParis(maintenant);
    if (minutes < 18 * 60 || minutes > 21 * 60) return;
    const auj = jourParis(maintenant);
    for (const c of controlesAVenir(this.etat, maintenant)) {
      const j = ecartJours(auj, c.date);
      const jours = c.type === 'bac' ? [7, 3, 1] : [3, 1];
      if (!jours.includes(j)) continue;
      const cle = `controle:${c.date}:${cleMatiere(c.matiere)}:${j}`;
      if (this.deja(cle)) continue;
      this.marquer(cle, maintenant);
      envois.push([messageControle(this.etat, c, j), 6 * 3600]);
    }
  }

  boost(prefs, maintenant, envois) {
    if (!prefs.boost) return;
    const auj = jourParis(maintenant);
    const cle = `boost:${auj}`;
    if (this.deja(cle)) return;
    // Un rappel de contrôle part ce soir : pas besoin d'un boost en plus.
    if (prefs.controles && controlesAVenir(this.etat, maintenant).some((c) => (c.type === 'bac' ? [7, 3, 1] : [3, 1]).includes(ecartJours(auj, c.date)))) return;
    const plan = planBoost(this.etat, maintenant, prefs);
    if (!plan) return;
    const minutes = minutesParis(maintenant);
    if (minutes < plan.minute || minutes > plan.minute + 75) return;
    // Déjà révisé aujourd'hui : on ne dérange pas.
    if (joursSansRevision(this.etat, maintenant).aujourdhui) {
      this.marquer(cle, maintenant);
      return;
    }
    // Quelque chose de prévu dans les 45 minutes : on réessaie un peu plus tard.
    if (occupe(this.etat, maintenant, 45)) return;
    this.marquer(cle, maintenant);
    envois.push([messageBoost(this.etat, maintenant, plan.controleProche), 3600]);
  }

  /** Un boost tout de suite (bouton « Essayer » des réglages). */
  messageEssai(maintenant = new Date()) {
    const auj = jourParis(maintenant);
    const controleProche = controlesAVenir(this.etat, maintenant).find((c) => {
      const j = ecartJours(auj, c.date);
      return j >= 1 && j <= 4 && !preparation(this.etat, c).pret;
    });
    return { ...messageBoost(this.etat, maintenant, controleProche), tag: 'boost-essai' };
  }

  /** Après une synchro : prévient des changements d'emploi du temps. */
  async changements(ancien, nouveau, maintenant = new Date()) {
    const prefs = preferences(this.etat);
    if (!prefs.changements) return;
    const liste = changementsEdt(ancien, nouveau, maintenant).filter((ch) => {
      const cle = `edt:${ch.type}:${ch.cours.debut}:${cleMatiere(ch.cours.matiere)}:${ch.cours.salle || ''}`;
      if (this.deja(cle)) return false;
      this.marquer(cle, maintenant);
      return true;
    });
    if (!liste.length) return;
    await this.synchro.sauver();
    for (const m of messagesChangements(liste, maintenant)) await this.envoyer(m, 12 * 3600);
  }
}

module.exports = {
  Rappels, PREFERENCES_DEFAUT, preferences, controlesAVenir, preparation, changementsEdt, messagesChangements,
  messageControle, messageBoost, messageEvenement, planBoost, occupe, dateParis, minutesParis, typeControle, RAPPELS_DEFAUT,
};
