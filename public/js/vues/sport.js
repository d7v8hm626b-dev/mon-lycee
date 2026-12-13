// Sport : ta semaine en un coup d'œil, défis de la semaine, séances prévues à valider,
// carte d'activité, statistiques du mois et historique.

import { h, remplir, majuscule, heure, icone, fmt, fmtDuree, cleJour, dateDeCle, plusJours, debutSemaine, jourCourt, jourLong, jourSemaine, feuille, toast, confettis, videEtat } from '../ui.js';
import { store } from '../store.js';
import { anneau } from '../graphiques.js';
import { series, minutesSportParSemaine } from '../gamification.js';
import { occurrencesDuJour } from '../agenda-donnees.js';
import {
  TYPES_SPORT, devinerSport, defisDeLaSemaine, XP_DEFI, statsDuMois, minutesParJour, semainesPassees, seancesParSemaine, cleSemaine,
} from '../sport-donnees.js';

const INTENSITES = { facile: '😌 Facile', moyenne: '🙂 Moyenne', intense: '🥵 Intense' };
const CONSEILS = [
  '🧠 Bouger 10 minutes entre deux Pomodoros aide à rester concentré.',
  '😴 Évite le sport très intense juste avant de dormir : ton sommeil sera meilleur.',
  '💧 Pense à boire de l’eau avant, pendant et après ta séance.',
  '🚶 Une marche de 15 min avant de réviser, c’est un bon moyen de se mettre en route.',
  '📅 Bloque tes créneaux de sport dans l’Agenda : c’est plus facile de s’y tenir.',
  '🙌 Même 20 minutes, ça compte. Le plus important, c’est la régularité.',
];
let toutLHistorique = false;

const xpSeance = (duree) => Math.min(30, Math.round(duree / 5));

/** Ajoute une séance, avec les félicitations qui vont bien (objectif, défis). */
function enregistrerSeance(seance, { modifiee = null } = {}) {
  const reglages = store.reglages();
  const objectif = reglages.sport.objectifMinutes;
  const lundi = cleJour(debutSemaine());
  const defisAvant = defisDeLaSemaine(lundi, seancesParSemaine(store.perso).get(lundi) || [], objectif).filter((d) => d.fait).length;
  const avant = minutesSportParSemaine(store.perso).get(lundi) || 0;
  if (modifiee) store.modifier('seances', modifiee.id, seance);
  else store.ajouter('seances', seance);
  const apres = minutesSportParSemaine(store.perso).get(lundi) || 0;
  const defisApres = defisDeLaSemaine(lundi, seancesParSemaine(store.perso).get(lundi) || [], objectif).filter((d) => d.fait).length;
  if (avant < objectif && apres >= objectif) {
    toast('🏆 Objectif sport de la semaine atteint !', 3500);
    confettis();
  } else if (defisApres > defisAvant) {
    toast(`🎯 Défi de la semaine relevé ! +${XP_DEFI} XP`, 3500);
    confettis(50);
  } else toast(modifiee ? '✓ Séance modifiée' : `💪 Bien joué ! +${xpSeance(seance.duree)} XP`);
}

