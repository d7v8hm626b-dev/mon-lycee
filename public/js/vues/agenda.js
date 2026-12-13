// Agenda : ton emploi du temps Pronote + tes propres événements (révisions, sport, activités...)
// qu'on peut répéter chaque semaine, + devoirs et tâches.

import { h, remplir, majuscule, cocherAnime, icone, cleJour, dateDeCle, plusJours, debutSemaine, jourLong, jourCourt, jourSemaine, heure, feuille, confirmer, toast, videEtat } from '../ui.js';
import { store } from '../store.js';
import { infoMatiere, listeMatieres, logoMatiere, COULEURS_PERSO } from '../matieres.js';
import { CATEGORIES, AIDE_TACHE, RAPPELS_DEFAUT, CHOIX_RAPPEL, occurrencesDuJour, devoirsDuJour, devoirsAVenir, basculerFait } from '../agenda-donnees.js';
import { typeControle } from '../controles.js';
import { devinerSport } from '../sport-donnees.js';
import { minuteur } from '../minuteur.js';

const HAUTEUR_HEURE = 58;
let jourChoisi = cleJour();

function pad(n) {
  return String(n).padStart(2, '0');
}

// ---------------------------------------------------------------------
// Formulaire : ajouter / modifier un événement
// ---------------------------------------------------------------------
export function ouvrirFormulaire({ evenement = null, jour = jourChoisi, heureDebut = null, categorie = null, matiere = null, titre = '', type = 'evenement' } = {}) {
  const e = evenement || {};
  const etat = {
    type: evenement ? 'evenement' : type,
    categorie: e.categorie || categorie || 'revision',
    titre: e.titre ?? titre,
    matiere: e.matiere ?? matiere ?? '',
    jour: e.jour || jour,
    debut: e.debut || (heureDebut != null ? `${pad(heureDebut)}:00` : '17:00'),
    fin: e.fin || (heureDebut != null ? `${pad(Math.min(23, heureDebut + 1))}:00` : '18:00'),
    repetition: e.repetition || 'aucune',
    jusqua: e.jusqua || '',
    couleur: e.couleur || '',
    lieu: e.lieu || '',
    note: e.note || '',
    echeance: jour,
    rappel: e.rappel !== undefined ? e.rappel : (RAPPELS_DEFAUT[e.categorie || categorie || 'revision'] ?? 30),
    rappelChoisi: e.rappel !== undefined,
  };
  const matieres = listeMatieres(store.pronote);

  feuille(evenement ? 'Modifier' : 'Ajouter', (fermer) => {
    const zone = h('div', {});
    const dessiner = () => {
      const avecMatiere = etat.type === 'tache' || ['revision', 'examen'].includes(etat.categorie);
      remplir(zone, evenement ? null : h('div', { class: 'segment' },
          h('button', { class: etat.type === 'evenement' ? 'actif' : '', onclick: () => { etat.type = 'evenement'; dessiner(); } }, '🗓️ Événement'),
          h('button', { class: etat.type === 'tache' ? 'actif' : '', onclick: () => { etat.type = 'tache'; dessiner(); } }, '✅ Tâche'),
        ),
        etat.type === 'evenement' ? h('div', { class: 'champ' },
          h('span', { class: 'label' }, 'Type'),
          h('div', { class: 'grille-choix' }, Object.entries(CATEGORIES).map(([id, c]) => h('button', {
            class: etat.categorie === id ? 'actif' : '', onclick: () => { etat.categorie = id; if (!etat.rappelChoisi) etat.rappel = RAPPELS_DEFAUT[id] ?? 30; dessiner(); },
          }, h('span', { class: 'e' }, c.emoji), c.nom))),
          h('p', { class: 'petit texte-2', style: { marginTop: '8px' } }, CATEGORIES[etat.categorie]?.aide || ''),
        ) : h('p', { class: 'petit texte-2', style: { margin: '0 2px 14px' } }, AIDE_TACHE),
        h('div', { class: 'champ' },
          h('label', { for: 'f-titre' }, etat.type === 'tache' ? 'À faire' : 'Titre (facultatif)'),
          h('input', {
            id: 'f-titre', type: 'text', maxlength: '120', value: etat.titre,
            placeholder: etat.type === 'tache' ? 'Ex : Finir la fiche sur le contrat de travail' : ({ revision: 'Ex : Réviser le chapitre 3', sport: 'Ex : Foot au city', activite: 'Ex : Cours de guitare', examen: 'Ex : DS de maths', trajet: 'Ex : Retour à la maison', perso: 'Ex : Anniversaire de Léa' }[etat.categorie]),
            oninput: (ev) => { etat.titre = ev.target.value; },
          }),
        ),
        avecMatiere && matieres.length ? h('div', { class: 'champ' },
          h('label', { for: 'f-matiere' }, 'Matière'),
          h('select', { id: 'f-matiere', onchange: (ev) => { etat.matiere = ev.target.value; } },
            h('option', { value: '' }, '— Aucune —'),
            matieres.map((m) => h('option', { value: m.parent, selected: m.parent === etat.matiere }, m.nom))),
        ) : null,
        etat.type === 'tache'
          ? h('div', { class: 'champ' }, h('label', { for: 'f-echeance' }, 'Pour le'), h('input', { id: 'f-echeance', type: 'date', value: etat.echeance, onchange: (ev) => { etat.echeance = ev.target.value; } }))
          : h('div', {},
            h('div', { class: 'champ' }, h('label', { for: 'f-jour' }, etat.repetition === 'hebdo' ? 'À partir du' : 'Jour'), h('input', { id: 'f-jour', type: 'date', value: etat.jour, onchange: (ev) => { etat.jour = ev.target.value; } })),
            h('div', { class: 'deux-colonnes' },
              h('div', { class: 'champ' }, h('label', { for: 'f-debut' }, 'Début'), h('input', { id: 'f-debut', type: 'time', value: etat.debut, onchange: (ev) => { etat.debut = ev.target.value; } })),
              h('div', { class: 'champ' }, h('label', { for: 'f-fin' }, 'Fin'), h('input', { id: 'f-fin', type: 'time', value: etat.fin, onchange: (ev) => { etat.fin = ev.target.value; } })),
            ),
            h('p', { class: 'tres-petit texte-3', style: { margin: '-6px 2px 12px' } }, '🌙 Fin plus tôt que le début (ex : 23 h → 0 h 30) = ça se termine le lendemain.'),
            h('div', { class: 'champ' },
              h('span', { class: 'label' }, '🔔 Me prévenir'),
              h('div', { class: 'puces' }, CHOIX_RAPPEL.map(([v, nom]) => h('button', {
                class: `puce ${etat.rappel === v ? 'active' : ''}`, onclick: () => { etat.rappel = v; etat.rappelChoisi = true; dessiner(); },
              }, nom))),
              h('p', { class: 'tres-petit texte-3', style: { margin: '6px 2px 0' } }, 'Une notification sur ton téléphone, même appli fermée (si les notifications sont activées).'),
            ),
            h('div', { class: 'champ' },
              h('label', { class: 'interrupteur' },
                h('span', {}, h('b', {}, '🔁 Répéter chaque semaine'), h('div', { class: 'petit texte-2' }, 'Pour créer ton emploi du temps perso (sport, révisions...)')),
                h('input', { type: 'checkbox', checked: etat.repetition === 'hebdo', onchange: (ev) => { etat.repetition = ev.target.checked ? 'hebdo' : 'aucune'; dessiner(); } }),
              ),
            ),
            etat.repetition === 'hebdo' ? h('div', { class: 'champ' }, h('label', { for: 'f-jusqua' }, 'Jusqu’au (facultatif)'), h('input', { id: 'f-jusqua', type: 'date', value: etat.jusqua, onchange: (ev) => { etat.jusqua = ev.target.value; } })) : null,
            h('div', { class: 'champ' }, h('label', { for: 'f-lieu' }, 'Lieu (facultatif)'), h('input', { id: 'f-lieu', type: 'text', maxlength: '80', value: etat.lieu, oninput: (ev) => { etat.lieu = ev.target.value; } })),
            h('div', { class: 'champ' },
              h('span', { class: 'label' }, 'Couleur'),
              h('div', { class: 'choix-couleurs' },
                h('button', { class: !etat.couleur ? 'actif' : '', style: { '--couleur': 'conic-gradient(#7c6cff, #f06bb8, #22c55e, #f59e0b, #7c6cff)' }, 'aria-label': 'Automatique', onclick: () => { etat.couleur = ''; dessiner(); } }),
                COULEURS_PERSO.map((c) => h('button', { class: etat.couleur === c ? 'actif' : '', style: { '--couleur': c }, 'aria-label': c, onclick: () => { etat.couleur = c; dessiner(); } })),
              ),
            ),
          ),
        h('div', { class: 'champ' }, h('label', { for: 'f-note' }, 'Notes (facultatif)'), h('textarea', { id: 'f-note', maxlength: '1000', rows: '2', oninput: (ev) => { etat.note = ev.target.value; } }, etat.note)),
        h('button', {
          class: 'bouton plein',
          onclick: () => {
            if (etat.type === 'tache') {
              if (!etat.titre.trim()) return toast('Écris ce que tu dois faire 🙂');
              store.ajouter('taches', { titre: etat.titre.trim(), matiere: etat.matiere || null, echeance: etat.echeance, description: etat.note, fait: false, source: 'perso' });
              toast('✅ Tâche ajoutée');
            } else {
              if (!etat.jour || !etat.debut || !etat.fin) return toast('Choisis un jour et des horaires');
              if (etat.fin === etat.debut) return toast('Le début et la fin sont à la même heure');
              const donnees = {
                categorie: etat.categorie, titre: etat.titre.trim(), matiere: etat.matiere || null, jour: etat.jour,
                debut: etat.debut, fin: etat.fin, repetition: etat.repetition, jusqua: etat.repetition === 'hebdo' ? etat.jusqua || null : null,
                couleur: etat.couleur || null, lieu: etat.lieu.trim(), note: etat.note, rappel: etat.rappel,
              };
              if (evenement) store.modifier('evenements', evenement.id, donnees);
              else store.ajouter('evenements', { ...donnees, exceptions: [], faits: [] });
              jourChoisi = etat.jour;
              toast(evenement ? '✓ Modifié' : etat.repetition === 'hebdo' ? '🔁 Ajouté chaque semaine' : '🗓️ Ajouté à ton agenda');
            }
            fermer();
          },
        }, icone('coche'), evenement ? 'Enregistrer' : 'Ajouter'),
      );
    };
    dessiner();
    return zone;
  });
}

