// Coach Parcoursup : ton dossier, ce que tu peux viser, quoi remonter en priorité,
// ta place estimée dans la classe et ce que disent tes profs.

import { h, fmt, feuille, toast, classeNote, confettis } from '../ui.js';
import { store } from '../store.js';
import { FORMATIONS, NIVEAUX, MATIERES_PREMIERE, dossier, evaluerFormation, positionClasse } from '../parcoursup.js';
import { bilan, periodeCourante, noteNecessaire } from '../calculs.js';
import { infoMatiere, logoMatiere } from '../matieres.js';

let ouverte = null;
const ADRESSE_PARCOURSUP = 'https://dossierappel.parcoursup.fr/Candidat/carte';

const abrege = (nom) => String(nom || '').replace(/trimestre\s*/i, 'T').replace(/semestre\s*/i, 'S');
const effectif = () => store.reglages().classe?.effectif ?? 30;
const rangTexte = (r) => (r === 1 ? '1er' : `${r}e`);

function tuile(emoji, titre, valeur, sous, couleur, action) {
  return h(action ? 'button' : 'div', { class: `tuile-stat ${action ? 'cliquable' : ''}`, onclick: action || null },
    h('div', { class: 'tete' }, h('span', {}, emoji), titre),
    h('div', { class: 'valeur', style: { color: couleur || 'var(--texte)' } }, valeur),
    h('div', { class: 'sous tronque' }, sous),
  );
}

// ---------------------------------------------------------------------
// 📁 Ton dossier
// ---------------------------------------------------------------------
function carteDossier(d, i) {
  const pronote = store.pronote;
  const p = periodeCourante(pronote);
  const pos = p ? positionClasse(pronote, p.id, effectif()) : null;
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '📁 Ton dossier Parcoursup')),
    h('p', { class: 'petit texte-2', style: { margin: '-4px 0 10px' } }, 'Les formations voient tes bulletins de Première ET de Terminale, avec les appréciations de tes profs.'),
    h('div', { class: 'tuiles-stats deux' },
      tuile('1️⃣', 'Première', d.generaleP != null ? fmt(d.generaleP, 1) : '+', d.avecPremiere ? 'bulletins de l’an dernier' : 'touche pour ajouter', d.generaleP != null ? null : 'var(--accent-texte)', ouvrirPremiere),
      tuile('🎓', 'Terminale', d.generaleT != null ? fmt(d.generaleT, 1) : '–', d.periodes.length ? d.periodes.map((x) => abrege(x.nom)).join(' + ') : 'pas encore de notes'),
    ),
    d.generale != null ? h('div', { class: 'ligne-dossier' },
      h('span', {}, 'Moyenne de ton dossier'),
      h('b', { class: classeNote(d.generale) === 'faible' ? 'rouge' : '' }, `≈ ${fmt(d.generale, 1)}`),
    ) : null,
    h('p', { class: 'tres-petit texte-3', style: { margin: '4px 2px 0' } }, d.avecPremiere ? 'Première et Terminale comptent à parts égales dans ce calcul.' : 'Calculée sur la Terminale seulement : ajoute ta Première pour être plus juste.'),
    d.eaf.ecrit != null || d.eaf.oral != null ? h('p', { class: 'petit texte-2', style: { margin: '8px 2px 0' } }, `📖 Bac de français : ${[d.eaf.ecrit != null ? `écrit ${fmt(d.eaf.ecrit, 1)}` : null, d.eaf.oral != null ? `oral ${fmt(d.eaf.oral, 1)}` : null].filter(Boolean).join(' · ')}`) : null,
    pos && pos.global ? h('button', { class: 'ligne-classe', onclick: () => ouvrirClasse(p.id) },
      h('span', { style: { fontSize: '20px' } }, '👥'),
      h('div', { class: 'flex-1' },
        h('div', { class: 'gras' }, `Dans ta classe : ≈ ${rangTexte(pos.global.rang)} sur ${pos.n}`),
        h('div', { class: 'petit texte-2' }, `${abrege(p.nom)} · devant la moyenne de la classe dans ${pos.devant} matière${pos.devant > 1 ? 's' : ''} sur ${pos.matieres.length}`),
      ),
      h('span', { class: 'lien gras' }, 'Détail'),
    ) : null,
    h('button', { class: `bouton ${d.avecPremiere ? 'secondaire' : 'plein'} petit`, style: { marginTop: '12px', width: '100%' }, onclick: ouvrirPremiere },
      d.avecPremiere ? '✏️ Modifier mes notes de Première' : '➕ Ajouter mes moyennes de Première'),
  );
}

