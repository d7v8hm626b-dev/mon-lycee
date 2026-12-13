// Accueil : moyenne + tendance, motivation, raccourcis, ta journée, dernières notes, niveau et badges.

import { h, remplir, majuscule, cocherAnime, animationsOn, icone, fmt, signe, jourLong, jourCourt, heure, ilYa, animerNombre, classeNote, cleJour, plusJours, feuille, videEtat } from '../ui.js';
import { store } from '../store.js';
import { bilan, periodeCourante, periodesUtiles, tendance, sur20 } from '../calculs.js';
import { infoMatiere, logoMatiere, tuileEmoji } from '../matieres.js';
import { calculerXP, series, records, etatBadges, motivation } from '../gamification.js';
import { occurrencesDuJour, devoirsAVenir, basculerFait } from '../agenda-donnees.js';
import { detecterControles, joursRestants } from '../controles.js';
import { carteControle } from './revisions.js';

let periodeChoisie = null;

function prenom() {
  const nom = store.pronote?.eleve?.nom || '';
  const mot = nom.split(/\s+/).find((m) => /\p{Ll}/u.test(m));
  return mot || '';
}

export function bannieresEtat() {
  const res = [];
  const p = store.pronote;
  if (store.horsLigne) {
    res.push(h('div', { class: 'banniere info' }, icone('info'), h('div', {}, h('b', {}, 'Hors ligne. '), 'Tu vois tes dernières données connues. Tes modifications seront envoyées dès que possible.')));
  }
  if (p && !p.lie) {
    res.push(h('div', { class: 'banniere' }, icone('lien'), h('div', {},
      h('b', {}, 'Pronote n’est pas encore relié. '), 'Va dans ',
      h('a', { href: '#/reglages' }, 'Réglages → Pronote'), ' pour le relier avec un QR code.')));
  } else if (p?.synchro?.erreur) {
    const e = p.synchro.erreur;
    res.push(h('div', { class: `banniere ${e.type === 'session' ? 'erreur' : ''}` }, icone('alerte'), h('div', {},
      h('b', {}, e.type === 'session' ? 'Pronote déconnecté. ' : 'Pronote ne répond pas. '),
      e.message,
      p.synchro.derniere ? h('div', { class: 'petit texte-2', style: { marginTop: '4px' } }, `Dernière mise à jour réussie : ${ilYa(p.synchro.derniere)}.`) : null,
      e.type === 'session' ? h('div', { style: { marginTop: '8px' } }, h('a', { href: '#/reglages', class: 'gras' }, 'Relier Pronote →')) : null,
    )));
  }
  return res;
}

function carteMoyenne(i) {
  const pronote = store.pronote;
  const periodes = periodesUtiles(pronote);
  const courante = periodeCourante(pronote);
  const periode = periodes.find((p) => p.id === periodeChoisie) || courante;
  if (!periode) {
    return h('div', { class: 'carte carte-degrade heros anim', style: { '--i': i } },
      h('div', { class: 'etiquette' }, 'Moyenne générale'),
      h('div', { class: 'grosse-moyenne' }, '–'),
      h('p', { class: 'message' }, 'Dès que Pronote sera relié, ta moyenne s’affichera ici.'));
  }
  const b = bilan(pronote, periode.id);
  const t = tendance(pronote, periode.id);
  const nombre = h('span', {}, '–');
  const choixPeriode = periodes.length > 1
    ? h('button', {
      class: 'selecteur-periode',
      onclick: () => {
        const i2 = (periodes.findIndex((p) => p.id === periode.id) + 1) % periodes.length;
        periodeChoisie = periodes[i2].id;
        store.notifier();
      },
    }, `${periode.nom} ▾`)
    : h('span', { class: 'selecteur-periode' }, periode.nom);

  let pastille = null;
  if (t) {
    const nomIcone = t.delta > 0.05 ? 'hausse' : t.delta < -0.05 ? 'baisse' : 'stable';
    pastille = h('span', { class: 'tendance' }, icone(nomIcone), Math.abs(t.delta) > 0.05 ? signe(t.delta) : 'stable',
      h('span', { style: { fontWeight: '500', opacity: '0.85' } }, ` vs ${t.reference}`));
  }

  const carte = h('div', { class: 'carte carte-degrade heros anim', style: { '--i': i } },
    h('div', { class: 'ligne-flex entre' }, h('div', { class: 'etiquette' }, 'Moyenne générale'), choixPeriode),
    h('div', { class: 'grosse-moyenne' }, nombre, h('small', {}, ' /20')),
    h('div', { class: 'ligne-flex', style: { flexWrap: 'wrap', gap: '8px' } },
      pastille,
      b.generaleClasse != null ? h('span', { class: 'texte-2 petit gras' }, `Classe : ${fmt(b.generaleClasse)}`) : null,
    ),
    h('p', { class: 'message' }, motivation(pronote, store.perso, store.reglages())),
  );
  animerNombre(nombre, b.generale);
  return carte;
}

