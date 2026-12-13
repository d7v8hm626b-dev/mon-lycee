// Coach Parcoursup : ton dossier (Première + Terminale), ce que tu peux viser,
// et ta place estimée dans la classe.
//
// ⚠️ Les repères viennent de sources publiques (Onisep, L’Étudiant, données Parcoursup 2025
// relayées par des médias d’orientation). Ce sont des ORDRES DE GRANDEUR, pas des seuils
// officiels : chaque formation a ses propres critères (appréciations, projet, lycée d’origine…).

import { infoMatiere } from './matieres.js';
import { bilan, moyennesParParent, periodesUtiles } from './calculs.js';

export const FORMATIONS = [
  {
    id: 'ect',
    nom: 'Prépa ECT',
    emoji: '🎓',
    desc: 'Prépa économique et commerciale réservée aux bacs STMG (2 ans, puis concours des écoles de commerce).',
    matieres: { maths: 3, droit: 3, management: 3, anglais: 2, lv2: 2, philo: 2, hg: 1 },
    seuils: { sur: 14, realiste: 12, ambitieux: 10.5 },
    reperes: [
      'Réservée aux bacheliers STMG (Onisep).',
      'Avec 12 à 14 de moyenne, la plupart des prépas ECT sont accessibles ; les plus demandées (à Paris) prennent surtout des élèves avec mention (Mister Prépa).',
      'Taux d’accès des prépas ECT les plus sélectives : 14 à 24 % (Parcoursup 2023).',
    ],
    conseil: 'Ce qui compte : la régularité, les maths, le management, le droit-éco et les deux langues. Des appréciations « sérieux, travailleur » pèsent beaucoup.',
    recherche: 'CPGE ECT',
  },
  {
    id: 'd2',
    nom: 'Prépa D2',
    emoji: '🏛️',
    desc: 'Prépa ENS éco-gestion (Paris-Saclay) : prépa + licence en même temps.',
    matieres: { maths: 3, droit: 3, management: 2, anglais: 2, philo: 2, hg: 1 },
    seuils: { sur: 17, realiste: 15.5, ambitieux: 13.5 },
    reperes: [
      'Recrute surtout des bacs généraux : seulement 2 lycées sur 17 accueillent quelques bacheliers STMG (Onisep).',
      'Très exigeante en maths.',
    ],
    conseil: 'À mettre en vœu « ambitieux » si ton dossier est excellent, en gardant la prépa ECT comme vœu principal.',
    recherche: 'CPGE D2 économie et gestion',
  },
  {
    id: 'gea',
    nom: 'BUT GEA',
    emoji: '📊',
    desc: 'Gestion des entreprises et des administrations, en IUT (3 ans).',
    matieres: { management: 3, maths: 2, droit: 2, rh: 2, anglais: 2, philo: 1 },
    seuils: { sur: 13, realiste: 11.5, ambitieux: 10 },
    reperes: [
      'Places réservées aux bacs technologiques : objectif national de 50 %.',
      'Taux d’accès médian ≈ 36 % (Parcoursup 2025).',
      'Parmi les admis 2025 : 73 % avaient 12 ou plus au bac, 27 % 14 ou plus (Thotis).',
      'Recrutement surtout local : plus de 8 admis sur 10 viennent de l’académie de l’IUT.',
    ],
    conseil: 'Le management, les maths (calculs de gestion), l’expression écrite et l’anglais sont regardés de près. Vise l’IUT de ton académie.',
    recherche: 'BUT GEA',
  },
  {
    id: 'eco',
    nom: 'Licence Éco-Gestion',
    emoji: '📈',
    desc: 'Économie et gestion à l’université (3 ans).',
    matieres: { maths: 3, droit: 2, management: 2, anglais: 2, philo: 1, hg: 1 },
    seuils: { sur: 12, realiste: 10.5, ambitieux: 9.5 },
    reperes: [
      'Plutôt accessible : taux d’accès médian ≈ 75 % (2025).',
      'Peu de bacs technologiques parmi les admis (≈ 13 %).',
      'Le niveau en maths est la première cause d’échec en 1re année.',
    ],
    conseil: 'Y entrer est faisable ; y réussir demande un bon niveau en maths. Travaille tes maths dès maintenant.',
    recherche: 'Licence Economie et gestion',
  },
  {
    id: 'aes',
    nom: 'Licence AES',
    emoji: '🏢',
    desc: 'Administration économique et sociale à l’université (3 ans).',
    matieres: { droit: 3, hg: 2, philo: 2, anglais: 2, management: 1, maths: 1 },
    seuils: { sur: 11, realiste: 10, ambitieux: 9 },
    reperes: [
      'Très accessible : taux d’accès médian ≈ 89 % (2025), sans quota.',
      'Les bacheliers STMG réussissent moins souvent en licence qu’en BUT ou en BTS : il faut de l’autonomie et de la méthode (comité éthique et scientifique de Parcoursup).',
    ],
    conseil: 'L’admission est presque sûre : prépare surtout la réussite (organisation, prise de notes, travail personnel).',
    recherche: 'Licence AES',
  },
  {
    id: 'droit',
    nom: 'Licence de Droit',
    emoji: '⚖️',
    desc: 'Droit à l’université (3 ans).',
    matieres: { philo: 3, droit: 3, hg: 2, anglais: 2, emc: 1, francais: 2 },
    seuils: { sur: 13, realiste: 11.5, ambitieux: 10 },
    reperes: [
      'Taux d’accès moyen ≈ 60 % (2025), mais ≈ 11 % à Paris 1 et Assas, où les admis ont environ 15-16 de moyenne (L’Étudiant).',
      'Parmi les admis 2025 (toutes facs) : ≈ 25 % entre 10 et 12, 36 % entre 12 et 14, 39 % à 14 ou plus (Thotis).',
    ],
    conseil: 'L’expression écrite et l’argumentation (philo, français) comptent énormément, avec le droit-éco et l’histoire-géo.',
    recherche: 'Licence Droit',
  },
];