// ---------------------------------------------------------------------
// 🧭 Ce que tu peux viser
// ---------------------------------------------------------------------
function jauge(e) {
  const bas = 8;
  const haut = 18;
  const pct = (v) => `${((Math.max(bas, Math.min(haut, v)) - bas) / (haut - bas)) * 100}%`;
  const s = e.f.seuils;
  return h('div', { class: 'jauge-formation', 'aria-hidden': 'true' },
    h('div', { class: 'zone ambitieux', style: { left: pct(s.ambitieux), width: `calc(${pct(s.realiste)} - ${pct(s.ambitieux)})` } }),
    h('div', { class: 'zone realiste', style: { left: pct(s.realiste), width: `calc(${pct(s.sur)} - ${pct(s.realiste)})` } }),
    h('div', { class: 'zone sur', style: { left: pct(s.sur), right: '0' } }),
    e.niveau != null ? h('div', { class: 'curseur', style: { left: pct(e.niveau), '--couleur': NIVEAUX[e.verdict].couleur } }) : null,
  );
}

function detailFormation(e) {
  const f = e.f;
  return h('div', { class: 'formation-detail' },
    h('p', { class: 'petit texte-2' }, f.desc),
    e.niveau != null ? h('p', { class: 'petit' }, 'Ton niveau pour cette formation : ', h('b', {}, `≈ ${fmt(e.niveau, 1)}`), ' (tes matières clés comptent plus que les autres).') : null,
    e.prochain
      ? h('div', { class: 'conseil-cle' }, `🎯 Pour passer à « ${NIVEAUX[e.prochain.verdict].nom} » : environ +${fmt(e.prochain.manque, 1)} pt sur tes matières clés.`,
        e.levier ? h('span', {}, ' Le plus efficace : ', h('b', {}, e.levier.info.nomParent), ` (${fmt(e.levier.val, 1)}).`) : null)
      : h('div', { class: 'conseil-cle' }, '🎉 Ton dossier est au niveau. Garde ce rythme jusqu’au bac !'),
    h('div', { class: 'matieres-cles' }, e.detail.map((x) => h('span', { class: 'etiquette-mini' },
      h('span', { class: 'pastille', style: { '--couleur': x.info.couleur, width: '8px', height: '8px' } }),
      ` ${x.info.court} `,
      x.val != null ? h('b', { class: x.val >= f.seuils.realiste ? 'vert' : x.val < f.seuils.ambitieux ? 'rouge' : 'orange' }, fmt(x.val, 1)) : h('span', { class: 'texte-3' }, '–'),
      x.w >= 3 ? ' ★' : '',
    ))),
    h('div', { class: 'petit gras', style: { margin: '12px 0 4px' } }, '📊 Repères publics (indicatifs)'),
    h('ul', { class: 'reperes' }, f.reperes.map((r) => h('li', {}, r))),
    h('p', { class: 'petit', style: { margin: '8px 0 10px' } }, '💡 ', f.conseil),
    h('a', { class: 'bouton petit secondaire', href: ADRESSE_PARCOURSUP, target: '_blank', rel: 'noopener', style: { width: '100%' } }, `🔎 Chiffres exacts sur Parcoursup (cherche « ${f.recherche} »)`),
  );
}