function actionsRapides(i, naviguer) {
  const aReviser = store.liste('cartes').filter((c) => (c.prochaine || '') <= cleJour()).length;
  const bouton = (emoji, fond, texte, cible, badge) => h('button', { class: 'action-rapide', onclick: () => naviguer(cible) },
    h('span', { class: 'bulle', style: { background: fond } }, emoji),
    texte,
    badge ? h('span', { class: 'compteur' }, badge) : null,
  );
  return h('div', { class: 'actions-rapides anim', style: { '--i': i } },
    bouton('🍅', 'var(--rouge-doux)', 'Pomodoro', '#/revisions/pomodoro'),
    bouton('🃏', 'var(--accent-doux)', 'Fiches', '#/revisions/fiches', aReviser || null),
    bouton('🗓️', 'var(--orange-doux)', 'Planifier', '#/agenda?ajouter=1'),
    bouton('👟', 'var(--vert-doux)', 'Sport', '#/sport?ajouter=1'),
  );
}

function carteControles(i, naviguer) {
  const proches = detecterControles(store.pronote, store.perso).filter((c) => joursRestants(c.date) <= 14);
  if (!proches.length) return null;
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '📝 Prochains contrôles'), h('a', { class: 'lien', href: '#/revisions/controles' }, proches.length > 3 ? `Tout voir (${proches.length})` : 'Préparer')),
    h('div', { class: 'pile-controles' }, proches.slice(0, 3).map((c) => carteControle(c, naviguer, { compact: true }))),
  );
}

function carteJournee(i, naviguer) {
  const auj = cleJour();
  const maintenant = new Date();
  let occurrences = occurrencesDuJour(auj);
  let titreJour = 'Aujourd’hui';
  const restants = occurrences.filter((o) => o.fin > maintenant);
  if (!restants.length) {
    const demain = cleJour(plusJours(new Date(), 1));
    const occDemain = occurrencesDuJour(demain);
    if (occDemain.length) {
      occurrences = occDemain;
      titreJour = 'Demain';
    } else occurrences = [];
  } else occurrences = restants;

  const devoirs = devoirsAVenir(3).slice(0, 4);
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, titreJour), h('a', { class: 'lien', href: '#/agenda' }, 'Agenda')),
    occurrences.length
      ? h('div', { class: 'liste' }, occurrences.slice(0, 5).map((o) => h('div', {
        class: 'ligne cliquable', onclick: () => naviguer('#/agenda'),
        style: { opacity: o.annule ? '0.5' : '1' },
      },
      o.type === 'cours' && o.info ? logoMatiere(o.info) : tuileEmoji(o.emoji, o.couleur),
      h('div', { class: 'flex-1' },
        h('div', { class: 'titre tronque', style: { textDecoration: o.annule ? 'line-through' : 'none' } }, o.titre, o.controle ? ' 📝' : ''),
        h('div', { class: 'sous tronque' }, `${heure(o.debut)} – ${heure(o.fin)}${o.sous ? ` · ${o.sous}` : ''}`, o.annule ? ` · ${o.statut || 'annulé'}` : ''),
      ))))
      : h('p', { class: 'texte-2 petit' }, 'Rien de prévu. Profites-en pour planifier une séance de révision 😉'),
    devoirs.length ? h('div', { style: { marginTop: '10px' } },
      h('div', { class: 'ligne-flex entre', style: { marginBottom: '2px' } }, h('span', { class: 'petit gras texte-2' }, 'À faire bientôt'), h('a', { class: 'lien petit', href: '#/agenda/devoirs' }, 'Tous les devoirs')),
      devoirs.map((d) => h('div', { class: 'devoir' },
        h('button', { class: `case ${d.fait ? 'cochee' : ''}`, 'aria-label': 'Marquer comme fait', onclick: (e) => { e.stopPropagation(); cocherAnime(e.currentTarget, e.currentTarget.closest('.devoir'), () => basculerFait(d), { retirer: true }); } }, icone('coche', { epaisseur: '3' })),
        h('div', { class: 'flex-1' },
          h('div', { class: 'titre gras', style: { fontSize: '14.5px' } }, d.titre, h('span', { class: 'texte-3 petit', style: { fontWeight: '500' } }, ` · pour ${d.pourLe === auj ? 'aujourd’hui' : jourCourt(d.pourLe)}`)),
          d.description ? h('div', { class: 'texte-desc petit texte-2', style: { whiteSpace: 'pre-line' } }, d.description.length > 120 ? `${d.description.slice(0, 120)}…` : d.description) : null,
        ),
      )),
    ) : null,
  );
}