function ouvrirFormulaire(seance = null, type = null) {
  const etat = {
    type: seance?.type || type || 'course',
    duree: seance?.duree || 45,
    intensite: seance?.intensite || 'moyenne',
    date: seance?.date || cleJour(),
    note: seance?.note || '',
  };
  feuille(seance ? 'Modifier la séance' : 'Nouvelle séance', (fermer) => {
    const zone = h('div', {});
    const dessiner = () => {
      const valeurDuree = h('span', { class: 'valeur-curseur' }, fmtDuree(etat.duree));
      remplir(zone, h('div', { class: 'champ' },
          h('span', { class: 'label' }, 'Activité'),
          h('div', { class: 'grille-choix' }, Object.entries(TYPES_SPORT).map(([id, [e, nom]]) => h('button', {
            class: etat.type === id ? 'actif' : '', onclick: () => { etat.type = id; dessiner(); },
          }, h('span', { class: 'e' }, e), nom))),
        ),
        h('div', { class: 'champ' },
          h('div', { class: 'ligne-flex entre' }, h('span', { class: 'label', style: { margin: 0 } }, 'Durée'), valeurDuree),
          h('input', { type: 'range', min: '5', max: '240', step: '5', value: String(etat.duree), oninput: (ev) => { etat.duree = Number(ev.target.value); valeurDuree.textContent = fmtDuree(etat.duree); } }),
          h('div', { class: 'puces', style: { marginTop: '8px' } }, [20, 30, 45, 60, 90].map((m) => h('button', { class: `puce ${etat.duree === m ? 'active' : ''}`, onclick: () => { etat.duree = m; dessiner(); } }, fmtDuree(m)))),
        ),
        h('div', { class: 'champ' },
          h('span', { class: 'label' }, 'Intensité'),
          h('div', { class: 'segment', style: { marginBottom: 0 } }, Object.entries(INTENSITES).map(([id, nom]) => h('button', {
            class: etat.intensite === id ? 'actif' : '', onclick: () => { etat.intensite = id; dessiner(); },
          }, nom))),
        ),
        h('div', { class: 'champ' }, h('label', {}, 'Jour'), h('input', { type: 'date', value: etat.date, max: cleJour(), onchange: (ev) => { etat.date = ev.target.value; } })),
        h('div', { class: 'champ' }, h('label', {}, 'Note (facultatif)'), h('input', { type: 'text', maxlength: '120', value: etat.note, placeholder: 'Ex : 5 km en 28 min', oninput: (ev) => { etat.note = ev.target.value; } })),
        h('button', {
          class: 'bouton plein',
          onclick: () => {
            if (!etat.date) return toast('Choisis un jour');
            fermer();
            enregistrerSeance({ ...etat }, { modifiee: seance });
          },
        }, icone('coche'), seance ? 'Enregistrer' : 'Ajouter la séance'),
        seance ? h('button', { class: 'bouton danger plein', style: { marginTop: '10px' }, onclick: () => { store.supprimer('seances', seance.id); fermer(); toast('🗑️ Séance supprimée'); } }, icone('poubelle'), 'Supprimer') : null,
      );
    };
    dessiner();
    return zone;
  });
}

// ---------------------------------------------------------------------
// Cartes
// ---------------------------------------------------------------------
function carteSemaine(i) {
  const reglages = store.reglages();
  const objectif = reglages.sport.objectifMinutes;
  const lundi = debutSemaine();
  const minutesSemaine = minutesSportParSemaine(store.perso).get(cleJour(lundi)) || 0;
  const parJour = minutesParJour(store.perso);
  const seances = store.liste('seances');
  const ser = series(store.pronote, store.perso, reglages);
  const atteint = minutesSemaine >= objectif;
  const auj = cleJour();
  const jours = Array.from({ length: 7 }, (_, k) => {
    const d = plusJours(lundi, k);
    const cle = cleJour(d);
    const duJour = seances.filter((s) => s.date === cle);
    const principal = duJour.sort((a, b) => (b.duree || 0) - (a.duree || 0))[0];
    return h('div', { class: `jour-sport ${parJour.get(cle) ? 'actif' : ''} ${cle === auj ? 'aujourdhui' : ''} ${cle > auj ? 'futur' : ''}` },
      h('span', { class: 'nom' }, jourSemaine(d).slice(0, 1).toUpperCase()),
      h('span', { class: 'rond' }, principal ? (TYPES_SPORT[principal.type] || TYPES_SPORT.autre)[0] : ''),
    );
  });
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'ligne-flex', style: { gap: '16px' } },
      anneau({
        valeur: minutesSemaine, max: objectif, taille: 118, epaisseur: 12, couleur: atteint ? 'var(--vert)' : 'url(#degrade-jauge)',
        contenu: h('div', {}, h('div', { style: { fontSize: '23px', fontWeight: '850', letterSpacing: '-0.03em' } }, fmtDuree(minutesSemaine)), h('div', { class: 'tres-petit texte-3' }, `sur ${fmtDuree(objectif)}`)),
      }),
      h('div', { class: 'flex-1' },
        h('h3', { style: { fontSize: '17px', fontWeight: '750' } }, 'Cette semaine'),
        h('div', { class: 'gras petit', style: { marginTop: '4px', color: atteint ? 'var(--vert)' : 'var(--texte-2)' } },
          atteint ? 'Objectif atteint 🏆' : `Encore ${fmtDuree(objectif - minutesSemaine)} pour ton objectif`),
        h('div', { class: 'serie', style: { marginTop: '10px' } }, h('span', {}, '🔥'), ser.sport ? `${ser.sport} semaine${ser.sport > 1 ? 's' : ''} d’affilée` : 'Lance ta série !'),
      ),
    ),
    h('div', { class: 'semaine-sport' }, jours),
    h('div', { class: 'reglage-objectif', style: { marginTop: '12px' } },
      h('span', { class: 'petit texte-2' }, 'Objectif par semaine'),
      h('button', { 'aria-label': 'Moins', onclick: () => store.changerReglages({ sport: { objectifMinutes: Math.max(30, objectif - 30) } }) }, '−'),
      h('span', { class: 'val' }, fmtDuree(objectif)),
      h('button', { 'aria-label': 'Plus', onclick: () => store.changerReglages({ sport: { objectifMinutes: Math.min(900, objectif + 30) } }) }, '+'),
    ),
  );
}