function carteViser(evals, i) {
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🧭 Ce que tu peux viser')),
    h('p', { class: 'petit texte-2', style: { margin: '-4px 0 8px' } }, 'Du plus accessible au plus ambitieux pour toi. Touche une formation pour voir pourquoi et quoi travailler.'),
    h('div', { class: 'liste-formations' }, evals.map((e) => {
      const niv = NIVEAUX[e.verdict];
      const estOuverte = ouverte === e.f.id;
      return h('div', { class: `formation-ligne ${estOuverte ? 'ouverte' : ''}` },
        h('button', {
          class: 'formation-tete',
          'aria-expanded': String(estOuverte),
          onclick: () => { ouverte = estOuverte ? null : e.f.id; store.notifier(); },
        },
        h('span', { class: 'formation-emoji' }, e.f.emoji),
        h('div', { class: 'flex-1', style: { minWidth: 0 } },
          h('div', { class: 'ligne-flex entre', style: { gap: '8px' } },
            h('span', { class: 'gras' }, e.f.nom),
            niv ? h('span', { class: 'verdict', style: { '--couleur': niv.couleur } }, `${niv.emoji} ${niv.nom}`) : h('span', { class: 'texte-3 petit' }, 'pas assez de notes'),
          ),
          jauge(e),
        )),
        estOuverte ? detailFormation(e) : null,
      );
    })),
    h('div', { class: 'legende-jauge tres-petit texte-3' },
      h('span', {}, h('i', { class: 'puce-legende ambitieux' }), 'ambitieux'),
      h('span', {}, h('i', { class: 'puce-legende realiste' }), 'réaliste'),
      h('span', {}, h('i', { class: 'puce-legende sur' }), 'très bien placé'),
      h('span', {}, '│ = toi'),
    ),
  );
}

// ---------------------------------------------------------------------
// 🚀 À remonter en priorité (avec la note à viser au prochain contrôle)
// ---------------------------------------------------------------------
function cartePriorites(d, evals, i, naviguer) {
  const pronote = store.pronote;
  const p = periodeCourante(pronote);
  const b = p ? bilan(pronote, p.id) : null;
  const scores = new Map();
  for (const e of evals) {
    if (!e.verdict || e.verdict === 'sur') continue;
    const cible = e.f.seuils[e.prochain.verdict];
    for (const x of e.detail) {
      if (x.valT == null) continue;
      const manque = Math.max(0, cible - x.val);
      if (!manque) continue;
      const s = scores.get(x.cle) || { cle: x.cle, info: x.info, moy: x.valT, score: 0, formations: [] };
      s.score += x.w * manque * (['droit', 'management'].includes(x.cle) ? 1.3 : 1);
      s.formations.push(e.f.nom);
      scores.set(x.cle, s);
    }
  }
  const priorites = [...scores.values()].sort((a, b2) => b2.score - a.score).slice(0, 3);
  const action = (s) => {
    if (!b) return null;
    const sous = b.matieres.filter((m) => m.moi != null && infoMatiere(m.matiere).cle === s.cle).sort((x, y) => x.moi - y.moi)[0];
    if (!sous) return null;
    const r = noteNecessaire(pronote, p.id, sous.matiere, sous.moi + 0.5, 1, 'matiere');
    if (r.impossible || r.note == null || r.deja) return null;
    return `Vise ${fmt(r.note, 1)} au prochain contrôle (coef 1) : +0,5 pt en ${infoMatiere(sous.matiere).court}`;
  };
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🚀 À remonter en priorité'), h('button', { class: 'lien gras', style: { color: 'var(--accent-texte)', fontSize: '14px' }, onclick: () => naviguer('#/notes/simulateur') }, 'Simuler')),
    priorites.length
      ? h('div', { class: 'liste' }, priorites.map((s, k) => {
        const a = action(s);
        return h('div', { class: 'ligne', style: { alignItems: 'flex-start' } },
          logoMatiere(s.info),
          h('div', { class: 'flex-1' },
            h('div', { class: 'titre' }, `${k + 1}. ${s.info.nomParent}`, ['droit', 'management'].includes(s.cle) ? h('span', { class: 'etiquette-mini', style: { marginLeft: '6px' } }, 'spécialité') : null),
            h('div', { class: 'sous' }, `Compte pour ${s.formations.slice(0, 3).join(', ')}${s.formations.length > 3 ? '…' : ''}`),
            a ? h('div', { class: 'petit gras', style: { color: 'var(--accent-texte)', marginTop: '3px' } }, `👉 ${a}`) : null,
          ),
          h('div', { class: `note-bulle ${classeNote(s.moy)}` }, fmt(s.moy, 1)),
        );
      }))
      : h('p', { class: 'texte-2 petit' }, d.generaleT == null ? 'Il faut quelques notes pour savoir quoi remonter.' : 'Tes matières clés sont au niveau de tous tes vœux. Bravo 🎉'),
  );
}