// ---------------------------------------------------------------------
// Détail d'un créneau
// ---------------------------------------------------------------------
function ouvrirDetail(o, naviguer) {
  const titre = o.type === 'cours' ? o.titre : `${o.emoji} ${o.titre}`;
  feuille(titre, (fermer) => {
    const lignes = [
      h('div', { class: 'ligne' }, icone('horloge'), h('div', {}, majuscule(jourLong(o.debut)), h('div', { class: 'petit texte-2' }, `${heure(o.debut)} – ${heure(o.fin)}`))),
    ];
    if (o.type === 'cours') {
      const c = o.cours;
      if (c.salle) lignes.push(h('div', { class: 'ligne' }, icone('lieu'), `Salle ${c.salle}`));
      if (c.prof) lignes.push(h('div', { class: 'ligne' }, icone('livre'), c.prof));
      if (c.annule) lignes.push(h('div', { class: 'banniere erreur' }, icone('alerte'), `Cours annulé${c.statut ? ` : ${c.statut}` : ''}`));
      else if (c.statut) lignes.push(h('div', { class: 'banniere' }, icone('info'), c.statut));
      if (c.controle) lignes.push(h('div', { class: 'banniere info' }, icone('alerte'), 'Contrôle prévu pendant ce cours 📝'));
      return h('div', {},
        h('div', { class: 'liste', style: { marginBottom: '14px' } }, lignes),
        h('button', {
          class: 'bouton plein',
          onclick: () => {
            fermer();
            const veille = cleJour(plusJours(o.debut, -1));
            ouvrirFormulaire({ jour: veille < cleJour() ? cleJour() : veille, heureDebut: 18, categorie: 'revision', matiere: c.matiere.split('>')[0].trim() });
          },
        }, '📚 Planifier une révision'),
      );
    }
    const e = o.evenement;
    if (e.lieu) lignes.push(h('div', { class: 'ligne' }, icone('lieu'), e.lieu));
    if (e.repetition === 'hebdo') lignes.push(h('div', { class: 'ligne' }, '🔁', `Chaque ${jourSemaine(dateDeCle(e.jour))}.${e.jusqua ? ` Jusqu’au ${jourCourt(e.jusqua)}.` : ''}`));
    if (e.note) lignes.push(h('div', { class: 'ligne' }, '📝', h('span', { style: { whiteSpace: 'pre-line' } }, e.note)));
    const actions = [];
    if (e.categorie === 'revision') {
      actions.push(h('button', {
        class: 'bouton plein',
        onclick: () => { fermer(); minuteur.choisirMatiere(e.matiere || null); naviguer('#/revisions/pomodoro'); },
      }, '🍅 Lancer un Pomodoro'));
    }
    if (e.categorie === 'sport') {
      actions.push(h('button', {
        class: `bouton plein ${o.fait ? 'secondaire' : ''}`,
        onclick: () => {
          fermer();
          if (o.fait) return toast('Déjà comptée 💪');
          const duree = Math.round((o.fin - o.debut) / 60000);
          store.ajouter('seances', { date: o.cle, type: devinerSport(`${o.titre} ${e.lieu || ''}`), titre: o.titre, duree, intensite: 'moyenne' });
          store.modifier('evenements', e.id, { faits: [...(e.faits || []), o.cle] });
          toast(`💪 Séance comptée (${duree} min)`);
        },
      }, o.fait ? '✓ Séance déjà comptée' : '💪 J’ai fait cette séance'));
    }
    actions.push(h('div', { class: 'deux-colonnes', style: { marginTop: '10px' } },
      h('button', { class: 'bouton secondaire', onclick: () => { fermer(); ouvrirFormulaire({ evenement: e }); } }, icone('crayon'), 'Modifier'),
      h('button', {
        class: 'bouton danger',
        onclick: async () => {
          fermer();
          if (e.repetition === 'hebdo') {
            const seulement = await confirmer('Supprimer seulement ce jour-là ? (Non = toute la série)', { texteOui: 'Ce jour seulement' });
            if (seulement) {
              store.modifier('evenements', e.id, { exceptions: [...(e.exceptions || []), o.cle] });
              return toast('Supprimé pour ce jour');
            }
            if (!(await confirmer('Supprimer toutes les semaines ?', { texteOui: 'Tout supprimer', danger: true }))) return;
          }
          store.supprimer('evenements', e.id);
          toast('🗑️ Supprimé');
        },
      }, icone('poubelle'), 'Supprimer'),
    ));
    return h('div', {}, h('div', { class: 'liste', style: { marginBottom: '14px' } }, lignes), actions);
  });
}

