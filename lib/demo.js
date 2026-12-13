'use strict';
// Faux Pronote pour tester l'appli sans compte (lancer avec DEMO=1).
// Il imite exactement les fonctions de pawnote utilisées par lib/pronote.js.

const TabLocation = { Grades: 198, Assignments: 88, Timetable: 16, Gradebook: 13 };
const GradeKind = { Error: -1, Grade: 0, Absent: 1, Exempted: 2, NotGraded: 3, Unfit: 4, Unreturned: 5, AbsentZero: 6, UnreturnedZero: 7, Congratulations: 8 };

const MATIERES = [
  { nom: 'PHILOSOPHIE', niveau: 12.6, couleur: '#8E7CC3' },
  { nom: 'MATHEMATIQUES', niveau: 17.4, couleur: '#3C78D8' },
  { nom: 'RESS.HUM.COMMUNICAT.', niveau: 12, couleur: '#E69138' },
  { nom: 'HISTOIRE-GEOGRAPHIE', niveau: 11, couleur: '#6AA84F' },
  { nom: 'DROIT ET ECONOMIE', niveau: 11.6, couleur: '#CC0000' },
  { nom: 'ANGLAIS LV1 > Ecrit', niveau: 8.8, couleur: '#45818E' },
  { nom: 'MSGN', niveau: 11.8, couleur: '#BF9000' },
  { nom: 'ENS. MORAL & CIVIQUE', niveau: 16.4, couleur: '#A64D79' },
  { nom: 'ESPAGNOL LV2 > ECRIT', niveau: 9.4, couleur: '#F1C232' },
  { nom: 'ANGLAIS LV1 > Oral', niveau: 12.9, couleur: '#45818E' },
  { nom: 'ESPAGNOL LV2 > ORAL', niveau: 15.6, couleur: '#F1C232' },
  { nom: 'ED.PHYSIQUE & SPORT.', niveau: 14.6, couleur: '#674EA7' },
];

const COMMENTAIRES = ['DS', 'Interrogation', 'Devoir maison', 'Contrôle', 'Évaluation', 'Exposé', 'QCM', 'Bac blanc'];

function aleatoire(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
}

function demi(x) {
  return Math.round(Math.max(0, Math.min(20, x)) * 2) / 2;
}

function anneeScolaire(maintenant = new Date()) {
  const annee = maintenant.getMonth() >= 7 ? maintenant.getFullYear() : maintenant.getFullYear() - 1;
  return [
    { id: 'P1', name: 'Trimestre 1', kind: 1, startDate: new Date(annee, 8, 1), endDate: new Date(annee, 10, 30) },
    { id: 'P2', name: 'Trimestre 2', kind: 1, startDate: new Date(annee, 11, 1), endDate: new Date(annee + 1, 2, 13) },
    { id: 'P3', name: 'Trimestre 3', kind: 1, startDate: new Date(annee + 1, 2, 14), endDate: new Date(annee + 1, 6, 4) },
  ];
}

let compteurConnexions = 0;

function nouvelleSession(session) {
  const periodes = anneeScolaire();
  session.userResource = {
    name: 'MARTIN Camille',
    className: 'T-STMG2',
    establishmentName: 'LYCÉE DE DÉMONSTRATION',
    tabs: new Map([[TabLocation.Grades, { periods: periodes }], [TabLocation.Gradebook, { periods: periodes }]]),
  };
  session.user = { resources: [session.userResource] };
}

function infosConnexion() {
  compteurConnexions += 1;
  return {
    url: 'https://demo.index-education.net/pronote',
    kind: 6,
    username: 'demo',
    token: `jeton-demo-${compteurConnexions}-${Date.now()}`,
    navigatorIdentifier: 'demo',
  };
}