export function ligneNote(n, { avecMatiere = true } = {}) {
  const info = infoMatiere(n.matiere);
  const v = sur20(n);
  const recente = Boolean(n.vueLe) && Date.now() - Date.parse(n.vueLe) < 3 * 86400000 && !estPremiereSynchro(n);
  const statut = {
    absent: 'Absent', dispense: 'Dispensé', non_note: 'Non noté', inapte: 'Inapte', non_rendu: 'Non rendu',
    absent_zero: 'Absent (0)', non_rendu_zero: 'Non rendu (0)', felicitations: 'Félicitations', erreur: '?',
  }[n.statut];
  return h('div', { class: 'ligne' },
    avecMatiere ? logoMatiere(info) : null,
    h('div', { class: 'flex-1' },
      h('div', { class: 'titre tronque' }, avecMatiere ? info.nom : (n.commentaire || 'Note'), recente ? h('span', { class: 'nouveau' }, 'nouveau') : null),
      h('div', { class: 'sous tronque' },
        [avecMatiere ? n.commentaire : null, jourCourt(n.date), n.coef !== 1 ? `coef ${fmt(n.coef)}` : null, n.moyClasse != null ? `classe ${fmt((n.moyClasse / n.sur) * 20)}` : null].filter(Boolean).join(' · ')),
    ),
    h('div', { class: `note-bulle ${classeNote(v)}` },
      statut && n.statut !== 'note' ? h('span', { style: { fontSize: '12px' } }, statut) : fmt(n.valeur),
      n.statut === 'note' && n.sur !== 20 ? h('small', {}, `/${fmt(n.sur)}`) : null,
    ),
  );
}

/** Les notes trouvées à la toute première synchro ne sont pas "nouvelles". */
function estPremiereSynchro(n) {
  const toutes = store.pronote?.notes || [];
  if (!toutes.length) return false;
  const premiere = toutes.reduce((min, x) => (x.vueLe && x.vueLe < min ? x.vueLe : min), n.vueLe);
  return Math.abs(Date.parse(n.vueLe) - Date.parse(premiere)) < 60000;
}

function carteDernieresNotes(i, naviguer) {
  const notes = [...(store.pronote?.notes || [])]
    .sort((a, b) => (a.date === b.date ? (a.vueLe < b.vueLe ? 1 : -1) : a.date < b.date ? 1 : -1))
    .slice(0, 5);
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, 'Dernières notes'), h('a', { class: 'lien', href: '#/notes' }, 'Tout voir')),
    notes.length ? h('div', { class: 'liste' }, notes.map((n) => ligneNote(n))) : h('p', { class: 'texte-2 petit' }, 'Aucune note pour l’instant.'),
  );
}