// ---------------------------------------------------------------------
// Chronologie de la journée
// ---------------------------------------------------------------------
function chronologie(occurrences, cle, naviguer) {
  const minuitDuJour = dateDeCle(cle).getTime();
  const heures = (date) => (date.getTime() - minuitDuJour) / 3600000; // peut dépasser 24 (après minuit)
  const reglagesAgenda = store.reglages().agenda;
  let debutH = reglagesAgenda.debut ?? 7;
  let finH = reglagesAgenda.fin ?? 25;
  for (const o of occurrences) {
    debutH = Math.min(debutH, Math.floor(heures(o.debut)));
    finH = Math.max(finH, Math.ceil(heures(o.fin)));
  }
  debutH = Math.max(0, debutH);
  finH = Math.min(30, Math.max(finH, debutH + 1));
  const zone = h('div', { class: 'chronologie', style: { height: `${(finH - debutH) * HAUTEUR_HEURE}px` } });
  for (let hh = debutH; hh <= finH; hh++) {
    const y = (hh - debutH) * HAUTEUR_HEURE;
    zone.append(
      h('div', { class: `trait ${hh === 24 ? 'minuit' : ''}`, style: { top: `${y}px` } }),
      h('div', { class: 'heure', style: { top: `${y}px` } }, hh === 24 ? '0h 🌙' : `${hh % 24}h`),
    );
  }
  // Placement en colonnes quand des créneaux se chevauchent.
  const groupes = [];
  for (const o of occurrences) {
    const g = groupes.find((gr) => gr.some((x) => x.debut < o.fin && o.debut < x.fin));
    if (g) g.push(o);
    else groupes.push([o]);
  }
  for (const g of groupes) {
    const colonnes = [];
    for (const o of g) {
      let c = colonnes.findIndex((col) => col.every((x) => x.fin <= o.debut || o.fin <= x.debut));
      if (c < 0) { colonnes.push([]); c = colonnes.length - 1; }
      colonnes[c].push(o);
      o.colonne = c;
    }
    for (const o of g) o.nbColonnes = colonnes.length;
  }
  for (const o of occurrences) {
    const minutes = (heures(o.debut) - debutH) * 60;
    const duree = Math.max(20, (o.fin - o.debut) / 60000);
    const hauteur = Math.max(30, (duree / 60) * HAUTEUR_HEURE - 3);
    const largeur = 100 / o.nbColonnes;
    zone.append(h('div', {
      class: `evenement ${o.type === 'perso' ? 'perso' : ''} ${o.annule ? 'annule' : ''}`,
      style: { top: `${(minutes / 60) * HAUTEUR_HEURE + 1}px`, height: `${hauteur}px`, left: `calc(${o.colonne * largeur}% + 4px)`, width: `calc(${largeur}% - 6px)`, '--couleur': o.couleur },
      onclick: (ev) => { ev.stopPropagation(); ouvrirDetail(o, naviguer); },
    },
    h('div', { class: 't tronque' }, o.type === 'cours' ? o.titre : `${o.emoji} ${o.titre}`, o.controle ? ' 📝' : '', o.fait ? ' ✓' : '', o.evenement?.repetition === 'hebdo' ? ' 🔁' : ''),
    hauteur > 40 ? h('div', { class: 's tronque' }, `${heure(o.debut)} – ${heure(o.fin)}${o.sous ? ` · ${o.sous}` : ''}`) : null,
    ));
  }
  {
    const minutes = (heures(new Date()) - debutH) * 60;
    if (minutes >= 0 && minutes <= (finH - debutH) * 60) zone.append(h('div', { class: 'maintenant', style: { top: `${(minutes / 60) * HAUTEUR_HEURE}px` } }));
  }
  // Toucher un espace vide = ajouter à cette heure.
  zone.addEventListener('click', (ev) => {
    if (ev.target !== zone && !ev.target.classList.contains('trait')) return;
    const rect = zone.getBoundingClientRect();
    const heureClic = debutH + Math.floor((ev.clientY - rect.top) / HAUTEUR_HEURE);
    if (heureClic >= 24) ouvrirFormulaire({ jour: cleJour(plusJours(dateDeCle(cle), 1)), heureDebut: Math.min(23, heureClic - 24) });
    else ouvrirFormulaire({ jour: cle, heureDebut: Math.max(0, heureClic) });
  });
  return zone;
}

// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// 📚 Devoirs : tout ce qu'il y a à faire, du plus urgent au plus lointain
// ---------------------------------------------------------------------
let voirFaits = false;

function carteDevoir(d, naviguer, auj) {
  const info = d.matiere ? infoMatiere(d.matiere) : null;
  const test = d.source === 'pronote' ? typeControle(d.description) : null;
  return h('div', { class: `devoir-carte ${d.fait ? 'fait' : ''}`, style: { '--couleur': info ? info.couleur : 'var(--accent)' } },
    h('button', {
      class: `case grande ${d.fait ? 'cochee' : ''}`,
      'aria-label': d.fait ? 'Pas encore fait' : 'Fait',
      onclick: (e) => cocherAnime(e.currentTarget, e.currentTarget.closest('.devoir-carte'), () => basculerFait(d), { retirer: !voirFaits }),
    }, icone('coche', { epaisseur: '3' })),
    h('div', { class: 'flex-1', style: { minWidth: 0 } },
      h('div', { class: 'ligne-flex', style: { gap: '8px', flexWrap: 'wrap' } },
        info && d.source === 'pronote' ? logoMatiere(info, 'petit') : h('span', { class: 'emoji-tache' }, '✅'),
        h('span', { class: 'gras' }, d.source === 'pronote' ? info.nom : d.titre),
        test ? h('button', { class: 'pastille-controle', onclick: () => naviguer('#/revisions/controles') }, `📝 ${test.nom}`) : null,
      ),
      d.description ? h('div', { class: 'description-devoir' }, d.description) : null,
      !d.fait && d.source === 'pronote' && info ? h('button', {
        class: 'lien-pomodoro',
        onclick: () => { minuteur.choisirMatiere(info.parent); naviguer('#/revisions/pomodoro'); },
      }, `🍅 Travailler ${d.pourLe === auj ? 'maintenant' : 'dessus'} (25 min)`) : null,
    ),
  );
}

