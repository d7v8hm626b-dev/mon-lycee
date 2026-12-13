// Point de départ de l'appli : code d'accès, navigation entre les onglets, thème, mises à jour.

import { h, remplir, majuscule, icone, toast, confettis, activerAnimations, jouerSon, fmt } from './ui.js';
import { infoMatiere } from './matieres.js';
import { store } from './store.js';
import { ecranCode } from './vues/verrou.js';
import * as accueil from './vues/accueil.js';
import * as notes from './vues/notes.js';
import * as agenda from './vues/agenda.js';
import * as revisions from './vues/revisions.js';
import * as sport from './vues/sport.js';
import * as reglages from './vues/reglages.js';
import { etatBadges } from './gamification.js';
import { controlesAMemoriser } from './controles.js';
import { minuteur, formatChrono } from './minuteur.js';

const VUES = { accueil, notes, agenda, revisions, sport, reglages };
const NAV = [
  ['accueil', 'Accueil', 'accueil'],
  ['notes', 'Notes', 'notes'],
  ['agenda', 'Agenda', 'agenda'],
  ['revisions', 'Révisions', 'revisions'],
  ['sport', 'Sport', 'sport'],
];

const ecran = document.getElementById('ecran');
let principal = null;
let barreNav = null;
let miniMinuteur = null;
let routePrecedente = null;
let appliLancee = false;

// ---------------------------------------------------------------------
// Thème clair / sombre
// ---------------------------------------------------------------------
const requeteSombre = matchMedia('(prefers-color-scheme: dark)');
function appliquerTheme() {
  const choix = store.reglages().theme;
  const sombre = choix === 'sombre' || (choix === 'auto' && requeteSombre.matches);
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', sombre ? '#0B0C12' : '#F3F4FA');
}
requeteSombre.addEventListener('change', appliquerTheme);

// ---------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------
function lireRoute() {
  const brut = location.hash.replace(/^#\/?/, '') || 'accueil';
  const [chemin, requete] = brut.split('?');
  const [vue, ...params] = chemin.split('/').filter(Boolean);
  return { vue: VUES[vue] ? vue : 'accueil', params, requete: new URLSearchParams(requete || ''), brut };
}

export function naviguer(hash) {
  if (location.hash === hash) rendre(true);
  else location.hash = hash;
}

// ---------------------------------------------------------------------
// Nouvelles notes depuis ta dernière visite : petit message (et confettis si c'est bien !)
// ---------------------------------------------------------------------
const CLE_NOTES_VUES = 'mon-lycee:notes-vues-jusqua';
function annoncerNouvellesNotes() {
  const notes = store.pronote?.notes || [];
  if (!notes.length) return 0;
  const plusRecente = notes.reduce((max, n) => (n.vueLe && n.vueLe > max ? n.vueLe : max), '');
  const dejaVu = localStorage.getItem(CLE_NOTES_VUES);
  localStorage.setItem(CLE_NOTES_VUES, dejaVu && dejaVu > plusRecente ? dejaVu : plusRecente);
  if (!dejaVu) return 0; // première fois sur cet appareil : on ne fait rien
  const nouvelles = notes.filter((n) => n.vueLe && n.vueLe > dejaVu && n.valeur != null);
  if (!nouvelles.length) return 0;
  const sur20 = (n) => (n.valeur / (n.sur || 20)) * 20;
  const meilleure = Math.max(...nouvelles.map(sur20));
  if (nouvelles.length === 1) {
    const n = nouvelles[0];
    const v = sur20(n);
    const emoji = v >= 16 ? '🔥' : v >= 14 ? '🎉' : v >= 12 ? '👍' : v >= 10 ? '🙂' : '💪';
    toast(`${emoji} Nouvelle note en ${infoMatiere(n.matiere).court} : ${fmt(n.valeur)}/${fmt(n.sur)}`, 4500);
  } else {
    toast(`📬 ${nouvelles.length} nouvelles notes ! Va voir dans Notes.`, 4500);
  }
  if (meilleure >= 14) {
    confettis();
    jouerSon('fin');
  }
  return nouvelles.length;
}

function boutonSynchro() {
  const b = h('button', {
    class: `bouton-icone ${store.synchroEnCours ? 'tourne' : ''}`,
    'aria-label': 'Mettre à jour depuis Pronote',
    onclick: async () => {
      const r = await store.synchroniserPronote();
      if (!r) return;
      if (r.ok) {
        if (!annoncerNouvellesNotes()) toast(r.deja ? 'Déjà à jour ✓' : 'Notes à jour ✓');
      }
      else toast(`⚠️ ${r.erreur?.message || 'Mise à jour impossible'}`, 4500);
    },
  }, icone('rafraichir'));
  return b;
}

function construireNav() {
  return h('nav', { class: 'nav', 'aria-label': 'Navigation' },
    h('div', { class: 'nav-interieur' }, NAV.map(([id, nom, ic]) => h('a', { href: `#/${id}`, 'data-vue': id }, icone(ic), nom))));
}

function mettreAJourNav(vue) {
  for (const a of barreNav.querySelectorAll('a')) {
    a.classList.toggle('actif', a.dataset.vue === vue);
    a.setAttribute('aria-current', a.dataset.vue === vue ? 'page' : 'false');
  }
}

function rendre(nouvelleRoute = false) {
  if (!principal) return;
  const route = lireRoute();
  const changement = nouvelleRoute || route.brut !== routePrecedente;
  const defilement = window.scrollY;
  activerAnimations(changement);
  principal.classList.toggle('sans-anim', !changement);
  try {
    VUES[route.vue].afficher(principal, { params: route.params, requete: route.requete, naviguer, boutonSynchro, changement });
  } catch (e) {
    console.error(e);
    principal.replaceChildren(h('div', { class: 'carte' }, h('h2', {}, 'Oups…'), h('p', { class: 'texte-2' }, `Un problème d’affichage : ${e.message}`)));
  }
  mettreAJourNav(route.vue === 'reglages' ? 'accueil' : route.vue);
  if (changement) window.scrollTo(0, 0);
  else window.scrollTo(0, defilement);
  routePrecedente = route.brut;
  dessinerMiniMinuteur(route.vue);
}

function dessinerMiniMinuteur(vue) {
  const actif = minuteur.etat.enMarche && !(vue === 'revisions' && (lireRoute().params[0] || 'pomodoro') === 'pomodoro');
  miniMinuteur.classList.toggle('masque', !actif);
  if (actif) miniMinuteur.replaceChildren('🍅 ', formatChrono(minuteur.restantMs()));
}

// ---------------------------------------------------------------------
// Badges débloqués
// ---------------------------------------------------------------------
function memoriserControles() {
  const changements = controlesAMemoriser(store.pronote, store.perso);
  if (!changements.length) return;
  store.modifierPerso((p) => {
    const maintenant = Date.now();
    const parId = new Map((p.controles || []).map((c) => [c.id, c]));
    for (const ch of changements) {
      const ancien = parId.get(ch.id);
      parId.set(ch.id, ch.supprime ? { id: ch.id, supprime: true, maj: maintenant } : { ...(ancien && !ancien.supprime ? ancien : { cree: maintenant }), ...ch, maj: maintenant });
    }
    p.controles = [...parId.values()];
  });
}

function verifierBadges() {
  if (!store.pronote) return;
  memoriserControles();
  const obtenus = etatBadges(store.pronote, store.perso, store.reglages()).filter((b) => b.obtenu);
  const connus = new Set(store.liste('badges').map((b) => b.id));
  const nouveaux = obtenus.filter((b) => !connus.has(b.id));
  if (!nouveaux.length) return;
  const premiereFois = !connus.has('_init');
  store.modifierPerso((p) => {
    const maintenant = Date.now();
    p.badges = [...(p.badges || []), ...nouveaux.map((b) => ({ id: b.id, date: maintenant, maj: maintenant })), ...(premiereFois ? [{ id: '_init', maj: maintenant }] : [])];
  });
  if (!premiereFois) {
    for (const b of nouveaux.slice(0, 2)) toast(`${b.emoji} Nouveau badge : ${b.titre} !`, 3500);
    confettis();
  }
}

// ---------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------
function lancerAppli() {
  if (!appliLancee) {
    appliLancee = true;
    store.abonner(() => {
      appliquerTheme();
      rendre();
    });
    window.addEventListener('hashchange', () => rendre(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        minuteur.verifier();
        store.rafraichir().then(() => { annoncerNouvellesNotes(); verifierBadges(); }).catch(() => {});
      }
    });
    setInterval(() => {
      minuteur.verifier();
      if (minuteur.etat.enMarche && miniMinuteur && !miniMinuteur.classList.contains('masque')) {
        miniMinuteur.replaceChildren('🍅 ', formatChrono(minuteur.restantMs()));
      }
    }, 1000);
    setInterval(() => {
      if (document.visibilityState === 'visible') store.rafraichir().then(verifierBadges).catch(() => {});
    }, 5 * 60 * 1000);
  }
  ecran.className = '';
  principal = h('main', { class: 'appli' });
  barreNav = construireNav();
  miniMinuteur = h('button', { class: 'pomodoro-mini masque', onclick: () => naviguer('#/revisions/pomodoro') });
  remplir(ecran, principal, miniMinuteur, barreNav);
  rendre(true);
  store.rafraichir().then(() => {
    minuteur.verifier();
    annoncerNouvellesNotes();
    verifierBadges();
  }).catch(() => {});
}

