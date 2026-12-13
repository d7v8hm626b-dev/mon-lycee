// Révisions : minuteur Pomodoro, fiches (répétition espacée), liste "à réviser" et méthodes.

import { h, remplir, majuscule, cocherAnime, icone, fmt, fmtDuree, cleJour, plusJours, debutSemaine, jourCourt, jourLong, jourSemaine, feuille, confirmer, toast, confettis, videEtat, classeNote } from '../ui.js';
import { store } from '../store.js';
import { infoMatiere, listeMatieres, logoMatiere, tuileEmoji } from '../matieres.js';
import { minuteur, formatChrono, NOMS_MODES } from '../minuteur.js';
import { barres } from '../graphiques.js';
import { series } from '../gamification.js';
import { periodeCourante, moyennesParParent } from '../calculs.js';
import { devoirsAVenir, basculerFait } from '../agenda-donnees.js';
import { detecterControles, preparation, joursRestants, planRevision, nomControle } from '../controles.js';

const ONGLETS = [['controles', '🎯 Contrôles'], ['pomodoro', '🍅 Pomodoro'], ['fiches', '🃏 Fiches'], ['liste', '✅ À faire'], ['methodes', '💡 Méthodes']];
const INTERVALLES = [0, 1, 2, 4, 8, 16]; // jours avant de revoir une fiche, selon sa boîte (1 à 5)

let session = null; // révision de fiches en cours

// ---------------------------------------------------------------------
// Pomodoro
// ---------------------------------------------------------------------
/** Que réviser maintenant ? Contrôle proche, puis devoir pour demain, puis ta matière la plus faible. */
function queReviser() {
  if (minuteur.etat.enMarche) return null;
  let idee = null;
  const c = detecterControles(store.pronote, store.perso).find((x) => x.matiere && joursRestants(x.date) <= 7 && !preparation(store.perso, x).pret);
  if (c) {
    const p = preparation(store.perso, c);
    const j = joursRestants(c.date);
    idee = { emoji: '📝', titre: `${nomControle(c)} ${j === 0 ? 'aujourd’hui' : j === 1 ? 'demain' : `dans ${j} jours`}`, texte: `Encore ${p.objectif - p.minutes} min de révision pour être prêt.`, matiere: c.matiere };
  }
  if (!idee) {
    const d = devoirsAVenir(1).find((x) => x.source === 'pronote');
    if (d) {
      const info = infoMatiere(d.matiere);
      idee = { emoji: '📚', titre: `Pour ${d.pourLe === cleJour() ? 'aujourd’hui' : 'demain'} : ${info.nomParent}`, texte: d.description ? (d.description.length > 90 ? `${d.description.slice(0, 90)}…` : d.description) : 'Un devoir à finir.', matiere: info.parent };
    }
  }
  if (!idee) {
    const p = periodeCourante(store.pronote);
    const moyennes = p ? [...moyennesParParent(store.pronote, [p.id])].filter(([, m]) => m != null).sort((a, b) => a[1] - b[1]) : [];
    if (moyennes.length) {
      const [parent, moy] = moyennes[0];
      idee = { emoji: '💡', titre: `Idée : ${infoMatiere(parent).nomParent}`, texte: `C’est ta moyenne la plus basse en ce moment (${fmt(moy, 1)}). Deux Pomodoros dessus aujourd’hui ?`, matiere: parent };
    }
  }
  if (!idee) return null;
  const info = infoMatiere(idee.matiere);
  return h('div', { class: 'que-reviser anim', style: { '--couleur': info.couleur } },
    h('div', { class: 'petit gras texte-2' }, 'Que réviser maintenant ?'),
    h('div', { class: 'ligne-flex', style: { gap: '12px', marginTop: '8px', alignItems: 'flex-start' } },
      logoMatiere(info),
      h('div', { class: 'flex-1' }, h('div', { class: 'gras' }, `${idee.emoji} ${idee.titre}`), h('div', { class: 'petit texte-2', style: { marginTop: '2px' } }, idee.texte)),
    ),
    h('button', {
      class: 'bouton plein',
      style: { marginTop: '12px', width: '100%' },
      onclick: () => { minuteur.choisirMatiere(idee.matiere); if (minuteur.etat.mode !== 'travail') minuteur.changerMode('travail'); minuteur.demarrer(); },
    }, icone('lecture'), `Lancer ${store.reglages().pomodoro.travail} min ${/^[aeiouyéèêh]/i.test(info.court) ? 'd’' : 'de '}${info.court}`),
  );
}