function vueDevoirs(naviguer) {
  const auj = cleJour();
  const demain = cleJour(plusJours(new Date(), 1));
  const aFaire = devoirsAVenir(28);
  const faits = [];
  for (let i = 0; i <= 28; i++) {
    const cle = cleJour(plusJours(new Date(), i));
    for (const d of devoirsDuJour(cle)) if (d.fait) faits.push({ ...d, pourLe: cle });
  }
  const groupes = new Map();
  for (const d of voirFaits ? [...aFaire, ...faits].sort((x, y) => (x.pourLe < y.pourLe ? -1 : x.pourLe > y.pourLe ? 1 : 0)) : aFaire) {
    if (!groupes.has(d.pourLe)) groupes.set(d.pourLe, []);
    groupes.get(d.pourLe).push(d);
  }
  const pourDemain = aFaire.filter((d) => d.pourLe <= demain).length;
  const libelle = (cle) => (cle === auj ? 'Pour aujourd’hui' : cle === demain ? 'Pour demain' : `Pour ${jourLong(cle)}`);
  const urgence = (cle) => (cle <= demain ? 'urgent' : cle <= cleJour(plusJours(new Date(), 3)) ? 'bientot' : '');
  return h('div', {},
    h('div', { class: 'carte anim resume-devoirs' },
      h('div', { class: 'ligne-flex', style: { gap: '14px' } },
        h('div', { class: 'gros-compteur' }, String(aFaire.length)),
        h('div', { class: 'flex-1' },
          h('div', { class: 'gras' }, aFaire.length ? `devoir${aFaire.length > 1 ? 's' : ''} à faire` : 'Tout est fait 🎉'),
          h('div', { class: 'petit texte-2' }, pourDemain ? `dont ${pourDemain} pour demain (ou aujourd’hui)` : aFaire.length ? 'Rien pour demain, tu es en avance 👌' : 'Profites-en pour avancer tes révisions.'),
        ),
        h('button', { class: 'bouton petit secondaire', onclick: () => ouvrirFormulaire({ jour: demain, type: 'tache' }) }, '➕ Tâche'),
      ),
    ),
    groupes.size
      ? [...groupes].map(([cle, liste], i) => h('div', { class: 'anim', style: { '--i': Math.min(i + 1, 8) } },
        h('div', { class: `titre-groupe ${urgence(cle)}` }, majuscule(libelle(cle)), h('span', {}, `${liste.filter((d) => !d.fait).length} à faire`)),
        liste.map((d) => carteDevoir(d, naviguer, auj)),
      ))
      : h('div', { class: 'carte' }, videEtat('🏖️', 'Aucun devoir à faire', 'Rien dans Pronote pour les 4 prochaines semaines. Bien joué !')),
    h('button', { class: 'bouton petit fantome', style: { width: '100%', marginTop: '4px' }, onclick: () => { voirFaits = !voirFaits; store.notifier(); } },
      voirFaits ? 'Cacher les devoirs faits' : `Voir aussi les devoirs faits (${faits.length})`),
  );
}

