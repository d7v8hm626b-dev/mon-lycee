// Données de l'appli : notes Pronote (lecture seule) + tes données perso (agenda, sport, fiches...).
// Tout est gardé dans le téléphone (pour marcher sans réseau) et envoyé au serveur.

import { idUnique } from './ui.js';

const CLE_CACHE = 'mon-lycee:cache:v1';

export const REGLAGES_DEFAUT = {
  theme: 'auto',
  pomodoro: { travail: 25, pause: 5, longue: 15, cycles: 4, son: true, objectifJour: 50 },
  sport: { objectifMinutes: 180 },
  objectifs: { ect: 14, gea: 12, eco: 12, aes: 11.5, droit: 13 },
  formations: ['ect', 'd2', 'gea', 'eco', 'aes', 'droit'],
  classe: { effectif: 30 },
  premiere: { matieres: {}, generale: null, eafEcrit: null, eafOral: null },
  agenda: { afficherCours: true, debut: 7, fin: 25 },
  notifs: { notes: true, cours: true, avance: 10, matin: true, heureMatin: '07:00', changements: true, controles: true, boost: true, agenda: true, boostFrequence: 'parfois', boostMoment: 'soir' },
  maj: 0,
};

function persoVide() {
  return { evenements: [], taches: [], seances: [], pomodoros: [], paquets: [], cartes: [], sessionsFiches: [], badges: [], controles: [], reglages: {} };
}

function fusionProfonde(base, ajout) {
  if (!ajout || typeof ajout !== 'object' || Array.isArray(ajout)) return ajout ?? base;
  const res = { ...base };
  for (const [k, v] of Object.entries(ajout)) {
    res[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) && v && typeof v === 'object' && !Array.isArray(v)
      ? fusionProfonde(base[k], v)
      : v;
  }
  return res;
}

class Store {
  constructor() {
    this.pronote = null;
    this.perso = persoVide();
    this.serveur = null;
    this.horsLigne = false;
    this.synchroEnCours = false;
    this.aEnvoyer = false;
    this.ecouteurs = new Set();
    this.minuteurEnvoi = null;
    this.notificationPrevue = false;
  }

  // ---------------- Abonnements ----------------
  abonner(fn) {
    this.ecouteurs.add(fn);
    return () => this.ecouteurs.delete(fn);
  }

  notifier() {
    if (this.notificationPrevue) return;
    this.notificationPrevue = true;
    requestAnimationFrame(() => {
      this.notificationPrevue = false;
      for (const fn of this.ecouteurs) fn();
    });
  }

