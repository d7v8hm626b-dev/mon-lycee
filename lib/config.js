'use strict';
// Réglages du serveur.
// - Sur ton PC : tout est créé automatiquement dans "config-locale.json" (à ne jamais partager).
// - En ligne : tout vient des variables d'environnement (SECRET_KEY, CODE_APPLI, ...).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hacherCode } = require('./securite');

const RACINE = path.join(__dirname, '..');
const FICHIER_LOCAL = path.join(RACINE, 'config-locale.json');

function lireLocal() {
  try {
    return JSON.parse(fs.readFileSync(FICHIER_LOCAL, 'utf8'));
  } catch {
    return {};
  }
}

function ecrireLocal(contenu) {
  fs.writeFileSync(FICHIER_LOCAL, JSON.stringify(contenu, null, 2), 'utf8');
}

function chargerConfig() {
  const env = process.env;
  const enLigne = Boolean(env.SECRET_KEY || env.RENDER || env.NODE_ENV === 'production');
  const demo = env.DEMO === '1';

  if (enLigne && !env.SECRET_KEY) {
    throw new Error('Il manque la variable SECRET_KEY (clé de chiffrement).');
  }

  let local = {};
  if (!enLigne) {
    local = lireLocal();
    let change = false;
    if (!local.cleSecrete) { local.cleSecrete = crypto.randomBytes(32).toString('hex'); change = true; }
    if (!local.cleCron) { local.cleCron = crypto.randomBytes(16).toString('hex'); change = true; }
    if (change) ecrireLocal(local);
  }

  const cleSecrete = env.SECRET_KEY || local.cleSecrete;

  // En ligne, le code vient de CODE_APPLI. Le "sel" est fixe pour que le cookie reste valable après un redémarrage.
  let codeHash = local.codeHash || null;
  if (env.CODE_APPLI) {
    const sel = crypto.createHash('sha256').update(`${cleSecrete}:sel-code`).digest().subarray(0, 16);
    codeHash = hacherCode(env.CODE_APPLI, sel);
  }

  return {
    enLigne,
    demo,
    port: Number(env.PORT) || 3000,
    hote: env.HOTE || (enLigne ? '0.0.0.0' : '127.0.0.1'),
    cleSecrete,
    cleCron: env.CRON_SECRET || local.cleCron,
    codeHash,
    codeModifiable: !env.CODE_APPLI,
    intervalleMinutes: Math.max(10, Number(env.INTERVALLE_MIN) || 10),
    dossierDonnees: env.DOSSIER_DONNEES || path.join(RACINE, demo ? 'donnees-demo' : 'donnees'),
    adresseBase: env.DATABASE_URL || null,
    adressePublique: (env.ADRESSE_PUBLIQUE || env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '') || null,
    vapidPublique: env.VAPID_PUBLIC_KEY || null,
    vapidPrivee: env.VAPID_PRIVATE_KEY || null,
    racine: RACINE,
    enregistrerCodeLocal(hash) {
      const contenu = lireLocal();
      contenu.codeHash = hash;
      ecrireLocal(contenu);
      this.codeHash = hash;
    },
  };
}

module.exports = { chargerConfig };