// ---------------------------------------------------------------------
// 🗣️ Ce que disent tes profs (bulletins Pronote)
// ---------------------------------------------------------------------
function carteProfs(i) {
  const bulletins = (store.pronote?.bulletins?.periodes || []).filter((x) => (x.appreciations || []).length || (x.matieres || []).some((m) => (m.appreciations || []).length));
  if (!bulletins.length) return null;
  const dernier = bulletins[bulletins.length - 1];
  const parMatiere = (dernier.matieres || []).filter((m) => (m.appreciations || []).length);
  const ligneMatiere = (m) => h('div', { class: 'ligne', style: { alignItems: 'flex-start' } },
    logoMatiere(m.matiere, 'petit'),
    h('div', { class: 'flex-1' },
      h('div', { class: 'gras petit' }, infoMatiere(m.matiere).nom, m.moi != null ? h('span', { class: 'texte-3', style: { fontWeight: '500' } }, ` · ${fmt(m.moi, 1)}`) : null),
      h('div', { class: 'petit texte-2', style: { whiteSpace: 'pre-line' } }, m.appreciations.join('\n')),
    ));
  const liste = h('div', { class: 'liste' }, parMatiere.slice(0, 3).map(ligneMatiere));
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🗣️ Ce que disent tes profs'), h('span', { class: 'petit texte-3' }, `Bulletin ${abrege(dernier.nom)}`)),
    (dernier.appreciations || []).map((a) => h('div', { class: 'appreciation-generale' }, h('div', { class: 'tres-petit texte-3 gras' }, a.nom), h('div', {}, a.texte))),
    parMatiere.length ? liste : null,
    parMatiere.length > 3 ? h('button', {
      class: 'bouton petit fantome',
      style: { width: '100%', marginTop: '4px' },
      onclick: (ev) => { ev.currentTarget.remove(); liste.replaceChildren(...parMatiere.map(ligneMatiere)); },
    }, `Voir les ${parMatiere.length} appréciations`) : null,
    h('p', { class: 'tres-petit texte-3', style: { marginTop: '8px' } }, 'Les formations lisent ces appréciations dans ton dossier Parcoursup : « sérieux », « régulier », « participe » comptent vraiment.'),
    h('a', { class: 'bouton petit secondaire', href: '#/notes/bulletins', style: { width: '100%', marginTop: '8px' } }, '📄 Voir l’analyse complète du bulletin'),
  );
}

// ---------------------------------------------------------------------
// 👥 Ta place dans la classe (feuille)
// ---------------------------------------------------------------------
function barreClasse(m) {
  const pct = (v) => `${Math.max(0, Math.min(100, (v / 20) * 100))}%`;
  return h('div', { class: 'barre-classe' },
    m.min != null && m.max != null ? h('div', { class: 'etendue', style: { left: pct(m.min), width: `${Math.max(0, ((m.max - m.min) / 20) * 100)}%` } }) : null,
    h('div', { class: 'repere-classe', style: { left: pct(m.classe) } }),
    h('div', { class: `point-moi ${m.ecart >= 0 ? 'devant' : 'derriere'}`, style: { left: pct(m.moi) } }),
  );
}

