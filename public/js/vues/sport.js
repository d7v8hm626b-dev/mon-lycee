// Sport : séances, objectif de la semaine, séries et historique.

import { h, remplir, majuscule, heure, icone, fmt, fmtDuree, cleJour, plusJours, debutSemaine, jourCourt, jourLong, feuille, toast, confettis, videEtat } from '../ui.js';
import { store } from '../store.js';
import { anneau, barres } from '../graphiques.js';
import { series, minutesSportParSemaine } from '../gamification.js';
import { occurrencesDuJour } from '../agenda-donnees.js';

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
const INTENSITES = { facile: '😌 Facile', moyenne: '🙂 Moyenne', intense: '🥵 Intense' };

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
            const objectif = store.reglages().sport.objectifMinutes;
            const avant = minutesSportParSemaine(store.perso).get(cleJour(debutSemaine())) || 0;
            if (seance) store.modifier('seances', seance.id, { ...etat });
            else store.ajouter('seances', { ...etat });
            const apres = minutesSportParSemaine(store.perso).get(cleJour(debutSemaine())) || 0;
            fermer();
            if (avant < objectif && apres >= objectif) {
              toast('🏆 Objectif sport de la semaine atteint !', 3500);
              confettis();
            } else toast(seance ? '✓ Séance modifiée' : `💪 Bien joué ! +${Math.min(30, Math.round(etat.duree / 5))} XP`);
          },
        }, icone('coche'), seance ? 'Enregistrer' : 'Ajouter la séance'),
        seance ? h('button', { class: 'bouton danger plein', style: { marginTop: '10px' }, onclick: () => { store.supprimer('seances', seance.id); fermer(); toast('🗑️ Séance supprimée'); } }, icone('poubelle'), 'Supprimer') : null,
      );
    };
    dessiner();
    return zone;
  });
}