export const NIVEAUX = {
  sur: { nom: 'Très bien placé', emoji: '🟢', couleur: 'var(--vert)', ordre: 0 },
  realiste: { nom: 'Réaliste', emoji: '✅', couleur: 'var(--vert)', ordre: 1 },
  ambitieux: { nom: 'Ambitieux mais jouable', emoji: '🟠', couleur: 'var(--orange)', ordre: 2 },
  difficile: { nom: 'Très ambitieux', emoji: '🔴', couleur: 'var(--rouge)', ordre: 3 },
};

/** Matières de Première STMG (à recopier depuis tes bulletins de l’an dernier). */
export const MATIERES_PREMIERE = [
  ['francais', 'Français'],
  ['maths', 'Mathématiques'],
  ['hg', 'Histoire-géo'],
  ['anglais', 'Anglais (LVA)'],
  ['lv2', 'LV2 (espagnol…)'],
  ['droit', 'Droit & économie'],
  ['management', 'Management'],
  ['sgn', 'Sciences de gestion & numérique'],
  ['emc', 'EMC'],
  ['eps', 'EPS'],
];

// Pour afficher une matière que tu n'as pas (encore) en Terminale.
const NOMS_CLES = { lv2: 'ESPAGNOL', hg: 'HISTOIRE-GEOGRAPHIE', sgn: 'SCIENCES DE GESTION', francais: 'FRANCAIS' };

const moyenne = (liste) => (liste.length ? liste.reduce((a, b) => a + b, 0) / liste.length : null);
const nombre = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Ce que Parcoursup voit de toi : Première (saisie) + Terminale (Pronote). */
export function dossier(pronote, reglages) {
  const periodes = periodesUtiles(pronote).filter((p) => (pronote?.moyennes?.[p.id]?.notes || []).length);
  const ids = periodes.map((p) => p.id);
  const terminale = new Map();
  for (const [parent, moy] of moyennesParParent(pronote, ids)) {
    const info = infoMatiere(parent);
    const deja = terminale.get(info.cle);
    terminale.set(info.cle, deja ? { info: deja.info, moy: (deja.moy + moy) / 2 } : { info, moy });
  }
  const generaleT = moyenne(ids.map((id) => bilan(pronote, id).generale).filter((v) => v != null));

  const saisie = reglages?.premiere || {};
  const premiere = new Map();
  for (const [cle, v] of Object.entries(saisie.matieres || {})) {
    const val = nombre(v);
    if (val == null) continue;
    const k = cle === 'sgn' ? 'management' : cle;
    premiere.set(k, premiere.has(k) ? (premiere.get(k) + val) / 2 : val);
  }
  const generaleP = nombre(saisie.generale) ?? moyenne([...premiere.values()]);
  const generale = generaleP != null && generaleT != null ? (generaleP + generaleT) / 2 : generaleT ?? generaleP;
  return {
    periodes,
    terminale,
    generaleT,
    premiere,
    generaleP,
    generale,
    eaf: { ecrit: nombre(saisie.eafEcrit), oral: nombre(saisie.eafOral) },
    avecPremiere: premiere.size > 0 || generaleP != null,
  };
}

/** Moyenne pondérée de tes matières clés pour une formation (Première et Terminale à parts égales). */
export function scoreFormation(f, d) {
  let somme = 0;
  let poids = 0;
  const detail = [];
  for (const [cle, w] of Object.entries(f.matieres)) {
    const t = d.terminale.get(cle);
    const valT = t ? t.moy : null;
    const valP = d.premiere.has(cle) ? d.premiere.get(cle) : null;
    const val = valT != null && valP != null ? (valT + valP) / 2 : valT ?? valP;
    detail.push({ cle, w, valT, valP, val, info: t ? t.info : infoMatiere(NOMS_CLES[cle] || cle) });
    if (val == null) continue;
    somme += val * w;
    poids += w;
  }
  return { score: poids ? somme / poids : null, detail: detail.sort((a, b) => b.w - a.w) };
}