/** « Tu te bases sur quoi ? » : le calcul, étape par étape, avec tes propres chiffres. */
function explicationClasse(pos) {
  const ex = pos.matieres.filter((m) => m.sigma != null).sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart))[0];
  const g = pos.global;
  const etape = (num, ...contenu) => h('li', {}, h('b', {}, `${num}. `), ...contenu);
  return h('details', { class: 'explication-classe', open: true },
    h('summary', { class: 'gras' }, '🤔 Comment l’appli devine ta place ?'),
    h('p', { class: 'petit' }, 'Pronote ne donne pas ton rang (sauf si ton lycée l’écrit sur le bulletin : dans ce cas, c’est lui qui a raison). L’appli l’estime avec ce que Pronote donne pour chaque matière : ', h('b', {}, 'ta moyenne, la moyenne de la classe, la meilleure et la moins bonne moyenne'), '.'),
    ex ? h('ol', { class: 'etapes' },
      etape(1, `Exemple en ${ex.info.nom} : toi ${fmt(ex.moi, 1)}, classe ${fmt(ex.classe, 1)}, de ${fmt(ex.min, 1)} (le moins bon) à ${fmt(ex.max, 1)} (le meilleur).`),
      etape(2, `Dans une classe de ${pos.n} élèves, l’écart entre le meilleur et le moins bon vaut en général environ ${fmt(pos.etendue, 1)} « écarts habituels ». Ici : (${fmt(ex.max, 1)} − ${fmt(ex.min, 1)}) ÷ ${fmt(pos.etendue, 1)} ≈ `, h('b', {}, `${fmt(ex.sigma, 1)} point${ex.sigma >= 2 ? 's' : ''}`), '.'),
      etape(3, `Tu es à ${fmt(Math.abs(ex.ecart), 1)} point${Math.abs(ex.ecart) >= 2 ? 's' : ''} ${ex.ecart >= 0 ? 'au-dessus' : 'en dessous'} de la moyenne, soit ${fmt(Math.abs(ex.z), 1)} écart${Math.abs(ex.z) >= 2 ? 's' : ''} habituel${Math.abs(ex.z) >= 2 ? 's' : ''}. Si les notes sont réparties « en cloche » (beaucoup d’élèves au milieu, peu aux extrêmes), ça veut dire que tu es devant `, h('b', {}, `≈ ${Math.round(ex.p * 100)} % de la classe`), ` → ≈ ${rangTexte(ex.rang)} sur ${pos.n}.`),
      g && g.sigma ? etape(4, `Pour la place générale, même calcul avec ta moyenne générale (${fmt(pos.generale, 2)}) et celle de la classe (${fmt(pos.generaleClasse, 2)}). Une moyenne générale varie un peu moins d’un élève à l’autre qu’une seule matière : l’appli prend ≈ ${fmt(g.sigma, 1)} point${g.sigma >= 2 ? 's' : ''} d’écart habituel → devant ≈ ${Math.round(g.p * 100)} % → `, h('b', {}, `≈ ${rangTexte(g.rang)} sur ${pos.n}`), '.') : null,
    ) : null,
    h('p', { class: 'tres-petit texte-3' }, `⚠️ Limites : l’appli ne connaît pas les notes des autres élèves. Si un élève a une moyenne très basse ou très haute, ou si ta classe ne fait pas ${pos.n} élèves (règle le nombre plus haut), l’estimation peut se tromper de quelques places.`),
  );
}