function genererNotes(periode) {
  const r = aleatoire(Number(periode.id.slice(1)) * 7919 + periode.startDate.getFullYear());
  const aujourdHui = new Date();
  const fin = periode.endDate < aujourdHui ? periode.endDate : aujourdHui;
  const duree = fin - periode.startDate;
  const notes = [];
  if (duree <= 0) return notes;
  let n = 0;
  for (const m of MATIERES) {
    const combien = periode.endDate < aujourdHui ? 3 + Math.floor(r() * 3) : Math.floor(r() * 2.2);
    for (let i = 0; i < combien; i++) {
      const date = new Date(periode.startDate.getTime() + r() * duree);
      date.setHours(0, 0, 0, 0);
      const sur = r() < 0.15 ? 10 : 20;
      const sur20 = demi(m.niveau + gauss(r) * 2.3);
      const points = sur === 20 ? sur20 : Math.round((sur20 / 2) * 2) / 2;
      const absent = r() < 0.03;
      const moyClasse = demi(m.niveau - 1 + gauss(r) * 1.4);
      notes.push({
        id: `${periode.id}-${n++}`,
        value: absent ? { kind: GradeKind.Absent, points: NaN } : { kind: GradeKind.Grade, points },
        outOf: { kind: 0, points: sur },
        date,
        subject: { id: m.nom, name: m.nom, inGroups: false },
        average: { kind: 0, points: sur === 20 ? moyClasse : moyClasse / 2 },
        max: { kind: 0, points: sur === 20 ? Math.min(20, moyClasse + 6) : Math.min(10, (moyClasse + 6) / 2) },
        min: { kind: 0, points: sur === 20 ? Math.max(0, moyClasse - 7) : Math.max(0, (moyClasse - 7) / 2) },
        coefficient: r() < 0.3 ? 2 : 1,
        comment: COMMENTAIRES[Math.floor(r() * COMMENTAIRES.length)],
        isBonus: false,
        isOptional: false,
        isOutOf20: sur !== 20,
      });
    }
  }
  // Notes "toutes fraîches" ajoutées à chaque connexion (pour tester les notifications).
  if (process.env.DEMO_NOUVELLE === '1' && periode.startDate <= aujourdHui && aujourdHui <= periode.endDate) {
    for (let k = 1; k < compteurConnexions; k++) {
      const m = MATIERES[(k * 5) % MATIERES.length];
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      notes.push({
        id: `nouvelle-${k}`,
        value: { kind: 0, points: demi(m.niveau + 1.5) },
        outOf: { kind: 0, points: 20 },
        date: d,
        subject: { id: m.nom, name: m.nom, inGroups: false },
        average: { kind: 0, points: 11.2 },
        coefficient: 1,
        comment: `Évaluation surprise ${k}`,
        isBonus: false,
        isOptional: false,
        isOutOf20: false,
      });
    }
  }
  return notes;
}

function moyenneMatiere(notes) {
  let num = 0;
  let den = 0;
  for (const g of notes) {
    if (g.value.kind !== 0) continue;
    const sur = g.outOf.points;
    const n = g.isOutOf20 ? (g.value.points / sur) * 20 : g.value.points;
    const b = g.isOutOf20 ? 20 : sur;
    num += n * g.coefficient;
    den += b * g.coefficient;
  }
  return den ? Math.round((num / den) * 20 * 100) / 100 : null;
}

async function gradesOverview(session, periode) {
  const grades = genererNotes(periode);
  const parMatiere = new Map();
  for (const g of grades) {
    if (!parMatiere.has(g.subject.name)) parMatiere.set(g.subject.name, []);
    parMatiere.get(g.subject.name).push(g);
  }
  const subjectsAverages = [];
  const parParent = new Map();
  for (const m of MATIERES) {
    const liste = parMatiere.get(m.nom);
    if (!liste) continue;
    const moy = moyenneMatiere(liste);
    const classe = Math.round((m.niveau - 0.9) * 100) / 100;
    subjectsAverages.push({
      subject: { id: m.nom, name: m.nom, inGroups: false },
      student: moy == null ? undefined : { kind: 0, points: moy },
      class_average: { kind: 0, points: classe },
      max: { kind: 0, points: Math.min(20, classe + 5.5) },
      min: { kind: 0, points: Math.max(0, classe - 6) },
      outOf: { kind: 0, points: 20 },
      backgroundColor: m.couleur,
    });
    if (moy != null) {
      const parent = m.nom.split('>')[0].trim();
      if (!parParent.has(parent)) parParent.set(parent, []);
      parParent.get(parent).push(moy);
    }
  }
  const moyParents = [...parParent.values()].map((l) => l.reduce((a, b) => a + b, 0) / l.length);
  const generale = moyParents.length ? Math.round((moyParents.reduce((a, b) => a + b, 0) / moyParents.length) * 100) / 100 : NaN;
  return {
    grades,
    subjectsAverages,
    overallAverage: { kind: 0, points: generale },
    classAverage: { kind: 0, points: 11.4 },
  };
}

