'use strict';
// Code d'accès de l'appli, cookie de connexion signé et anti-devinette.

const crypto = require('crypto');

const DUREE_CONNEXION_JOURS = 30;

function hacherCode(code, sel = crypto.randomBytes(16)) {
  const empreinte = crypto.scryptSync(String(code), sel, 32);
  return `scrypt$${sel.toString('hex')}$${empreinte.toString('hex')}`;
}

function verifierCode(code, stocke) {
  if (!stocke || typeof code !== 'string') return false;
  const [type, selHex, empreinteHex] = stocke.split('$');
  if (type !== 'scrypt' || !selHex || !empreinteHex) return false;
  const attendu = Buffer.from(empreinteHex, 'hex');
  const calcule = crypto.scryptSync(code, Buffer.from(selHex, 'hex'), attendu.length);
  return crypto.timingSafeEqual(attendu, calcule);
}

function signer(cle, texte) {
  return crypto.createHmac('sha256', cle).update(texte).digest('base64url');
}

/** Le cookie dépend du code : si tu changes de code, les anciens appareils sont déconnectés. */
function creerJetonConnexion(secret, codeHash) {
  const expiration = Date.now() + DUREE_CONNEXION_JOURS * 24 * 3600 * 1000;
  const cle = crypto.createHash('sha256').update(`${secret}:cookie:${codeHash}`).digest();
  return `${expiration}.${signer(cle, String(expiration))}`;
}

function verifierJetonConnexion(jeton, secret, codeHash) {
  if (!jeton || !codeHash) return false;
  const [expiration, signature] = String(jeton).split('.');
  if (!expiration || !signature || Number(expiration) < Date.now()) return false;
  const cle = crypto.createHash('sha256').update(`${secret}:cookie:${codeHash}`).digest();
  const attendu = Buffer.from(signer(cle, expiration));
  const recu = Buffer.from(signature);
  return attendu.length === recu.length && crypto.timingSafeEqual(attendu, recu);
}

/** Après 5 erreurs, l'appli se bloque quelques minutes (de plus en plus longtemps). */
class AntiDevinette {
  constructor() {
    this.echecs = 0;
    this.bloqueJusqua = 0;
  }

  secondesRestantes() {
    return Math.max(0, Math.ceil((this.bloqueJusqua - Date.now()) / 1000));
  }

  echec() {
    this.echecs += 1;
    if (this.echecs >= 5) {
      const minutes = Math.min(60, 2 ** (this.echecs - 5));
      this.bloqueJusqua = Date.now() + minutes * 60 * 1000;
    }
  }

  succes() {
    this.echecs = 0;
    this.bloqueJusqua = 0;
  }
}

function lireCookies(entete = '') {
  const res = {};
  for (const morceau of entete.split(';')) {
    const i = morceau.indexOf('=');
    if (i > 0) res[morceau.slice(0, i).trim()] = decodeURIComponent(morceau.slice(i + 1).trim());
  }
  return res;
}

module.exports = {
  DUREE_CONNEXION_JOURS,
  hacherCode,
  verifierCode,
  creerJetonConnexion,
  verifierJetonConnexion,
  AntiDevinette,
  lireCookies,
};