export function ouvrirClasse(periodeId) {
  feuille('👥 Ta place dans la classe', () => {
    const zone = h('div', {});
    const dessiner = () => {
      const pronote = store.pronote;
      const periode = (pronote?.periodes || []).find((x) => x.id === periodeId);
      const pos = positionClasse(pronote, periodeId, effectif());
      const g = pos.global;
      zone.replaceChildren(
        h('div', { class: 'carte-degrade classe-heros' },
          h('div', { class: 'etiquette' }, `${periode ? periode.nom : ''} · estimation`),
          h('div', { class: 'grosse-moyenne' }, g ? `≈ ${rangTexte(g.rang)}` : '–', h('small', {}, ` / ${pos.n}`)),
          g ? h('div', { class: 'petit gras' }, g.top <= 50 ? `Dans les ${g.top} % les meilleurs de ta classe` : `Dans la 2e moitié de la classe (top ${g.top} %)`) : null,
          pos.generale != null && pos.generaleClasse != null ? h('div', { class: 'petit', style: { opacity: '0.9', marginTop: '4px' } }, `Ta moyenne ${fmt(pos.generale)} · classe ${fmt(pos.generaleClasse)}`) : null,
        ),
        h('p', { class: 'petit', style: { margin: '12px 2px' } }, `Tu es au-dessus de la moyenne de la classe dans `, h('b', {}, `${pos.devant} matière${pos.devant > 1 ? 's' : ''} sur ${pos.matieres.length}`), '.'),
        h('div', { class: 'reglage-objectif', style: { margin: '0 2px 12px' } },
          h('span', { class: 'petit texte-2' }, 'Élèves dans ta classe'),
          h('button', { 'aria-label': 'Moins d’élèves', onclick: () => { store.changerReglages({ classe: { effectif: Math.max(10, effectif() - 1) } }); dessiner(); } }, '−'),
          h('span', { class: 'val' }, String(pos.n)),
          h('button', { 'aria-label': 'Plus d’élèves', onclick: () => { store.changerReglages({ classe: { effectif: Math.min(45, effectif() + 1) } }); dessiner(); } }, '+'),
        ),
        h('div', { class: 'liste' }, pos.matieres.map((m) => h('div', { class: 'ligne-classe-matiere' },
          h('div', { class: 'ligne-flex', style: { gap: '10px' } },
            logoMatiere(m.info, 'petit'),
            h('div', { class: 'flex-1 gras petit tronque' }, m.info.nom),
            m.rang ? h('span', { class: 'petit gras', style: { color: m.ecart >= 0 ? 'var(--vert)' : 'var(--orange)' } }, m.rang === 1 ? '🏆 1er' : `≈ ${rangTexte(m.rang)}`) : null,
          ),
          barreClasse(m),
          h('div', { class: 'tres-petit texte-3 ligne-flex entre' },
            h('span', {}, `toi ${fmt(m.moi, 1)}${m.p != null ? ` · devant ≈ ${Math.round(m.p * 100)} % de la classe` : ''}`),
            h('span', {}, `classe ${fmt(m.classe, 1)}${m.min != null ? ` · de ${fmt(m.min, 1)} à ${fmt(m.max, 1)}` : ''}`),
          ),
        ))),
        h('div', { class: 'legende-jauge tres-petit texte-3', style: { marginTop: '10px' } },
          h('span', {}, h('i', { class: 'puce-legende etendue' }), 'de la plus basse à la plus haute moyenne'),
          h('span', {}, '│ moyenne de la classe'),
          h('span', {}, '● toi'),
        ),
        explicationClasse(pos),
      );
    };
    dessiner();
    return zone;
  });
}

// ---------------------------------------------------------------------
// 1️⃣ Saisie des moyennes de Première (feuille)
// ---------------------------------------------------------------------
function lireNote(texte) {
  const v = parseFloat(String(texte || '').replace(',', '.'));
  return Number.isFinite(v) && v >= 0 && v <= 20 ? Math.round(v * 100) / 100 : null;
}