export function afficher(racine, { requete, changement, naviguer }) {
  if (changement && requete.get('ajouter') === '1') {
    history.replaceState(null, '', '#/sport');
    setTimeout(() => ouvrirFormulaire(), 50);
  }
  const reglages = store.reglages();
  const objectif = reglages.sport.objectifMinutes;
  const seances = store.liste('seances').sort((a, b) => (a.date === b.date ? b.cree - a.cree : a.date < b.date ? 1 : -1));
  const parSemaine = minutesSportParSemaine(store.perso);
  const lundi = debutSemaine();
  const minutesSemaine = parSemaine.get(cleJour(lundi)) || 0;
  const seancesSemaine = seances.filter((s) => s.date >= cleJour(lundi)).length;
  const ser = series(store.pronote, store.perso, reglages);

  const semaines = Array.from({ length: 8 }, (_, i) => {
    const d = plusJours(lundi, -7 * (7 - i));
    return { libelle: i === 7 ? 'cette s.' : jourCourt(d).replace('.', ''), valeur: parSemaine.get(cleJour(d)) || 0, couleur: (parSemaine.get(cleJour(d)) || 0) >= objectif ? 'var(--vert)' : 'var(--accent)' };
  });

  // Séances prévues dans l'agenda (catégorie sport) pour les 7 prochains jours.
  const prevues = [];
  for (let i = 0; i < 7; i++) {
    const cle = cleJour(plusJours(new Date(), i));
    for (const o of occurrencesDuJour(cle)) if (o.type === 'perso' && o.categorie === 'sport' && !o.fait) prevues.push(o);
  }

  remplir(racine, h('header', { class: 'entete' }, h('div', {}, h('h1', {}, 'Sport'), h('div', { class: 'sous-titre' }, 'Bouger aide aussi à mieux réviser')), h('button', { class: 'bouton-icone', 'aria-label': 'Ajouter une séance', onclick: () => ouvrirFormulaire() }, icone('plus'))),
    h('div', { class: 'carte anim' },
      h('div', { class: 'formation' },
        anneau({
          valeur: minutesSemaine, max: objectif, taille: 130, epaisseur: 13, couleur: minutesSemaine >= objectif ? 'var(--vert)' : 'var(--accent)',
          contenu: h('div', {}, h('div', { style: { fontSize: '26px', fontWeight: '850' } }, fmtDuree(minutesSemaine)), h('div', { class: 'tres-petit texte-3' }, `sur ${fmtDuree(objectif)}`)),
        }),
        h('div', { class: 'infos' },
          h('h3', {}, 'Cette semaine'),
          h('div', { class: 'texte-2 petit' }, `${seancesSemaine} séance${seancesSemaine > 1 ? 's' : ''}`),
          h('div', { class: 'gras petit', style: { marginTop: '6px', color: minutesSemaine >= objectif ? 'var(--vert)' : 'var(--texte-2)' } },
            minutesSemaine >= objectif ? 'Objectif atteint 🏆' : `Encore ${fmtDuree(objectif - minutesSemaine)}`),
          h('div', { class: 'serie', style: { marginTop: '10px' } }, h('span', {}, '💪'), `${ser.sport} semaine${ser.sport > 1 ? 's' : ''} d’affilée`),
        ),
      ),
      h('div', { class: 'reglage-objectif', style: { marginTop: '14px' } },
        h('span', { class: 'petit texte-2' }, 'Objectif par semaine'),
        h('button', { 'aria-label': 'Moins', onclick: () => store.changerReglages({ sport: { objectifMinutes: Math.max(30, objectif - 30) } }) }, '−'),
        h('span', { class: 'val' }, fmtDuree(objectif)),
        h('button', { 'aria-label': 'Plus', onclick: () => store.changerReglages({ sport: { objectifMinutes: Math.min(900, objectif + 30) } }) }, '+'),
      ),
    ),
    h('div', { class: 'carte anim', style: { '--i': 1 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Ajout rapide')),
      h('div', { class: 'grille-choix' }, Object.entries(TYPES_SPORT).slice(0, 8).map(([id, [e, nom]]) => h('button', { onclick: () => ouvrirFormulaire(null, id) }, h('span', { class: 'e' }, e), nom))),
    ),
    prevues.length ? h('div', { class: 'carte anim', style: { '--i': 2 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Prévu dans ton agenda'), h('a', { class: 'lien', href: '#/agenda' }, 'Agenda')),
      prevues.slice(0, 4).map((o) => h('div', { class: 'ligne' },
        h('div', { class: 'icone-matiere', style: { '--couleur': o.couleur } }, o.emoji),
        h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, o.titre), h('div', { class: 'sous' }, `${majuscule(jourLong(o.debut))} · ${heure(o.debut)}`)),
      )),
    ) : null,
    h('div', { class: 'carte anim', style: { '--i': 3 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '8 dernières semaines')),
      barres({ donnees: semaines, objectif, format: (v) => `${Math.round(v)}′` }),
      h('p', { class: 'tres-petit texte-3' }, 'La ligne verte = ton objectif.'),
    ),
    h('div', { class: 'carte anim', style: { '--i': 4 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Historique')),
      seances.length
        ? h('div', { class: 'liste' }, seances.slice(0, 25).map((s) => {
          const [e, nom] = TYPES_SPORT[s.type] || TYPES_SPORT.autre;
          return h('div', { class: 'ligne cliquable', onclick: () => ouvrirFormulaire(s) },
            h('div', { class: 'icone-matiere', style: { '--couleur': 'var(--vert)' } }, e),
            h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, s.titre || nom), h('div', { class: 'sous' }, [jourCourt(s.date), INTENSITES[s.intensite], s.note].filter(Boolean).join(' · '))),
            h('b', {}, fmtDuree(s.duree)),
          );
        }))
        : videEtat('👟', 'Aucune séance pour l’instant', 'Ajoute ta première séance : même 20 minutes de marche, ça compte !'),
    ),
  );
  void naviguer;
}

export { fmt };