function ecranMessage(titre, texte, action) {
  ecran.className = 'ecran-chargement';
  remplir(ecran, h('div', { class: 'logo-chargement', style: { animation: 'none' } }),
    h('h2', {}, titre),
    h('p', { class: 'texte-2 centre', style: { maxWidth: '320px' } }, texte),
    action || null,
  );
}

async function demarrer() {
  store.chargerCache();
  appliquerTheme();
  let etat = null;
  try {
    etat = await store.etat();
  } catch {
    etat = null;
  }
  if (!etat) {
    if (store.pronote) {
      store.horsLigne = true;
      return lancerAppli();
    }
    return ecranMessage('Pas de connexion', 'Impossible de joindre le serveur de l’appli. Vérifie ta connexion internet.',
      h('button', { class: 'bouton', onclick: () => location.reload() }, 'Réessayer'));
  }
  if (etat.erreurConfig) return ecranMessage('Serveur à configurer', etat.erreurConfig);
  if (etat.codeACreer) return ecranCode(ecran, { creation: true, surSucces: lancerAppli });
  if (!etat.connecte) return ecranCode(ecran, { surSucces: lancerAppli });
  lancerAppli();
}

window.addEventListener('deconnecte', () => {
  principal = null;
  ecranCode(ecran, { surSucces: lancerAppli });
});

// Service worker : appli hors ligne + mises à jour + notifications.
// Quand une nouvelle version est mise en ligne, l'appli se recharge toute seule.
if ('serviceWorker' in navigator) {
  const avaitDejaUneVersion = Boolean(navigator.serviceWorker.controller);
  let rechargee = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!avaitDejaUneVersion || rechargee) return;
    rechargee = true;
    toast('✨ Nouvelle version : rechargement…', 1500);
    setTimeout(() => location.reload(), 600);
  });
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(() => {});
}

demarrer();

export { verifierBadges };