function carteAjout(i) {
  const derniere = store.liste('seances').sort((a, b) => (a.date === b.date ? (b.cree || 0) - (a.cree || 0) : a.date < b.date ? 1 : -1))[0];
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, 'Ajouter une séance'), h('button', { class: 'lien gras', style: { color: 'var(--accent-texte)', fontSize: '14px' }, onclick: () => ouvrirFormulaire() }, 'Détaillée')),
    derniere ? h('button', {
      class: 'refaire',
      onclick: () => enregistrerSeance({ type: derniere.type, duree: derniere.duree, intensite: derniere.intensite || 'moyenne', date: cleJour(), note: '' }),
    },
    h('span', { class: 'e' }, (TYPES_SPORT[derniere.type] || TYPES_SPORT.autre)[0]),
    h('div', { class: 'flex-1' }, h('div', { class: 'gras' }, '⚡ Refaire la même aujourd’hui'), h('div', { class: 'petit texte-2' }, `${(TYPES_SPORT[derniere.type] || TYPES_SPORT.autre)[1]} · ${fmtDuree(derniere.duree)} · en un geste`)),
    icone('plus')) : null,
    h('div', { class: 'defilement-sports pas-de-glisse' }, Object.entries(TYPES_SPORT).map(([id, [e, nom]]) => h('button', { class: 'puce-sport', onclick: () => ouvrirFormulaire(null, id) }, h('span', { class: 'e' }, e), nom))),
  );
}

function carteDefis(i) {
  const objectif = store.reglages().sport.objectifMinutes;
  const lundi = cleJour(debutSemaine());
  const defis = defisDeLaSemaine(lundi, seancesParSemaine(store.perso).get(lundi) || [], objectif);
  const faits = defis.filter((d) => d.fait).length;
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🎯 Défis de la semaine'), h('span', { class: 'petit gras', style: { color: faits === defis.length ? 'var(--vert)' : 'var(--texte-2)' } }, `${faits}/${defis.length}`)),
    defis.map((d) => {
      const barre = h('div', { style: { width: '0%', background: d.fait ? 'var(--vert)' : undefined } });
      requestAnimationFrame(() => requestAnimationFrame(() => { barre.style.width = `${Math.round(d.part * 100)}%`; }));
      return h('div', { class: `defi ${d.fait ? 'fait' : ''}` },
        h('span', { class: 'emoji' }, d.fait ? '✅' : d.emoji),
        h('div', { class: 'flex-1' },
          h('div', { class: 'ligne-flex entre' },
            h('span', { class: 'gras petit' }, d.titre),
            h('span', { class: 'tres-petit gras texte-2' }, d.unite === 'min' ? `${fmtDuree(Math.min(d.valeur, d.cible))} / ${fmtDuree(d.cible)}` : `${Math.min(d.valeur, d.cible)}/${d.cible}`),
          ),
          h('div', { class: 'barre-progres', style: { marginTop: '6px', height: '7px' } }, barre),
        ),
      );
    }),
    h('p', { class: 'tres-petit texte-3', style: { margin: '8px 2px 0' } }, `+${XP_DEFI} XP par défi relevé. Les défis changent chaque lundi.`),
  );
}