export function afficher(racine, { params = [], requete, naviguer, boutonSynchro, changement }) {
  const vue = params[0] === 'devoirs' ? 'devoirs' : 'planning';
  const nbAFaire = devoirsAVenir(28).length;
  const choixVue = h('div', { class: 'segment' },
    h('button', { class: vue === 'planning' ? 'actif' : '', onclick: () => naviguer('#/agenda') }, '🗓️ Planning'),
    h('button', { class: vue === 'devoirs' ? 'actif' : '', onclick: () => naviguer('#/agenda/devoirs') }, '📚 Devoirs', nbAFaire ? h('span', { class: 'compteur-segment' }, String(nbAFaire)) : null),
  );
  if (vue === 'devoirs') {
    remplir(racine, h('header', { class: 'entete' }, h('div', {}, h('h1', {}, 'Agenda'), h('div', { class: 'sous-titre' }, 'Devoirs Pronote et tes tâches')), boutonSynchro()),
      choixVue,
      vueDevoirs(naviguer),
    );
    return;
  }
  if (changement && requete.get('ajouter') === '1') {
    history.replaceState(null, '', '#/agenda');
    setTimeout(() => ouvrirFormulaire({ jour: cleJour() }), 50);
  }
  const debut = debutSemaine(dateDeCle(jourChoisi));
  const auj = cleJour();
  const jours = Array.from({ length: 7 }, (_, i) => plusJours(debut, i));

  const semaine = h('div', { class: 'semaine' }, jours.map((d) => {
    const cle = cleJour(d);
    const couleurs = [...new Set(occurrencesDuJour(cle).filter((o) => !o.annule).map((o) => (o.type === 'perso' ? o.couleur : 'var(--texte-3)')))].slice(0, 3);
    const nbDevoirs = devoirsDuJour(cle).filter((x) => !x.fait).length;
    return h('button', {
      class: `jour-semaine ${cle === jourChoisi ? 'choisi' : ''} ${cle === auj ? 'aujourdhui' : ''}`,
      onclick: () => { jourChoisi = cle; store.notifier(); },
      'aria-label': jourLong(d),
    },
    jourSemaine(d),
    h('span', { class: 'num' }, d.getDate()),
    h('span', { class: 'points' }, couleurs.map((c) => h('i', { style: { '--couleur': c } })), nbDevoirs ? h('i', { style: { '--couleur': 'var(--rouge)' } }) : null),
    );
  }));

  const occurrences = occurrencesDuJour(jourChoisi);
  const devoirs = devoirsDuJour(jourChoisi);

  remplir(racine, h('header', { class: 'entete' },
      h('div', {}, h('h1', {}, 'Agenda'), h('div', { class: 'sous-titre' }, `Semaine du ${jourCourt(debut)}`)),
      h('div', { class: 'ligne-flex' },
        h('button', { class: 'bouton-icone', 'aria-label': 'Semaine précédente', onclick: () => { jourChoisi = cleJour(plusJours(dateDeCle(jourChoisi), -7)); store.notifier(); } }, icone('gauche')),
        h('button', { class: 'bouton-icone', 'aria-label': 'Semaine suivante', onclick: () => { jourChoisi = cleJour(plusJours(dateDeCle(jourChoisi), 7)); store.notifier(); } }, icone('droite')),
      ),
    ),
    choixVue,
    semaine,
    h('div', { class: 'ligne-flex entre', style: { margin: '4px 2px 12px' } },
      h('h2', { style: { fontSize: '20px' } }, jourChoisi === auj ? 'Aujourd’hui' : majuscule(jourLong(jourChoisi))),
      jourChoisi !== auj ? h('button', { class: 'bouton petit secondaire', onclick: () => { jourChoisi = auj; store.notifier(); } }, 'Aujourd’hui') : boutonSynchro(),
    ),
    devoirs.length ? h('div', { class: 'carte compacte anim' },
      h('div', { class: 'gras petit texte-2', style: { marginBottom: '2px' } }, `📝 À rendre ${jourChoisi === auj ? 'aujourd’hui' : 'ce jour-là'}`),
      devoirs.map((d) => h('div', { class: `devoir ${d.fait ? 'fait' : ''}` },
        h('button', { class: `case ${d.fait ? 'cochee' : ''}`, 'aria-label': 'Fait', onclick: (e) => cocherAnime(e.currentTarget, e.currentTarget.closest('.devoir'), () => basculerFait(d)) }, icone('coche', { epaisseur: '3' })),
        h('div', { class: 'flex-1' },
          h('div', { class: 'titre gras ligne-flex', style: { fontSize: '15px', gap: '8px' } }, d.source === 'pronote' ? logoMatiere(d.matiere, 'petit') : null, d.titre),
          d.description ? h('div', { class: 'texte-desc petit texte-2', style: { whiteSpace: 'pre-line' } }, d.description) : null,
        ),
        d.source === 'perso' ? h('button', { class: 'bouton-icone', style: { width: '34px', height: '34px', boxShadow: 'none' }, 'aria-label': 'Supprimer la tâche', onclick: () => { store.supprimer('taches', d.id); toast('🗑️ Tâche supprimée'); } }, icone('croix')) : null,
      )),
    ) : null,
    h('div', { class: 'carte anim', style: { padding: '14px 12px 14px 8px' } },
      occurrences.length ? null : h('p', { class: 'texte-2 petit centre', style: { margin: '2px 0 12px' } }, 'Rien de prévu. Touche une heure pour ajouter quelque chose.'),
      chronologie(occurrences, jourChoisi, naviguer),
    ),
    h('p', { class: 'centre texte-3 tres-petit' }, 'Astuce : active « Répéter chaque semaine » pour créer ton emploi du temps perso.'),
    h('button', { class: 'fab', 'aria-label': 'Ajouter', onclick: () => ouvrirFormulaire({ jour: jourChoisi }) }, icone('plus', { epaisseur: '2.5' })),
  );
}

export { videEtat };