/** Ton niveau pour la formation + verdict (estimation de l’appli, pas un seuil officiel). */
export function evaluerFormation(f, d) {
  const { score, detail } = scoreFormation(f, d);
  if (score == null && d.generale == null) return { f, score: null, niveau: null, verdict: null, detail };
  const niveau = score != null && d.generale != null ? 0.6 * score + 0.4 * d.generale : score ?? d.generale;
  const s = f.seuils;
  const verdict = niveau >= s.sur ? 'sur' : niveau >= s.realiste ? 'realiste' : niveau >= s.ambitieux ? 'ambitieux' : 'difficile';
  const prochain = verdict === 'difficile' ? ['ambitieux', s.ambitieux] : verdict === 'ambitieux' ? ['realiste', s.realiste] : verdict === 'realiste' ? ['sur', s.sur] : null;
  // La matière clé qui ferait le plus progresser : gros coefficient et note la plus basse.
  const levier = detail.filter((x) => x.val != null && x.w >= 2).sort((a, b) => a.val - b.val)[0] || null;
  return { f, score, niveau, verdict, detail, prochain: prochain ? { verdict: prochain[0], manque: Math.max(0.1, prochain[1] - niveau) } : null, levier };
}

// ---------------------------------------------------------------------
// Ta place dans la classe (estimation : Pronote ne donne pas le classement)
// ---------------------------------------------------------------------

// Écart moyen entre la meilleure et la moins bonne moyenne d'une classe de n élèves, en écarts-types.
const ETENDUE = [[10, 3.08], [15, 3.47], [20, 3.74], [25, 3.93], [30, 4.09], [35, 4.21], [40, 4.32], [45, 4.42]];
function etendueRelative(n) {
  if (n <= ETENDUE[0][0]) return ETENDUE[0][1];
  for (let i = 1; i < ETENDUE.length; i++) {
    const [n1, d1] = ETENDUE[i - 1];
    const [n2, d2] = ETENDUE[i];
    if (n <= n2) return d1 + ((d2 - d1) * (n - n1)) / (n2 - n1);
  }
  return ETENDUE[ETENDUE.length - 1][1];
}

/** Fonction de répartition de la loi normale. */
function phi(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

function rangDepuis(p, n) {
  return Math.min(n, Math.max(1, 1 + Math.round((1 - p) * (n - 1))));
}

export function positionClasse(pronote, periodeId, effectif = 30) {
  const n = Math.max(5, Math.min(45, Math.round(effectif) || 30));
  const d = etendueRelative(n);
  const b = bilan(pronote, periodeId);
  const matieres = [];
  for (const m of b.matieres) {
    if (m.moi == null || m.classe == null) continue;
    const info = infoMatiere(m.matiere);
    const ligne = { matiere: m.matiere, info, moi: m.moi, classe: m.classe, min: m.min, max: m.max, ecart: m.moi - m.classe };
    if (m.min != null && m.max != null && m.max - m.min > 0.5) {
      const sigma = (m.max - m.min) / d;
      ligne.sigma = sigma;
      ligne.z = (m.moi - m.classe) / sigma;
      ligne.p = m.moi >= m.max - 0.005 ? 1 : m.moi <= m.min + 0.005 ? 0 : phi(ligne.z);
      ligne.rang = m.moi >= m.max - 0.005 ? 1 : m.moi <= m.min + 0.005 ? n : rangDepuis(ligne.p, n);
    }
    matieres.push(ligne);
  }
  matieres.sort((x, y) => (y.p ?? 0.5) - (x.p ?? 0.5));
  const avecSigma = matieres.filter((m) => m.sigma != null);
  let global = null;
  if (avecSigma.length) {
    let z;
    let sigma = null;
    if (b.generale != null && b.generaleClasse != null) {
      // Une moyenne générale varie moins d'un élève à l'autre qu'une matière seule.
      sigma = 0.8 * moyenne(avecSigma.map((m) => m.sigma));
      z = (b.generale - b.generaleClasse) / sigma;
    } else z = 1.25 * moyenne(avecSigma.map((m) => m.z));
    const p = phi(z);
    global = { z, p, sigma, rang: rangDepuis(p, n), top: Math.min(99, Math.max(1, Math.round((1 - p) * 100))) };
  }
  return {
    n,
    etendue: d,
    generale: b.generale,
    generaleClasse: b.generaleClasse,
    matieres,
    devant: matieres.filter((m) => m.ecart >= 0).length,
    global,
  };
}