function carteNiveau(i) {
  const reglages = store.reglages();
  const { xp, niveau, depuis, pour } = calculerXP(store.pronote, store.perso, reglages);
  const ser = series(store.pronote, store.perso, reglages);
  const rec = records(store.pronote);
  const badges = etatBadges(store.pronote, store.perso, reglages);
  const obtenus = badges.filter((b) => b.obtenu);
  const barre = h('div', { style: { width: '0%' } });
  if (animationsOn()) requestAnimationFrame(() => requestAnimationFrame(() => { barre.style.width = `${(depuis / pour) * 100}%`; }));
  else barre.style.width = `${(depuis / pour) * 100}%`;
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'niveau' },
      h('div', { class: 'rond-niveau' }, h('small', {}, 'NIV.'), niveau),
      h('div', { class: 'flex-1' },
        h('div', { class: 'ligne-flex entre' }, h('b', {}, `${xp} XP`), h('span', { class: 'petit texte-2' }, `${pour - depuis} XP avant le niveau ${niveau + 1}`)),
        h('div', { class: 'barre-progres', style: { marginTop: '8px' } }, barre),
      ),
    ),
    h('div', { class: 'tuiles-stats deux' },
      tuileSerie('🔥', 'Révision', `${ser.revision} j`, 'd’affilée', ser.revision ? 'var(--orange)' : null),
      tuileSerie('⭐', 'Bonnes notes', `${ser.bonnesNotes}`, 'd’affilée (≥ 12)', ser.bonnesNotes >= 3 ? 'var(--vert)' : null),
      tuileSerie('💪', 'Sport', `${ser.sport} sem.`, 'objectif atteint', ser.sport ? 'var(--vert)' : null),
      tuileSerie('🏆', 'Record', rec.meilleureMoyenne != null ? fmt(rec.meilleureMoyenne) : '–', 'meilleure moyenne', 'var(--accent-texte)'),
    ),
    h('div', { class: 'carte-titre', style: { marginTop: '16px', marginBottom: '10px' } },
      h('h2', { style: { fontSize: '16px' } }, `Badges ${obtenus.length}/${badges.length}`),
      h('button', { class: 'lien gras', style: { color: 'var(--accent-texte)', fontSize: '14px' }, onclick: () => ouvrirBadges(badges) }, 'Tout voir'),
    ),
    h('div', { class: 'badges' }, (obtenus.length ? obtenus : badges.slice(0, 4)).slice(-8).map((b) => badge(b))),
  );
}

function tuileSerie(emoji, titre, valeur, sous, couleur) {
  return h('div', { class: 'tuile-stat' },
    h('div', { class: 'tete' }, h('span', {}, emoji), titre),
    h('div', { class: 'valeur', style: { color: couleur || 'var(--texte)' } }, valeur),
    h('div', { class: 'sous tronque' }, sous),
  );
}

function badge(b) {
  return h('div', { class: `badge ${b.obtenu ? '' : 'verrouille'}`, title: b.desc }, h('div', { class: 'medaille' }, b.emoji), b.titre);
}

function ouvrirBadges(badges) {
  feuille('Tes badges', () => h('div', {},
    h('p', { class: 'texte-2 petit', style: { marginBottom: '14px' } }, 'Débloque-les en travaillant, en faisant du sport et en progressant.'),
    h('div', { class: 'liste' }, badges.map((b) => h('div', { class: 'ligne' },
      h('div', { class: `badge ${b.obtenu ? '' : 'verrouille'}` }, h('div', { class: 'medaille', style: { width: '46px', height: '46px', fontSize: '22px' } }, b.emoji)),
      h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, b.titre, b.obtenu ? ' ✓' : ''), h('div', { class: 'sous' }, b.desc)),
    ))),
  ));
}

export function afficher(racine, { naviguer, boutonSynchro }) {
  const nom = prenom();
  remplir(racine, h('header', { class: 'entete' },
      h('div', {},
        h('h1', {}, nom ? `Salut ${nom} 👋` : 'Salut 👋'),
        h('div', { class: 'sous-titre' }, majuscule(jourLong(new Date()))),
      ),
      h('div', { class: 'ligne-flex' },
        boutonSynchro(),
        h('a', { class: 'bouton-icone', href: '#/reglages', 'aria-label': 'Réglages' }, icone('reglages')),
      ),
    ),
    ...bannieresEtat(),
    carteMoyenne(0),
    actionsRapides(1, naviguer),
    carteControles(2, naviguer),
    carteJournee(3, naviguer),
    carteDernieresNotes(4, naviguer),
    carteNiveau(5),
    store.pronote?.synchro?.derniere
      ? h('p', { class: 'centre texte-3 tres-petit' }, `Pronote mis à jour ${ilYa(store.pronote.synchro.derniere)}`)
      : null,
  );
}

export { videEtat };