const SEMAINE = [
  [[8, 10, 'MATHEMATIQUES', 'B204'], [10, 12, 'DROIT ET ECONOMIE', 'A101'], [13, 15, 'MSGN', 'C12'], [15, 16, 'ANGLAIS LV1', 'B110']],
  [[8, 9, 'HISTOIRE-GEOGRAPHIE', 'A203'], [9, 11, 'PHILOSOPHIE', 'A105'], [11, 12, 'ESPAGNOL LV2', 'B112'], [14, 16, 'ED.PHYSIQUE & SPORT.', 'Gymnase']],
  [[8, 10, 'RESS.HUM.COMMUNICAT.', 'C14'], [10, 12, 'MATHEMATIQUES', 'B204']],
  [[8, 10, 'DROIT ET ECONOMIE', 'A101'], [10, 11, 'ANGLAIS LV1', 'B110'], [13, 15, 'MSGN', 'C12'], [15, 16, 'ENS. MORAL & CIVIQUE', 'A203']],
  [[8, 10, 'PHILOSOPHIE', 'A105'], [10, 11, 'ESPAGNOL LV2', 'B112'], [11, 12, 'HISTOIRE-GEOGRAPHIE', 'A203'], [13, 15, 'RESS.HUM.COMMUNICAT.', 'C14']],
];

// DEMO_CHANGEMENT=1 : demain, le 1er cours est annulé et le 2e change de salle.
function changement(date) {
  if (!process.env.DEMO_CHANGEMENT) return null;
  const demain = new Date();
  demain.setDate(demain.getDate() + 1);
  if (date.toDateString() !== demain.toDateString()) return null;
  const cours = (SEMAINE[(demain.getDay() + 6) % 7] || []).map((c) => c[0]);
  if (date.getHours() === cours[0]) return 'annule';
  if (date.getHours() === cours[1]) return 'salle';
  return null;
}

async function timetableFromIntervals(session, debut, fin = debut) {
  const classes = [];
  const jour = new Date(debut);
  jour.setHours(0, 0, 0, 0);
  let n = 0;
  while (jour <= fin) {
    const indice = (jour.getDay() + 6) % 7;
    for (const [h1, h2, matiere, salle] of SEMAINE[indice] || []) {
      const startDate = new Date(jour);
      startDate.setHours(h1, 0, 0, 0);
      const endDate = new Date(jour);
      endDate.setHours(h2, 0, 0, 0);
      n += 1;
      classes.push({
        is: 'lesson',
        id: `cours-${jour.toISOString().slice(0, 10)}-${h1}`,
        startDate,
        endDate,
        subject: { id: matiere, name: matiere },
        classrooms: [changement(startDate) === 'salle' ? 'B204' : salle],
        teacherNames: ['M. DUPONT'],
        canceled: n % 17 === 0 || (changement(startDate) === 'annule'),
        status: n % 17 === 0 || changement(startDate) === 'annule' ? 'Prof. absent' : undefined,
        test: n % 11 === 0,
        exempted: false,
        backgroundColor: (MATIERES.find((m) => m.nom.startsWith(matiere)) || {}).couleur,
      });
    }
    jour.setDate(jour.getDate() + 1);
  }
  return { classes, absences: {}, withCanceledClasses: true };
}

function parseTimetable() {}