  // ---------------- Cache local ----------------
  chargerCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CLE_CACHE) || 'null');
      if (c) {
        this.pronote = c.pronote || null;
        this.perso = { ...persoVide(), ...(c.perso || {}) };
        this.serveur = c.serveur || null;
        this.aEnvoyer = Boolean(c.aEnvoyer);
      }
    } catch {}
  }

  sauverCache() {
    try {
      localStorage.setItem(CLE_CACHE, JSON.stringify({ pronote: this.pronote, perso: this.perso, serveur: this.serveur, aEnvoyer: this.aEnvoyer }));
    } catch {}
  }

  viderCache() {
    localStorage.removeItem(CLE_CACHE);
    this.pronote = null;
    this.perso = persoVide();
  }

  // ---------------- Réseau ----------------
  async requete(methode, url, corps) {
    const reponse = await fetch(url, {
      method: methode,
      credentials: 'same-origin',
      headers: corps ? { 'Content-Type': 'application/json' } : {},
      body: corps ? JSON.stringify(corps) : undefined,
      cache: 'no-store',
    });
    let donnees = {};
    try { donnees = await reponse.json(); } catch {}
    if (reponse.status === 401 && url !== '/api/connexion') {
      window.dispatchEvent(new CustomEvent('deconnecte'));
    }
    if (!reponse.ok) {
      const e = new Error(donnees.erreur || `Erreur ${reponse.status}`);
      e.statut = reponse.status;
      e.donnees = donnees;
      throw e;
    }
    return donnees;
  }

  etat() { return this.requete('GET', '/api/etat'); }
  connexion(code) { return this.requete('POST', '/api/connexion', { code }); }
  creerCode(code) { return this.requete('POST', '/api/code-initial', { code }); }
  changerCode(ancien, nouveau) { return this.requete('POST', '/api/code-changer', { ancien, nouveau }); }

  async deconnexion() {
    try { await this.requete('POST', '/api/deconnexion'); } catch {}
    this.viderCache();
  }

  /** Récupère les dernières données du serveur (et envoie tes modifications en attente). */
  async rafraichir() {
    try {
      const d = await this.requete('GET', '/api/donnees');
      this.pronote = d.pronote;
      this.serveur = d.serveur;
      if (this.aEnvoyer) {
        await this.envoyer();
      } else {
        this.perso = { ...persoVide(), ...(d.perso || {}) };
      }
      this.horsLigne = false;
      this.sauverCache();
      this.notifier();
      return true;
    } catch (e) {
      if (e.statut === 401) throw e;
      this.horsLigne = true;
      this.notifier();
      return false;
    }
  }

  async synchroniserPronote() {
    if (this.synchroEnCours) return null;
    this.synchroEnCours = true;
    this.notifier();
    try {
      const d = await this.requete('POST', '/api/synchro');
      this.pronote = d.pronote;
      this.horsLigne = false;
      this.sauverCache();
      return d.resultat;
    } catch (e) {
      if (e.statut !== 401) this.horsLigne = true;
      return { ok: false, erreur: { message: 'Pas de connexion au serveur.' } };
    } finally {
      this.synchroEnCours = false;
      this.notifier();
    }
  }

  async lierPronote(qr, pin) {
    const d = await this.requete('POST', '/api/pronote/lier', { qr, pin });
    this.pronote = d.pronote;
    this.sauverCache();
    this.notifier();
    return d.resultat;
  }

  async envoyer() {
    clearTimeout(this.minuteurEnvoi);
    try {
      const avant = JSON.stringify(this.perso);
      const d = await this.requete('PUT', '/api/perso', { perso: this.perso });
      // Si tu as modifié quelque chose pendant l'envoi, on garde ta version et on renverra.
      if (JSON.stringify(this.perso) === avant) {
        this.perso = { ...persoVide(), ...d.perso };
        this.aEnvoyer = false;
      } else {
        this.programmerEnvoi();
      }
      this.horsLigne = false;
    } catch (e) {
      if (e.statut !== 401) this.horsLigne = true;
    }
    this.sauverCache();
    this.notifier();
  }

  programmerEnvoi() {
    clearTimeout(this.minuteurEnvoi);
    this.minuteurEnvoi = setTimeout(() => this.envoyer(), 900);
  }

  // ---------------- Données perso ----------------
  modifierPerso(fn) {
    fn(this.perso);
    this.aEnvoyer = true;
    this.sauverCache();
    this.notifier();
    this.programmerEnvoi();
  }

  liste(nom) {
    return (this.perso[nom] || []).filter((e) => !e.supprime);
  }

  ajouter(nom, objet) {
    const element = { id: idUnique(), cree: Date.now(), ...objet, maj: Date.now() };
    this.modifierPerso((p) => { p[nom] = [...(p[nom] || []), element]; });
    return element;
  }

  modifier(nom, id, changements) {
    this.modifierPerso((p) => {
      p[nom] = (p[nom] || []).map((e) => (e.id === id ? { ...e, ...changements, maj: Date.now() } : e));
    });
  }

  /** Crée ou remplace l'élément qui a cet identifiant. */
  definir(nom, id, objet) {
    this.modifierPerso((p) => {
      const liste = p[nom] || [];
      const i = liste.findIndex((e) => e.id === id);
      const element = { ...(i >= 0 && !liste[i].supprime ? liste[i] : { cree: Date.now() }), ...objet, id, maj: Date.now() };
      delete element.supprime;
      p[nom] = i >= 0 ? liste.map((e, k) => (k === i ? element : e)) : [...liste, element];
    });
  }

  trouver(nom, id) {
    return this.liste(nom).find((e) => e.id === id) || null;
  }

  supprimer(nom, id) {
    this.modifierPerso((p) => {
      p[nom] = (p[nom] || []).map((e) => (e.id === id ? { id: e.id, supprime: true, maj: Date.now() } : e));
    });
  }

  reglages() {
    return fusionProfonde(REGLAGES_DEFAUT, this.perso.reglages || {});
  }

  changerReglages(changements) {
    this.modifierPerso((p) => {
      p.reglages = { ...fusionProfonde(this.reglages(), changements), maj: Date.now() };
    });
  }
}

export const store = new Store();