export function ouvrirPremiere() {
  feuille('1️⃣ Mes moyennes de Première', (fermer) => {
    const p = store.reglages().premiere || {};
    const valeurs = { ...(p.matieres || {}) };
    const autres = { generale: p.generale ?? null, eafEcrit: p.eafEcrit ?? null, eafOral: p.eafOral ?? null };
    const champ = (libelle, valeur, surChangement) => h('label', { class: 'champ-note' },
      h('span', {}, libelle),
      h('input', {
        type: 'text', inputmode: 'decimal', placeholder: '–', value: valeur != null ? String(valeur).replace('.', ',') : '',
        oninput: (e) => surChangement(lireNote(e.target.value)),
      }),
    );
    return h('div', {},
      h('p', { class: 'petit texte-2', style: { marginBottom: '12px' } }, 'Recopie les moyennes de l’année (ou du dernier trimestre) de tes bulletins de Première : sur Pronote, ou sur tes bulletins papier/PDF. Laisse vide ce que tu n’as pas.'),
      h('div', { class: 'grille-notes' }, MATIERES_PREMIERE.map(([cle, nom]) => champ(nom, valeurs[cle], (v) => { valeurs[cle] = v; }))),
      h('div', { class: 'petit gras', style: { margin: '14px 0 6px' } }, 'Moyenne générale de Première'),
      h('div', { class: 'grille-notes' }, champ('Si elle est sur ton bulletin', autres.generale, (v) => { autres.generale = v; })),
      h('div', { class: 'petit gras', style: { margin: '14px 0 6px' } }, '📖 Bac de français (épreuves anticipées)'),
      h('div', { class: 'grille-notes' },
        champ('Écrit', autres.eafEcrit, (v) => { autres.eafEcrit = v; }),
        champ('Oral', autres.eafOral, (v) => { autres.eafOral = v; }),
      ),
      h('button', {
        class: 'bouton plein',
        style: { marginTop: '16px', width: '100%' },
        onclick: () => {
          const matieres = Object.fromEntries(MATIERES_PREMIERE.map(([cle]) => [cle, valeurs[cle] ?? null]));
          const premierAjout = !(store.reglages().premiere?.matieres && Object.values(store.reglages().premiere.matieres).some((v) => v != null));
          store.changerReglages({ premiere: { matieres, ...autres } });
          fermer();
          toast('✅ Moyennes de Première enregistrées : le coach en tient compte.', 3500);
          if (premierAjout && Object.values(matieres).some((v) => v != null)) confettis(40);
        },
      }, 'Enregistrer'),
    );
  });
}

// ---------------------------------------------------------------------
export function vueCoach(naviguer) {
  const pronote = store.pronote;
  const d = dossier(pronote, store.reglages());
  const evals = FORMATIONS.map((f) => evaluerFormation(f, d)).sort((a, b) => {
    const oa = a.verdict ? NIVEAUX[a.verdict].ordre : 9;
    const ob = b.verdict ? NIVEAUX[b.verdict].ordre : 9;
    return oa - ob || (b.niveau ?? 0) - (a.niveau ?? 0);
  });
  return h('div', {},
    h('div', { class: 'banniere info anim' }, h('span', { style: { fontSize: '22px' } }, '🎯'), h('div', {},
      h('b', {}, 'Ton coach Parcoursup. '),
      'Il compare ton dossier à des repères publics (Onisep, Parcoursup 2025). Ce sont des ordres de grandeur, pas des seuils officiels : les formations regardent aussi tes appréciations, ta régularité et ta lettre de motivation.')),
    carteDossier(d, 0),
    carteViser(evals, 1),
    cartePriorites(d, evals, 2, naviguer),
    carteProfs(3),
    h('p', { class: 'centre texte-3 tres-petit', style: { marginTop: '6px' } }, 'Sources des repères : Onisep, L’Étudiant, Mister Prépa, Thotis (données Parcoursup 2023-2025). Vérifie toujours sur la fiche Parcoursup de chaque formation.'),
  );
}

export { FORMATIONS };