function cartePrevues(i) {
  const maintenant = new Date();
  const aValider = [];
  const prevues = [];
  for (let k = -2; k < 7; k++) {
    const cle = cleJour(plusJours(maintenant, k));
    for (const o of occurrencesDuJour(cle)) {
      if (o.type !== 'perso' || o.categorie !== 'sport' || o.fait) continue;
      if (o.fin <= maintenant) aValider.push(o);
      else prevues.push(o);
    }
  }
  if (!aValider.length && !prevues.length) {
    return h('div', { class: 'carte anim', style: { '--i': i } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '🗓️ Tes prochaines séances')),
      h('p', { class: 'petit texte-2' }, 'Aucune séance prévue. Ajoute-en une dans l’agenda (type « Sport ») : tu pourras la valider ici en un geste.'),
      h('a', { class: 'bouton petit secondaire', href: '#/agenda?ajouter=1', style: { width: '100%' } }, '➕ Prévoir une séance'),
    );
  }
  const valider = (o) => {
    const e = o.evenement;
    const duree = Math.max(5, Math.round((o.fin - o.debut) / 60000));
    store.modifier('evenements', e.id, { faits: [...(e.faits || []), o.cle] });
    enregistrerSeance({ type: devinerSport(`${o.titre} ${e.lieu || ''}`), titre: o.titre, duree, intensite: 'moyenne', date: o.cle, note: '' });
  };
  const ligne = (o, passe) => h('div', { class: 'ligne' },
    h('div', { class: 'icone-matiere', style: { '--couleur': o.couleur } }, (TYPES_SPORT[devinerSport(o.titre)] || TYPES_SPORT.autre)[0]),
    h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, o.titre), h('div', { class: 'sous' }, `${majuscule(jourLong(o.debut))} · ${heure(o.debut)} – ${heure(o.fin)}`)),
    passe ? h('button', { class: 'bouton petit', onclick: () => valider(o) }, '✓ Fait') : null,
  );
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🗓️ Tes séances de l’agenda'), h('a', { class: 'lien', href: '#/agenda' }, 'Agenda')),
    aValider.length ? h('div', {}, h('div', { class: 'petit gras', style: { color: 'var(--orange)', margin: '0 0 2px' } }, 'Tu l’as fait ? Valide pour gagner tes XP'), aValider.slice(-3).map((o) => ligne(o, true))) : null,
    prevues.length ? h('div', { style: { marginTop: aValider.length ? '10px' : 0 } }, aValider.length ? h('div', { class: 'petit gras texte-2' }, 'À venir') : null, prevues.slice(0, 3).map((o) => ligne(o, false))) : null,
  );
}

function carteActivite(i) {
  const parJour = minutesParJour(store.perso);
  const semaines = semainesPassees(12);
  const auj = cleJour();
  const niveau = (m) => (!m ? 0 : m < 30 ? 1 : m < 60 ? 2 : 3);
  const st = statsDuMois(store.perso);
  const tuile = (emoji, titre, valeur, sous) => h('div', { class: 'tuile-stat' },
    h('div', { class: 'tete' }, h('span', {}, emoji), titre),
    h('div', { class: 'valeur' }, valeur),
    h('div', { class: 'sous tronque' }, sous));
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '📈 Ton activité')),
    h('div', { class: 'carte-activite', 'aria-label': 'Carte des 12 dernières semaines' },
      semaines.map((lundi) => h('div', { class: 'colonne' }, Array.from({ length: 7 }, (_, k) => {
        const cle = cleJour(plusJours(lundi, k));
        const m = parJour.get(cle) || 0;
        return h('i', { class: `n${niveau(m)} ${cle === auj ? 'auj' : ''} ${cle > auj ? 'futur' : ''}`, title: `${jourCourt(cle)} : ${m ? fmtDuree(m) : 'repos'}` });
      }))),
    ),
    h('div', { class: 'legende-jauge tres-petit texte-3', style: { justifyContent: 'space-between' } },
      h('span', {}, `${jourCourt(semaines[0])} → aujourd’hui`),
      h('span', {}, 'moins ', h('i', { class: 'case-legende n1' }), h('i', { class: 'case-legende n2' }), h('i', { class: 'case-legende n3' }), ' plus'),
    ),
    h('div', { class: 'tuiles-stats' },
      tuile('🗓️', 'Ce mois-ci', fmtDuree(st.minutes), `${st.seances} séance${st.seances > 1 ? 's' : ''}`),
      tuile('❤️', 'Préféré', st.prefere ? TYPES_SPORT[st.prefere]?.[0] || '✨' : '–', st.prefere ? (TYPES_SPORT[st.prefere] || TYPES_SPORT.autre)[1] : 'ce mois-ci'),
      tuile('🏅', 'Record', st.record ? fmtDuree(st.record.duree) : '–', st.record ? (TYPES_SPORT[st.record.type] || TYPES_SPORT.autre)[1] : 'plus longue séance'),
    ),
  );
}