function carteObjectifJour(pomos) {
  const r = store.reglages().pomodoro;
  const objectif = r.objectifJour || 50;
  const lundi = debutSemaine();
  const minutesDe = (cle) => pomos.filter((p) => cleJour(new Date(p.debut)) === cle).reduce((a, p) => a + (p.duree || 0), 0);
  const auj = minutesDe(cleJour());
  const atteint = auj >= objectif;
  const barre = h('div', { style: { width: '0%', background: atteint ? 'var(--vert)' : undefined } });
  requestAnimationFrame(() => requestAnimationFrame(() => { barre.style.width = `${Math.min(100, (auj / objectif) * 100)}%`; }));
  const jours = Array.from({ length: 7 }, (_, k) => {
    const d = plusJours(lundi, k);
    const v = minutesDe(cleJour(d));
    return { libelle: majuscule(jourSemaine(d)), valeur: v, couleur: v >= objectif ? 'var(--vert)' : 'var(--accent)' };
  });
  return h('div', { class: 'carte anim', style: { '--i': 2 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🎯 Objectif du jour'), h('span', { class: 'petit gras', style: { color: atteint ? 'var(--vert)' : 'var(--texte-2)' } }, atteint ? 'Atteint 🎉' : `${fmtDuree(auj)} / ${fmtDuree(objectif)}`)),
    h('div', { class: 'barre-progres' }, barre),
    h('div', { class: 'puces', style: { margin: '12px 0 4px' } }, [25, 50, 75, 100, 150].map((m) => h('button', {
      class: `puce ${objectif === m ? 'active' : ''}`, onclick: () => store.changerReglages({ pomodoro: { objectifJour: m } }),
    }, fmtDuree(m)))),
    h('div', { class: 'petit gras texte-2', style: { margin: '12px 0 4px' } }, 'Ta semaine de révision'),
    barres({ donnees: jours, objectif, format: (v) => (v ? `${Math.round(v)}′` : '') }),
  );
}

function vuePomodoro() {
  const r = store.reglages().pomodoro;
  const etat = minuteur.etat;
  const matieres = listeMatieres(store.pronote);
  const info = etat.matiere ? infoMatiere(etat.matiere) : null;
  const couleur = etat.mode === 'travail' ? (info ? info.couleur : 'var(--accent)') : 'var(--vert)';
  const RAYON = 120;
  const CIRC = 2 * Math.PI * RAYON;
  const anneau = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  anneau.setAttribute('viewBox', '0 0 270 270');
  const fondCercle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [k, v] of Object.entries({ cx: 135, cy: 135, r: RAYON, fill: 'none', 'stroke-width': 14, class: 'fond-anneau' })) fondCercle.setAttribute(k, v);
  const arc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [k, v] of Object.entries({ cx: 135, cy: 135, r: RAYON, fill: 'none', 'stroke-width': 14, class: 'progres', 'stroke-dasharray': CIRC.toFixed(1) })) arc.setAttribute(k, v);
  arc.style.stroke = couleur;
  anneau.append(fondCercle, arc);

  const chrono = h('div', { class: 'chrono' }, formatChrono(minuteur.restantMs()));
  const mettreAJour = () => {
    const restant = minuteur.restantMs();
    chrono.textContent = formatChrono(restant);
    arc.style.strokeDashoffset = (CIRC * (restant / minuteur.totalMs())).toFixed(1);
    document.title = etat.enMarche ? `${formatChrono(restant)} · ${NOMS_MODES[etat.mode]}` : 'Mon lycée';
  };
  mettreAJour();
  const intervalle = setInterval(() => {
    if (!document.body.contains(chrono)) {
      clearInterval(intervalle);
      document.title = 'Mon lycée';
      return;
    }
    mettreAJour();
  }, 250);

  // Statistiques
  const pomos = store.liste('pomodoros');
  const auj = cleJour();
  const lundi = debutSemaine();
  const minutesAuj = pomos.filter((p) => cleJour(new Date(p.debut)) === auj).reduce((a, p) => a + (p.duree || 0), 0);
  const cetteSemaine = pomos.filter((p) => new Date(p.debut) >= lundi);
  const minutesSemaine = cetteSemaine.reduce((a, p) => a + (p.duree || 0), 0);
  const ser = series(store.pronote, store.perso, store.reglages());
  const parMatiere = new Map();
  for (const p of cetteSemaine) {
    const cle = p.matiere || '—';
    parMatiere.set(cle, (parMatiere.get(cle) || 0) + (p.duree || 0));
  }

  const choixDuree = (cle, options, libelle) => h('div', { class: 'champ' },
    h('span', { class: 'label' }, libelle),
    h('div', { class: 'puces' }, options.map((m) => h('button', {
      class: `puce ${r[cle] === m ? 'active' : ''}`,
      onclick: () => { store.changerReglages({ pomodoro: { [cle]: m } }); if (!etat.enMarche) minuteur.reinitialiser(); },
    }, `${m} min`))),
  );

  return h('div', {},
    queReviser(),
    h('div', { class: 'carte anim' },
      h('div', { class: 'segment' }, Object.entries(NOMS_MODES).map(([id, nom]) => h('button', {
        class: etat.mode === id ? 'actif' : '', onclick: () => minuteur.changerMode(id),
      }, nom))),
      h('select', { 'aria-label': 'Matière travaillée', onchange: (e) => minuteur.choisirMatiere(e.target.value) },
        h('option', { value: '' }, '📚 Sans matière précise'),
        matieres.map((m) => h('option', { value: m.parent, selected: m.parent === etat.matiere }, m.nom))),
      h('div', { class: 'pomodoro' },
        h('div', { class: 'anneau' }, anneau, h('div', { class: 'temps' }, chrono, h('div', { class: 'mode' }, info && etat.mode === 'travail' ? info.court : NOMS_MODES[etat.mode]))),
        h('div', { class: 'boutons' },
          h('button', { class: 'bouton-icone', 'aria-label': 'Recommencer', onclick: () => minuteur.reinitialiser() }, icone('reinit')),
          h('button', { class: 'gros-rond', 'aria-label': etat.enMarche ? 'Pause' : 'Démarrer', onclick: () => (etat.enMarche ? minuteur.pause() : minuteur.demarrer()) }, icone(etat.enMarche ? 'pause' : 'lecture')),
          h('button', { class: 'bouton-icone', 'aria-label': 'Passer', onclick: () => minuteur.passer() }, icone('passer')),
        ),
        h('div', { class: 'cycles', 'aria-label': `${etat.cycle % r.cycles} sur ${r.cycles} avant la grande pause` },
          Array.from({ length: r.cycles }, (_, i) => h('i', { class: i < etat.cycle % r.cycles ? 'fait' : '' }))),
        h('p', { class: 'petit texte-3', style: { marginTop: '10px' } }, 'Garde l’appli ouverte : le minuteur sonne à la fin.'),
      ),
    ),
    h('div', { class: 'stats anim', style: { '--i': 1 } },
      h('div', { class: 'stat' }, h('div', { class: 'valeur' }, fmtDuree(minutesAuj)), h('div', { class: 'nom' }, 'aujourd’hui')),
      h('div', { class: 'stat' }, h('div', { class: 'valeur' }, fmtDuree(minutesSemaine)), h('div', { class: 'nom' }, 'cette semaine')),
      h('div', { class: 'stat' }, h('div', { class: 'valeur' }, `🔥 ${ser.revision}`), h('div', { class: 'nom' }, `jour${ser.revision > 1 ? 's' : ''} d’affilée`)),
    ),
    carteObjectifJour(pomos),
    parMatiere.size ? h('div', { class: 'carte anim', style: { '--i': 3 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Cette semaine, par matière')),
      barres({
        donnees: [...parMatiere].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([m, v]) => ({
          libelle: m === '—' ? 'Autre' : infoMatiere(m).court.slice(0, 9), valeur: v, couleur: m === '—' ? 'var(--texte-3)' : infoMatiere(m).couleur,
        })),
        format: (v) => `${Math.round(v)}′`,
      }),
    ) : null,
    h('details', { class: 'carte anim', style: { '--i': 3 } },
      h('summary', { class: 'gras', style: { cursor: 'pointer' } }, '⚙️ Durées du minuteur'),
      h('div', { style: { marginTop: '12px' } },
        choixDuree('travail', [15, 20, 25, 30, 45, 50], 'Concentration'),
        choixDuree('pause', [3, 5, 10], 'Petite pause'),
        choixDuree('longue', [10, 15, 20, 30], 'Grande pause'),
        h('label', { class: 'interrupteur' }, h('span', {}, '🔔 Son à la fin'), h('input', { type: 'checkbox', checked: r.son, onchange: (e) => store.changerReglages({ pomodoro: { son: e.target.checked } }) })),
      ),
    ),
  );
}

// ---------------------------------------------------------------------
// Fiches (répétition espacée, méthode des boîtes de Leitner)
// ---------------------------------------------------------------------
function cartesDues(paquetId = null) {
  const auj = cleJour();
  return store.liste('cartes').filter((c) => (!paquetId || c.paquetId === paquetId) && (c.prochaine || auj) <= auj);
}

function commencerSession(paquetId = null) {
  const file = cartesDues(paquetId).sort(() => Math.random() - 0.5);
  if (!file.length) return toast('Aucune fiche à revoir pour l’instant 🎉');
  session = { file, index: 0, retournee: false, reussies: 0, total: file.length, aRevoir: new Set(), paquetId };
  store.notifier();
}

function repondre(savait) {
  const carte = session.file[session.index];
  const boite = savait ? Math.min(5, (carte.boite || 1) + 1) : 1;
  store.modifier('cartes', carte.id, { boite, prochaine: cleJour(plusJours(new Date(), savait ? INTERVALLES[boite] : 0)), vue: Date.now() });
  if (savait) session.reussies += 1;
  else if (!session.aRevoir.has(carte.id)) {
    session.aRevoir.add(carte.id);
    session.file.push({ ...carte, boite: 1 }); // on la revoit à la fin
  }
  session.index += 1;
  session.retournee = false;
  if (session.index >= session.file.length) {
    store.ajouter('sessionsFiches', { date: cleJour(), nb: session.file.length, reussies: session.reussies });
    if (session.reussies / session.file.length >= 0.8) confettis(50);
    toast(`🧠 Session terminée : ${session.reussies}/${session.file.length} réussies`);
    session = null;
  }
  store.notifier();
}

function vueSession() {
  const carte = session.file[session.index];
  const paquet = store.trouver('paquets', carte.paquetId);
  const info = paquet?.matiere ? infoMatiere(paquet.matiere) : null;
  const fiche = h('div', { class: `fiche ${session.retournee ? 'retournee' : ''}`, onclick: () => { session.retournee = !session.retournee; fiche.classList.toggle('retournee', session.retournee); boutons.classList.toggle('masque', !session.retournee); } },
    h('div', { class: 'face recto' }, carte.recto, h('span', { class: 'indice' }, 'Touche pour voir la réponse')),
    h('div', { class: 'face verso' }, carte.verso, h('span', { class: 'indice' }, 'Tu savais ?')),
  );
  const boutons = h('div', { class: `deux-colonnes ${session.retournee ? '' : 'masque'}` },
    h('button', { class: 'bouton danger', onclick: () => repondre(false) }, '😕 À revoir'),
    h('button', { class: 'bouton', style: { background: '#15803d', boxShadow: 'none' }, onclick: () => repondre(true) }, '😎 Je savais'),
  );
  return h('div', {},
    h('div', { class: 'ligne-flex entre', style: { marginBottom: '8px' } },
      h('b', { class: 'ligne-flex', style: { gap: '8px' } }, info ? logoMatiere(info, 'petit') : null, paquet ? paquet.nom : 'Fiches'),
      h('span', { class: 'texte-2 petit gras' }, `${Math.min(session.index + 1, session.file.length)} / ${session.file.length}`),
    ),
    h('div', { class: 'barre-progres', style: { marginBottom: '6px' } }, h('div', { style: { width: `${(session.index / session.file.length) * 100}%` } })),
    h('div', { class: 'fiche-scene' }, fiche),
    boutons,
    h('button', { class: 'bouton fantome plein', style: { marginTop: '10px' }, onclick: () => { session = null; store.notifier(); } }, 'Arrêter la session'),
  );
}

function ouvrirPaquet(paquet) {
  feuille(null, (fermer) => {
    const zone = h('div', {});
    const recto = h('textarea', { rows: '2', maxlength: '500', placeholder: 'Question (ex : Qu’est-ce qu’un contrat à durée déterminée ?)' });
    const verso = h('textarea', { rows: '3', maxlength: '1500', placeholder: 'Réponse' });
    const dessiner = () => {
      const cartes = store.liste('cartes').filter((c) => c.paquetId === paquet.id);
      remplir(zone, h('h2', { class: 'ligne-flex', style: { gap: '10px' } }, paquet.matiere ? logoMatiere(paquet.matiere) : '🃏', paquet.nom),
        h('div', { class: 'carte compacte', style: { background: 'var(--surface-2)', boxShadow: 'none' } },
          h('div', { class: 'gras', style: { marginBottom: '8px' } }, '➕ Nouvelle fiche'),
          h('div', { class: 'champ' }, recto),
          h('div', { class: 'champ' }, verso),
          h('button', {
            class: 'bouton plein',
            onclick: () => {
              if (!recto.value.trim() || !verso.value.trim()) return toast('Remplis la question et la réponse');
              store.ajouter('cartes', { paquetId: paquet.id, recto: recto.value.trim(), verso: verso.value.trim(), boite: 1, prochaine: cleJour() });
              recto.value = '';
              verso.value = '';
              toast('🃏 Fiche ajoutée');
              dessiner();
              recto.focus();
            },
          }, 'Ajouter la fiche'),
        ),
        h('div', { class: 'gras', style: { margin: '8px 0 4px' } }, `${cartes.length} fiche${cartes.length > 1 ? 's' : ''}`),
        h('div', { class: 'liste' }, cartes.map((c) => h('div', { class: 'ligne' },
          h('div', { class: 'flex-1' }, h('div', { class: 'titre', style: { fontSize: '14.5px' } }, c.recto), h('div', { class: 'sous' }, c.verso.length > 80 ? `${c.verso.slice(0, 80)}…` : c.verso)),
          h('span', { class: 'etiquette-mini' }, `boîte ${c.boite || 1}`),
          h('button', { class: 'bouton-icone', style: { width: '34px', height: '34px', boxShadow: 'none' }, 'aria-label': 'Supprimer la fiche', onclick: () => { store.supprimer('cartes', c.id); dessiner(); } }, icone('poubelle')),
        ))),
        h('div', { class: 'deux-colonnes', style: { marginTop: '16px' } },
          h('button', {
            class: 'bouton danger',
            onclick: async () => {
              if (!(await confirmer(`Supprimer le paquet « ${paquet.nom} » et ses fiches ?`, { texteOui: 'Supprimer', danger: true }))) return;
              for (const c of cartes) store.supprimer('cartes', c.id);
              store.supprimer('paquets', paquet.id);
              fermer();
            },
          }, icone('poubelle'), 'Paquet'),
          h('button', { class: 'bouton secondaire', onclick: fermer }, 'Fermer'),
        ),
      );
    };
    dessiner();
    return zone;
  });
}

function nouveauPaquet() {
  const matieres = listeMatieres(store.pronote);
  feuille('Nouveau paquet de fiches', (fermer) => {
    const nom = h('input', { type: 'text', maxlength: '60', placeholder: 'Ex : Droit – le contrat de travail' });
    const matiere = h('select', {}, h('option', { value: '' }, '— Matière —'), matieres.map((m) => h('option', { value: m.parent }, m.nom)));
    return h('div', {},
      h('div', { class: 'champ' }, h('label', {}, 'Nom du paquet'), nom),
      h('div', { class: 'champ' }, h('label', {}, 'Matière'), matiere),
      h('button', {
        class: 'bouton plein',
        onclick: () => {
          if (!nom.value.trim()) return toast('Donne un nom à ton paquet');
          const p = store.ajouter('paquets', { nom: nom.value.trim(), matiere: matiere.value || null });
          fermer();
          setTimeout(() => ouvrirPaquet(p), 260);
        },
      }, 'Créer'),
    );
  });
}

function vueFiches() {
  if (session) return vueSession();
  const paquets = store.liste('paquets');
  const cartes = store.liste('cartes');
  const dues = cartesDues();
  const boites = [1, 2, 3, 4, 5].map((b) => cartes.filter((c) => (c.boite || 1) === b).length);
  return h('div', {},
    h('div', { class: 'carte carte-degrade anim' },
      h('div', { class: 'ligne-flex entre' },
        h('div', {}, h('div', { class: 'texte-2 petit gras' }, 'À revoir aujourd’hui'), h('div', { style: { fontSize: '44px', fontWeight: '850', letterSpacing: '-0.04em' } }, dues.length)),
        h('div', { style: { fontSize: '54px' } }, '🧠'),
      ),
      h('button', { class: 'bouton plein', style: { background: '#fff', color: '#5b4bd6', marginTop: '10px' }, disabled: !dues.length, onclick: () => commencerSession() }, dues.length ? 'Réviser maintenant' : 'Tout est à jour 🎉'),
    ),
    cartes.length ? h('div', { class: 'carte anim', style: { '--i': 1 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Tes boîtes'), h('span', { class: 'petit texte-2' }, 'plus la boîte est haute, mieux tu sais')),
      h('div', { class: 'boites' }, boites.map((n, i) => h('div', {}, h('b', {}, n), h('span', {}, `boîte ${i + 1}`)))),
    ) : null,
    h('div', { class: 'carte anim', style: { '--i': 2 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Paquets'), h('button', { class: 'bouton petit', onclick: nouveauPaquet }, icone('plus'), 'Nouveau')),
      paquets.length
        ? h('div', { class: 'liste' }, paquets.map((p) => {
          const info = p.matiere ? infoMatiere(p.matiere) : null;
          const n = cartes.filter((c) => c.paquetId === p.id).length;
          const d = dues.filter((c) => c.paquetId === p.id).length;
          return h('div', { class: 'ligne' },
            info ? logoMatiere(info) : tuileEmoji('🃏'),
            h('div', { class: 'flex-1 cliquable', onclick: () => ouvrirPaquet(p) }, h('div', { class: 'titre tronque' }, p.nom), h('div', { class: 'sous' }, `${n} fiche${n > 1 ? 's' : ''}${d ? ` · ${d} à revoir` : ''}`)),
            d ? h('button', { class: 'bouton petit', onclick: () => commencerSession(p.id) }, 'Réviser') : h('button', { class: 'bouton petit secondaire', onclick: () => ouvrirPaquet(p) }, 'Ouvrir'),
          );
        }))
        : videEtat('🃏', 'Crée ton premier paquet', 'Une question d’un côté, la réponse de l’autre. L’appli te les remontre juste avant que tu les oublies.'),
    ),
  );
}

// ---------------------------------------------------------------------
// À faire (chapitres à réviser + devoirs)
// ---------------------------------------------------------------------
function vueListe() {
  const matieres = listeMatieres(store.pronote);
  const taches = store.liste('taches').filter((t) => t.source !== 'pronote');
  const aFaire = taches.filter((t) => !t.fait).sort((a, b) => (a.echeance || '9999') < (b.echeance || '9999') ? -1 : 1);
  const faites = taches.filter((t) => t.fait).sort((a, b) => b.maj - a.maj).slice(0, 10);
  const devoirs = devoirsAVenir(21).filter((d) => d.source === 'pronote');

  const titre = h('input', { type: 'text', maxlength: '120', placeholder: 'Ex : Revoir le chapitre sur la croissance' });
  const matiere = h('select', {}, h('option', { value: '' }, 'Matière'), matieres.map((m) => h('option', { value: m.parent }, m.court)));
  const echeance = h('input', { type: 'date', value: '' });
  const ajouter = () => {
    if (!titre.value.trim()) return toast('Écris ce que tu veux réviser');
    store.ajouter('taches', { titre: titre.value.trim(), matiere: matiere.value || null, echeance: echeance.value || null, fait: false, source: 'perso' });
    toast('✅ Ajouté');
  };
  titre.addEventListener('keydown', (e) => { if (e.key === 'Enter') ajouter(); });

  const ligneTache = (t) => {
    const info = t.matiere ? infoMatiere(t.matiere) : null;
    return h('div', { class: `devoir ${t.fait ? 'fait' : ''}` },
      h('button', { class: `case ${t.fait ? 'cochee' : ''}`, 'aria-label': 'Fait', onclick: (e) => cocherAnime(e.currentTarget, e.currentTarget.closest('.devoir'), () => store.modifier('taches', t.id, { fait: !t.fait }), { retirer: !t.fait }) }, icone('coche', { epaisseur: '3' })),
      h('div', { class: 'flex-1' },
        h('div', { class: 'titre gras', style: { fontSize: '15px' } }, t.titre),
        h('div', { class: 'petit texte-2' }, [info ? info.court : null, t.echeance ? `pour le ${jourCourt(t.echeance)}` : null].filter(Boolean).join(' · ')),
      ),
      h('button', { class: 'bouton-icone', style: { width: '34px', height: '34px', boxShadow: 'none' }, 'aria-label': 'Supprimer', onclick: () => store.supprimer('taches', t.id) }, icone('croix')),
    );
  };

  return h('div', {},
    h('div', { class: 'carte anim' },
      h('div', { class: 'champ' }, titre),
      h('div', { class: 'deux-colonnes' }, matiere, echeance),
      h('button', { class: 'bouton plein', style: { marginTop: '10px' }, onclick: ajouter }, icone('plus'), 'Ajouter'),
    ),
    h('div', { class: 'carte anim', style: { '--i': 1 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, `À réviser (${aFaire.length})`)),
      aFaire.length ? aFaire.map(ligneTache) : h('p', { class: 'texte-2 petit' }, 'Rien pour l’instant. Ajoute les chapitres à revoir avant tes contrôles.'),
      faites.length ? h('details', { style: { marginTop: '8px' } }, h('summary', { class: 'petit texte-2 gras' }, `Terminées (${faites.length})`), faites.map(ligneTache)) : null,
    ),
    devoirs.length ? h('div', { class: 'carte anim', style: { '--i': 2 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, 'Devoirs Pronote')),
      devoirs.map((d) => h('div', { class: 'devoir' },
        h('button', { class: 'case', 'aria-label': 'Fait', onclick: (e) => cocherAnime(e.currentTarget, e.currentTarget.closest('.devoir'), () => basculerFait(d), { retirer: true }) }, icone('coche', { epaisseur: '3' })),
        h('div', { class: 'flex-1' },
          h('div', { class: 'titre gras ligne-flex', style: { fontSize: '15px', gap: '8px' } }, logoMatiere(d.matiere, 'petit'), d.titre, h('span', { class: 'texte-3 petit', style: { fontWeight: '500' } }, ` · ${jourCourt(d.pourLe)}`)),
          d.description ? h('div', { class: 'petit texte-2', style: { whiteSpace: 'pre-line' } }, d.description) : null,
        ),
      )),
    ) : null,
  );
}

// ---------------------------------------------------------------------
// Contrôles à venir
// ---------------------------------------------------------------------
export function planifierRevisions(c) {
  const info = infoMatiere(c.matiere);
  const deja = new Set(store.liste('evenements').filter((e) => e.controleId === c.id).map((e) => e.jour));
  const jours = planRevision(c).filter((j) => !deja.has(j));
  for (const jour of jours) {
    store.ajouter('evenements', {
      categorie: 'revision', titre: `Révision : ${nomControle(c)}`, matiere: c.matiere || null, jour,
      debut: '18:00', fin: '18:45', repetition: 'aucune', jusqua: null, couleur: null, lieu: '', note: '', exceptions: [], faits: [], controleId: c.id,
    });
  }
  toast(jours.length ? `🗓️ ${jours.length} séance${jours.length > 1 ? 's' : ''} de révision ajoutée${jours.length > 1 ? 's' : ''} (18 h – 18 h 45) dans ton agenda` : 'Tes révisions sont déjà planifiées ✓', 3500);
}

export function carteControle(c, naviguer, { compact = false, i = 0 } = {}) {
  const info = c.matiere ? infoMatiere(c.matiere) : { couleur: '#ef4444' };
  const prep = preparation(store.perso, c);
  const j = joursRestants(c.date);
  const rebours = j === 0 ? 'Aujourd’hui' : j === 1 ? 'Demain' : `J-${j}`;
  const urgence = j <= 1 ? 'urgent' : j <= 4 ? 'bientot' : '';
  const planifie = store.liste('evenements').some((e) => e.controleId === c.id);
  const barre = h('div', { style: { width: '0%', background: prep.pret ? 'var(--vert)' : undefined } });
  requestAnimationFrame(() => requestAnimationFrame(() => { barre.style.width = `${Math.round(prep.part * 100)}%`; }));
  const description = c.description && c.description.length > 140 ? `${c.description.slice(0, 140)}…` : c.description;
  return h('div', { class: `controle ${compact ? 'compact cliquable' : 'anim'}`, style: { '--i': i, '--couleur': info.couleur }, onclick: compact ? () => naviguer('#/revisions/controles') : null },
    h('div', { class: 'ligne-flex', style: { alignItems: 'flex-start', gap: '12px' } },
      c.matiere ? logoMatiere(info) : tuileEmoji('📝', '#ef4444'),
      h('div', { class: 'flex-1' },
        h('div', { class: 'titre' }, nomControle(c)),
        h('div', { class: 'sous' }, majuscule(jourLong(c.date))),
        !compact && description ? h('div', { class: 'petit texte-2', style: { marginTop: '4px', whiteSpace: 'pre-line' } }, description) : null,
      ),
      h('span', { class: `compte-rebours ${urgence}` }, rebours),
    ),
    h('div', { class: 'preparation' },
      h('div', { class: 'barre-progres' }, barre),
      h('div', { class: 'petit gras', style: { color: prep.pret ? 'var(--vert)' : 'var(--texte-2)' } },
        prep.pret ? (prep.manuel ? '✅ Prêt (coché par toi)' : '✅ Prêt ! Tu as bien révisé') : `${prep.minutes} / ${prep.objectif} min révisées`),
    ),
    compact ? null : h('div', { class: 'actions-controle' },
      h('button', { class: 'bouton petit', onclick: () => { minuteur.choisirMatiere(c.matiere || null); naviguer('#/revisions/pomodoro'); } }, '🍅 Réviser'),
      h('button', { class: 'bouton petit secondaire', onclick: () => planifierRevisions(c) }, planifie ? '✓ Planifié' : '🗓️ Planifier'),
      h('button', {
        class: 'bouton petit fantome',
        onclick: () => {
          store.definir('controles', c.id, { date: c.date, matiere: c.matiere, type: c.type, titre: c.titre, source: c.source, pretManuel: !prep.manuel });
          toast(prep.manuel ? 'D’accord, on continue de réviser 💪' : '✅ Noté : tu es prêt !');
        },
      }, prep.manuel ? 'Annuler « prêt »' : '✓ Je suis prêt'),
    ),
  );
}

function vueControles(naviguer) {
  const controles = detecterControles(store.pronote, store.perso);
  const prets = controles.filter((c) => preparation(store.perso, c).pret).length;
  return h('div', {},
    h('div', { class: 'banniere info anim' }, h('span', { style: { fontSize: '22px' } }, '🎯'), h('div', {},
      h('b', {}, 'Repérés tout seuls dans Pronote. '),
      'L’appli cherche « contrôle », « DS », « interro », « évaluation », « bac blanc »… dans tes devoirs et ton emploi du temps. Tu peux aussi en ajouter un dans l’Agenda (type « Contrôle »).')),
    controles.length ? h('p', { class: 'petit texte-2 gras', style: { margin: '0 2px 10px' } }, `${controles.length} à venir · ${prets} prêt${prets > 1 ? 's' : ''}. Chaque Pomodoro sur la matière remplit la jauge.`) : null,
    controles.length
      ? controles.map((c, i) => carteControle(c, naviguer, { i: Math.min(i + 1, 8) }))
      : h('div', { class: 'carte' }, videEtat('🎉', 'Aucun contrôle repéré', 'Rien de prévu dans tes devoirs Pronote pour le moment. Profites-en pour avancer tes fiches !',
        h('button', { class: 'bouton petit', onclick: () => naviguer('#/agenda?ajouter=1') }, '➕ Ajouter un contrôle'))),
    h('p', { class: 'centre texte-3 tres-petit', style: { marginTop: '6px' } }, 'Objectif de révision : environ 3 Pomodoros pour un contrôle, 4 pour un DS, 7 pour un bac blanc.'),
  );
}

// ---------------------------------------------------------------------
// Méthodes
// ---------------------------------------------------------------------
const METHODES = [
  ['🍅', 'La méthode Pomodoro', '25 minutes de concentration totale (téléphone en mode avion !), puis 5 minutes de pause. Après 4 pomodoros, une grande pause. Ton cerveau tient mieux la distance et tu procrastines moins.', ['Choisis UNE tâche précise avant de lancer le minuteur.', 'Pendant la pause : bouge, bois de l’eau, pas de réseaux sociaux.']],
  ['🃏', 'Les fiches et la répétition espacée', 'Tu revois une notion juste avant de l’oublier : 1 jour, 2 jours, 4 jours, 8 jours... C’est ce que fait l’onglet Fiches avec ses 5 boîtes.', ['Une seule idée par fiche, une question précise.', 'Pour le droit : définitions, conditions, conséquences.', 'Pour les langues : vocabulaire et expressions utiles.']],
  ['🧠', 'Se tester plutôt que relire', 'Relire donne l’impression de savoir. Se poser des questions (sans regarder le cours) est 2 à 3 fois plus efficace pour retenir.', ['Cache ton cours et écris tout ce dont tu te souviens.', 'Refais les exercices corrigés sans regarder la correction.']],
  ['📝', 'S’entraîner sur des sujets de bac', 'Pour le droit-éco, le management et la philo : fais des sujets en temps limité, puis compare avec un corrigé.', ['Commence par des parties de sujet (30 min), puis des sujets complets.', 'Note les erreurs qui reviennent et fais-en des fiches.']],
  ['👶', 'La technique de Feynman', 'Explique la notion avec des mots simples, comme à un enfant de 10 ans. Là où tu bloques, c’est ce qu’il faut retravailler.', ['Parfait pour l’économie et le management.']],
  ['🗺️', 'Les cartes mentales', 'Un mot clé au centre, des branches pour les idées principales, puis les détails. Idéal pour avoir une vue d’ensemble d’un chapitre.', []],
  ['📅', 'Planifier ses révisions', 'Mets tes créneaux de révision dans l’Agenda avec « Répéter chaque semaine ». Ce qui est planifié a beaucoup plus de chances d’être fait.', ['Commence par les matières prioritaires du Coach.', 'Préfère 4 × 30 min dans la semaine à 2 h la veille.']],
  ['😴', 'Sommeil, sport et écrans', 'Le cerveau range ce que tu as appris pendant la nuit. Le sport améliore la concentration. Évite les écrans juste avant de dormir.', []],
];

function vueMethodes() {
  return h('div', {}, METHODES.map(([e, t, p, liste], i) => h('details', { class: 'carte methode anim', style: { '--i': i } },
    h('summary', {}, h('span', { class: 'e' }, e), h('b', { class: 'flex-1' }, t), icone('bas')),
    h('p', {}, p),
    liste.length ? h('ul', {}, liste.map((x) => h('li', {}, x))) : null,
  )));
}

// ---------------------------------------------------------------------
export function afficher(racine, { params, naviguer }) {
  const parDefaut = detecterControles(store.pronote, store.perso).length ? 'controles' : 'pomodoro';
  const onglet = ONGLETS.some(([id]) => id === params[0]) ? params[0] : parDefaut;
  const vues = { controles: () => vueControles(naviguer), pomodoro: vuePomodoro, fiches: vueFiches, liste: vueListe, methodes: vueMethodes };
  remplir(racine, h('header', { class: 'entete' }, h('h1', {}, 'Révisions')),
    h('div', { class: 'puces', style: { marginBottom: '14px' } }, ONGLETS.map(([id, nom]) => h('button', {
      class: `puce ${id === onglet ? 'active' : ''}`, onclick: () => naviguer(`#/revisions/${id}`),
    }, nom))),
    vues[onglet](),
  );
}

export { classeNote };
