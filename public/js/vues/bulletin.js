// Onglet Notes → Bulletins : ce qui va bien, ce qu'il faut améliorer, et ton plan pour la suite.

import { h, fmt, classeNote } from '../ui.js';
import { store } from '../store.js';
import { logoMatiere } from '../matieres.js';
import { analyserBulletin, periodesBulletin, THEMES_A_AMELIORER } from '../bulletin.js';
import { ouvrirFormulaire } from './agenda.js';

let periodeChoisie = null;
let ouvertes = new Set();
const NOMS_POSITIFS = { serieux: 'sérieux', travail: 'travail', participation: 'participation', progres: 'progrès', resultats: 'bons résultats', attitude: 'attitude', autonomie: 'autonomie' };

const STATUTS = {
  fort: ['⭐ Point fort', 'var(--vert)'],
  ok: ['👍 Correct', 'var(--texte-2)'],
  surveiller: ['👀 À surveiller', 'var(--orange)'],
  remonter: ['🎯 À remonter', 'var(--rouge)'],
};

function liste(elements, classe) {
  return h('div', { class: `liste-analyse ${classe}` }, elements.map((x) => h('div', { class: 'point-analyse' }, h('span', { class: 'emoji' }, x.emoji), h('span', {}, x.texte))));
}

export function vueBulletins(naviguer) {
  const pronote = store.pronote;
  const { periodes, defaut } = periodesBulletin(pronote);
  if (!defaut) {
    return h('div', { class: 'carte' }, h('div', { class: 'vide' }, h('div', { class: 'emoji' }, '📄'), h('h3', {}, 'Pas encore de bulletin'), h('p', { class: 'petit' }, 'L’analyse apparaîtra dès qu’il y aura des notes sur Pronote.')));
  }
  if (!periodes.some((p) => p.id === periodeChoisie)) periodeChoisie = defaut.id;
  const a = analyserBulletin(pronote, periodeChoisie);

  const puces = periodes.length > 1 ? h('div', { class: 'puces', style: { marginBottom: '12px' } }, periodes.map((p) => h('button', {
    class: `puce ${p.id === periodeChoisie ? 'active' : ''}`, onclick: () => { periodeChoisie = p.id; ouvertes = new Set(); store.notifier(); },
  }, p.nom))) : null;

  const entete = h('div', { class: 'carte carte-degrade anim bulletin-heros' },
    h('div', { class: 'etiquette' }, `📄 Bulletin · ${a.periode.nom}`),
    h('div', { class: 'ligne-flex', style: { alignItems: 'flex-end', gap: '12px', flexWrap: 'wrap' } },
      h('div', { class: 'grosse-moyenne' }, a.generale != null ? fmt(a.generale) : '–', h('small', {}, ' /20')),
      a.mention ? h('span', { class: 'mention-bulletin' }, `${a.mention.bon ? '🏅' : '⚠️'} ${a.mention.nom}`) : null,
    ),
    h('div', { class: 'petit', style: { opacity: '0.92' } },
      [a.generaleClasse != null ? `Classe ${fmt(a.generaleClasse)}` : null, a.generaleAvant != null && a.precedente ? `${a.precedente.nom} : ${fmt(a.generaleAvant)}` : null].filter(Boolean).join(' · ')),
    a.appreciations.filter((x) => !/mention/i.test(x.nom || '')).map((x) => h('div', { class: 'appreciation-heros' }, h('div', { class: 'tres-petit', style: { opacity: '0.85', fontWeight: '700' } }, x.nom), h('div', {}, `« ${x.texte} »`))),
  );

  const banniere = a.publie ? null : h('div', { class: 'banniere info anim' }, h('span', { style: { fontSize: '20px' } }, '⏳'), h('div', {},
    h('b', {}, 'Bulletin officiel pas encore sur Pronote. '),
    'L’analyse se base sur tes moyennes. Les appréciations de tes profs s’ajouteront toutes seules dès qu’il sera publié, et tu recevras une notification.'));

  const plan = h('div', { class: 'carte anim', style: { '--i': 3 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, `🎯 Ton plan pour la suite`)),
    a.plan.map((x) => h('div', { class: 'point-analyse plan' },
      h('span', { class: 'emoji' }, x.emoji),
      h('div', { class: 'flex-1' }, h('div', {}, x.texte),
        x.action === 'planifier' ? h('button', {
          class: 'bouton petit secondaire', style: { marginTop: '8px' },
          onclick: () => ouvrirFormulaire({ categorie: 'revision', matiere: x.matiere, titre: 'Révision' }),
        }, '🗓️ Planifier dans mon agenda') : null),
    )),
  );

  const matieres = h('div', { class: 'carte anim', style: { '--i': 4 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, 'Matière par matière')),
    h('div', { class: 'liste' }, a.matieres.map((m) => {
      const [statut, couleur] = STATUTS[m.statut];
      const ouverte = ouvertes.has(m.matiere);
      return h('div', { class: 'matiere-bulletin' },
        h('button', { class: 'ligne', style: { width: '100%', textAlign: 'left' }, onclick: () => { if (ouverte) ouvertes.delete(m.matiere); else ouvertes.add(m.matiere); store.notifier(); } },
          logoMatiere(m.info),
          h('div', { class: 'flex-1', style: { minWidth: 0 } },
            h('div', { class: 'titre tronque' }, m.info.nom),
            h('div', { class: 'sous' }, h('span', { style: { color: couleur, fontWeight: '700' } }, statut),
              m.classe != null ? ` · classe ${fmt(m.classe, 1)}` : '',
              m.delta != null ? h('span', { style: { color: m.delta >= 0 ? 'var(--vert)' : 'var(--rouge)', fontWeight: '700' } }, ` · ${m.delta >= 0 ? '▲' : '▼'} ${fmt(Math.abs(m.delta), 1)}`) : ''),
          ),
          m.moi != null ? h('div', { class: `note-bulle ${classeNote(m.moi)}` }, fmt(m.moi, 1)) : null,
        ),
        ouverte || m.appreciations.length ? h('div', { class: 'detail-matiere-bulletin' },
          m.appreciations.length ? h('div', { class: 'appreciation-prof' }, `« ${m.appreciations.join(' ')} »`, m.profs.length ? h('span', { class: 'tres-petit texte-3' }, ` — ${m.profs.join(', ')}`) : null)
            : h('div', { class: 'petit texte-3' }, 'Pas d’appréciation pour cette matière.'),
          m.themes.negatifs.length || m.themes.positifs.length ? h('div', { class: 'matieres-cles', style: { marginTop: '6px' } },
            m.themes.positifs.map((id) => h('span', { class: 'etiquette-mini theme-bon' }, `✓ ${NOMS_POSITIFS[id] || id}`)),
            m.themes.negatifs.map((id) => { const th = THEMES_A_AMELIORER.find((t) => t.id === id); return h('span', { class: 'etiquette-mini theme-mauvais' }, `${th ? th.emoji : '!'} ${th ? th.nom : id}`); }),
          ) : null,
        ) : null,
      );
    })),
  );

  return h('div', {},
    puces,
    entete,
    banniere,
    h('div', { class: 'carte anim', style: { '--i': 1 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '✅ Ce qui va bien')),
      a.forces.length ? liste(a.forces, 'bien') : h('p', { class: 'petit texte-2' }, 'Pas encore assez d’éléments pour le dire. Ça viendra avec les prochaines notes !')),
    h('div', { class: 'carte anim', style: { '--i': 2 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '⚠️ Ce qu’il faut améliorer')),
      a.ameliorer.length ? liste(a.ameliorer, 'mieux') : h('p', { class: 'petit texte-2' }, 'Rien d’inquiétant ce trimestre. Continue comme ça 💪')),
    plan,
    matieres,
    h('p', { class: 'centre texte-3 tres-petit', style: { marginTop: '6px' } }, 'Analyse faite par l’appli elle-même (sans IA) à partir de tes moyennes, de la classe, du trimestre d’avant et des mots de tes profs. Elle marche toute l’année, sans abonnement.'),
  );
  void naviguer;
}