// Bulletin : publié seulement pour les trimestres terminés.
const APPRECIATIONS = {
  PHILOSOPHIE: 'Des idées intéressantes, mais l’argumentation doit être plus construite.',
  MATHEMATIQUES: 'Excellent trimestre, travail sérieux et régulier. Continuez ainsi !',
  'RESS.HUM.COMMUNICAT.': 'Bon investissement à l’oral, l’écrit reste à approfondir.',
  'HISTOIRE-GEOGRAPHIE': 'Résultats corrects. Il faut apprendre les leçons plus régulièrement.',
  'DROIT ET ECONOMIE': 'Ensemble satisfaisant. Attention à la méthodologie du cas pratique.',
  ANGLAIS: 'Trimestre difficile à l’écrit. Il faut travailler le vocabulaire chaque semaine.',
  MSGN: 'Élève sérieux et volontaire, bon trimestre.',
  ESPAGNOL: 'Très bonne participation orale, des progrès à faire à l’écrit.',
};
async function gradebook(session, periode) {
  if (periode.endDate > new Date()) {
    const e = new Error('Bulletin non publié');
    e.name = 'UnavailableGradebookError';
    throw e;
  }
  const apercu = await gradesOverview(session, periode);
  return {
    overallAssessments: [
      { name: 'Appréciation générale', value: 'Bon trimestre dans l’ensemble. Camille est sérieuse et participe. Les langues doivent progresser pour un dossier plus équilibré.' },
      { name: 'Mention', value: 'Encouragements' },
    ],
    subjects: apercu.subjectsAverages.map((m) => ({
      subject: m.subject,
      subjectGroup: '',
      coef: 1,
      averages: { student: m.student ? m.student.points : NaN, classOverall: m.class_average.points, max: m.max.points, min: m.min.points },
      assessments: [APPRECIATIONS[Object.keys(APPRECIATIONS).find((k) => m.subject.name.startsWith(k))] || 'Trimestre correct.'],
      teachers: [['M. DUPONT']],
    })),
    url: 'https://demo.index-education.net/bulletin.pdf',
  };
}

async function assignmentsFromIntervals() {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  const dans = (j) => new Date(base.getTime() + j * 86400000);
  return [
    { id: 'd1', subject: { name: 'MATHEMATIQUES' }, description: '<p>Exercices 12 à 15 page 84</p>', deadline: dans(1), done: false, backgroundColor: '#3C78D8' },
    { id: 'd2', subject: { name: 'ANGLAIS LV1' }, description: '<p>Apprendre le vocabulaire de l’unité 4<br>Préparer l’oral</p>', deadline: dans(2), done: false, backgroundColor: '#45818E' },
    { id: 'd3', subject: { name: 'DROIT ET ECONOMIE' }, description: 'Fiche de révision : le contrat de travail', deadline: dans(4), done: true, backgroundColor: '#CC0000' },
    { id: 'd4', subject: { name: 'PHILOSOPHIE' }, description: 'Lire le texte de Rousseau et répondre aux questions', deadline: dans(6), done: false, backgroundColor: '#8E7CC3' },
    { id: 'd5', subject: { name: 'DROIT ET ECONOMIE' }, description: '<p>Contrôle : chapitres 3 et 4 (le contrat, la responsabilité)</p>', deadline: dans(3), done: false, backgroundColor: '#CC0000' },
    { id: 'd6', subject: { name: 'MSGN' }, description: 'Bac blanc de management (4 h) : revoir tout le programme', deadline: dans(9), done: false, backgroundColor: '#BF9000' },
    { id: 'd7', subject: { name: 'HISTOIRE-GEOGRAPHIE' }, description: 'Faire la correction du contrôle', deadline: dans(2), done: false, backgroundColor: '#6AA84F' },
  ];
}

module.exports = {
  TabLocation,
  GradeKind,
  createSessionHandle: () => ({}),
  async loginToken(session) {
    nouvelleSession(session);
    return infosConnexion();
  },
  async loginQrCode(session, { pin }) {
    if (String(pin) === '0000') {
      const e = new Error('Unable to resolve the challenge');
      e.name = 'BadCredentialsError';
      throw e;
    }
    nouvelleSession(session);
    return infosConnexion();
  },
  gradesOverview,
  timetableFromIntervals,
  parseTimetable,
  assignmentsFromIntervals,
  gradebook,
};
