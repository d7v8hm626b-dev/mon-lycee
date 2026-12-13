'use strict';
// Tes données personnelles (agenda, sport, fiches, pomodoros...).
// Chaque élément a un "id" et une date de modification "maj" : en cas de modification
// sur deux appareils, la version la plus récente gagne. Un élément supprimé garde
// "supprime: true" quelque temps pour que la suppression arrive partout.

const COLLECTIONS = ['evenements', 'taches', 'seances', 'pomodoros', 'paquets', 'cartes', 'sessionsFiches', 'badges', 'controles'];
const MAX_PAR_COLLECTION = 5000;
const DUREE_GARDE_SUPPRIMES = 60 * 24 * 3600 * 1000;

function nettoyer(v, profondeur = 0) {
  if (profondeur > 5) return null;
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return v.slice(0, 4000);
  if (Array.isArray(v)) return v.slice(0, 300).map((x) => nettoyer(x, profondeur + 1));
  if (typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v).slice(0, 80)) {
      if (/^[\w-]{1,40}$/.test(k)) o[k] = nettoyer(x, profondeur + 1);
    }
    return o;
  }
  return null;
}

function nettoyerElement(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || e.id.length > 80) return null;
  const o = nettoyer(e);
  o.maj = Number(e.maj) || 0;
  return o;
}

function fusionnerPerso(serveur = {}, client = {}) {
  const resultat = {};
  const maintenant = Date.now();
  for (const nom of COLLECTIONS) {
    const parId = new Map();
    for (const e of Array.isArray(serveur[nom]) ? serveur[nom] : []) parId.set(e.id, e);
    for (const brut of Array.isArray(client[nom]) ? client[nom] : []) {
      const e = nettoyerElement(brut);
      if (!e) continue;
      const existant = parId.get(e.id);
      if (!existant || e.maj >= (existant.maj || 0)) parId.set(e.id, e);
    }
    resultat[nom] = [...parId.values()]
      .filter((e) => !(e.supprime && maintenant - (e.maj || 0) > DUREE_GARDE_SUPPRIMES))
      .slice(-MAX_PAR_COLLECTION);
  }
  const rs = serveur.reglages && typeof serveur.reglages === 'object' ? serveur.reglages : null;
  const rc = client.reglages && typeof client.reglages === 'object' ? nettoyer(client.reglages) : null;
  if (!rs) resultat.reglages = rc || {};
  else if (!rc) resultat.reglages = rs;
  else resultat.reglages = (Number(rc.maj) || 0) >= (Number(rs.maj) || 0) ? rc : rs;
  return resultat;
}

module.exports = { fusionnerPerso, COLLECTIONS };
