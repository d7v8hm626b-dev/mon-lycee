// Minuteur Pomodoro : il continue même si tu changes d'onglet ou fermes l'appli
// (on garde l'heure de fin, pas un compte à rebours).

import { store } from './store.js';
import { jouerSon, toast, confettis, debloquerSon } from './ui.js';
import { infoMatiere } from './matieres.js';

const CLE = 'mon-lycee:minuteur:v1';

function charger() {
  try {
    return JSON.parse(localStorage.getItem(CLE) || 'null');
  } catch {
    return null;
  }
}

const etat = charger() || { mode: 'travail', enMarche: false, fin: null, restant: null, cycle: 0, matiere: null, debutTravail: null };

function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch {}
}

/** Le serveur enverra une notification à la fin, même si le téléphone est verrouillé. */
function prevenirServeur() {
  const corps = etat.enMarche
    ? { fin: etat.fin, mode: etat.mode, matiere: etat.matiere ? infoMatiere(etat.matiere).nomParent : null }
    : { fin: null };
  store.requete('POST', '/api/minuteur', corps).catch(() => {});
}

function dureeMode(mode) {
  const r = store.reglages().pomodoro;
  return (mode === 'travail' ? r.travail : mode === 'pause' ? r.pause : r.longue) * 60000;
}

let verrouEcran = null;
async function garderEcranAllume(oui) {
  try {
    if (oui && 'wakeLock' in navigator && !verrouEcran) verrouEcran = await navigator.wakeLock.request('screen');
    if (!oui && verrouEcran) { await verrouEcran.release(); verrouEcran = null; }
  } catch { verrouEcran = null; }
}

export const NOMS_MODES = { travail: 'Concentration', pause: 'Petite pause', longue: 'Grande pause' };

export const minuteur = {
  etat,
  restantMs() {
    if (etat.enMarche) return Math.max(0, etat.fin - Date.now());
    return etat.restant ?? dureeMode(etat.mode);
  },
  totalMs() {
    return dureeMode(etat.mode);
  },
  demarrer() {
    debloquerSon();
    if (etat.enMarche) return;
    etat.fin = Date.now() + this.restantMs();
    etat.enMarche = true;
    if (etat.mode === 'travail' && !etat.debutTravail) etat.debutTravail = Date.now();
    sauver();
    garderEcranAllume(true);
    prevenirServeur();
    store.notifier();
  },
  pause() {
    if (!etat.enMarche) return;
    etat.restant = Math.max(0, etat.fin - Date.now());
    etat.enMarche = false;
    etat.fin = null;
    sauver();
    garderEcranAllume(false);
    prevenirServeur();
    store.notifier();
  },
  reinitialiser() {
    etat.enMarche = false;
    etat.fin = null;
    etat.restant = null;
    etat.debutTravail = null;
    sauver();
    garderEcranAllume(false);
    prevenirServeur();
    store.notifier();
  },
  changerMode(mode) {
    etat.mode = mode;
    this.reinitialiser();
  },
  choisirMatiere(matiere) {
    etat.matiere = matiere || null;
    sauver();
    store.notifier();
  },
  passer() {
    this.terminer(false);
  },
  verifier() {
    if (etat.enMarche && Date.now() >= etat.fin) this.terminer(true);
  },
  terminer(complet) {
    const modeFini = etat.mode;
    const r = store.reglages().pomodoro;
    if (modeFini === 'travail' && complet) {
      const duree = Math.round(dureeMode('travail') / 60000);
      store.ajouter('pomodoros', { debut: etat.debutTravail || Date.now() - duree * 60000, duree, matiere: etat.matiere || null });
      etat.cycle += 1;
    }
    if (modeFini === 'travail') etat.mode = etat.cycle > 0 && etat.cycle % r.cycles === 0 ? 'longue' : 'pause';
    else etat.mode = 'travail';
    etat.enMarche = false;
    etat.fin = null;
    etat.restant = null;
    etat.debutTravail = null;
    sauver();
    garderEcranAllume(false);
    prevenirServeur();
    if (complet) {
      if (r.son) jouerSon('fin');
      if (modeFini === 'travail') {
        toast('🍅 Pomodoro terminé ! Pause bien méritée.');
        confettis(40);
      } else toast('⏰ Pause finie, on s’y remet ?');
    }
    store.notifier();
  },
};

export function formatChrono(ms) {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