function carteHistorique(i) {
  const seances = store.liste('seances').sort((a, b) => (a.date === b.date ? (b.cree || 0) - (a.cree || 0) : a.date < b.date ? 1 : -1));
  if (!seances.length) {
    return h('div', { class: 'carte anim', style: { '--i': i } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Historique')),
      videEtat('👟', 'Aucune séance pour l’instant', 'Ajoute ta première séance : même 20 minutes de marche, ça compte !'));
  }
  const groupes = new Map();
  for (const s of seances) {
    const k = cleSemaine(s.date);
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(s);
  }
  const lundi = cleJour(debutSemaine());
  const liste = [...groupes].slice(0, toutLHistorique ? 52 : 3);
  return h('div', { class: 'carte anim', style: { '--i': i } },
    h('div', { class: 'carte-titre' }, h('h2', {}, 'Historique')),
    liste.map(([k, ss]) => h('div', { class: 'groupe-semaine' },
      h('div', { class: 'ligne-flex entre tete-semaine' },
        h('span', { class: 'gras petit' }, k === lundi ? 'Cette semaine' : `Semaine du ${jourCourt(k)}`),
        h('span', { class: 'petit texte-2' }, `${fmtDuree(ss.reduce((a, s) => a + (s.duree || 0), 0))} · ${ss.length} séance${ss.length > 1 ? 's' : ''}`),
      ),
      ss.map((s) => {
        const [e, nom] = TYPES_SPORT[s.type] || TYPES_SPORT.autre;
        return h('div', { class: 'ligne cliquable', onclick: () => ouvrirFormulaire(s) },
          h('div', { class: 'icone-matiere', style: { '--couleur': 'var(--vert)' } }, e),
          h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, s.titre || nom), h('div', { class: 'sous' }, [majuscule(jourSemaine(dateDeCle(s.date))), jourCourt(s.date), INTENSITES[s.intensite], s.note].filter(Boolean).join(' · '))),
          h('b', {}, fmtDuree(s.duree)),
        );
      }),
    )),
    groupes.size > 3 ? h('button', { class: 'bouton petit fantome', style: { width: '100%' }, onclick: () => { toutLHistorique = !toutLHistorique; store.notifier(); } }, toutLHistorique ? 'Voir moins' : `Voir tout l’historique (${groupes.size} semaines)`) : null,
  );
}

export function afficher(racine, { requete, changement }) {
  if (changement && requete.get('ajouter') === '1') {
    history.replaceState(null, '', '#/sport');
    setTimeout(() => ouvrirFormulaire(), 50);
  }
  const conseil = CONSEILS[Math.floor(Date.now() / 86400000) % CONSEILS.length];
  remplir(racine, h('header', { class: 'entete' },
      h('div', {}, h('h1', {}, 'Sport'), h('div', { class: 'sous-titre' }, 'Bouger aide aussi à mieux réviser')),
      h('button', { class: 'bouton-icone', 'aria-label': 'Ajouter une séance', onclick: () => ouvrirFormulaire() }, icone('plus')),
    ),
    carteSemaine(0),
    carteAjout(1),
    carteDefis(2),
    cartePrevues(3),
    carteActivite(4),
    carteHistorique(5),
    h('p', { class: 'centre texte-2 petit', style: { margin: '4px 12px 0' } }, conseil),
  );
}

export { fmt, TYPES_SPORT };
