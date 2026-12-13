'use strict';
// =====================================================================
//  Mon appli de lycée — le serveur
//  Lancer sur ton PC :   node serveur.js         (puis ouvrir http://localhost:3000)
//  Version de démo   :   node serveur.js --demo  (faux Pronote, pour essayer)
// =====================================================================

if (process.argv.includes('--demo')) process.env.DEMO = '1';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const { chargerConfig } = require('./lib/config');
const { creerStockage } = require('./lib/stockage');
const { SynchroPronote } = require('./lib/pronote');
const { fusionnerPerso } = require('./lib/perso');
const { Notifications } = require('./lib/notifications');
const securite = require('./lib/securite');
const { heureParis } = require('./lib/outils');
const { Rappels, preferences } = require('./lib/rappels');

const VERSION = require('./package.json').version;
const config = chargerConfig();
const stockage = creerStockage(config);
const bibliotheque = config.demo ? require('./lib/demo') : require('@blockshub/pawnote-lts');
const synchro = new SynchroPronote({ stockage, bibliotheque });
const notifications = new Notifications({ synchro, config });
synchro.surNouvellesNotes((nouvelles, etat) => (preferences(etat).notes ? notifications.nouvellesNotes(nouvelles, etat) : null));
const rappels = new Rappels({ synchro, notifications });
synchro.surChangementEdt((ancien, nouveau) => rappels.changements(ancien, nouveau));
synchro.surNouveauBulletin((b, etat) => (preferences(etat).notes ? notifications.nouveauBulletin(b, etat) : null));
const antiDevinette = new securite.AntiDevinette();

const DOSSIER_PUBLIC = path.join(__dirname, 'public');
const FICHIER_SESSION_TEST = path.join(__dirname, 'session-secrete.json');
const NOM_COOKIE = 'mn_session';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const EN_TETES = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(self)',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "connect-src 'self'",
    "font-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "media-src 'self' data: blob:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
  ...(config.enLigne ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
};

// ---------------------------------------------------------------------
// Petits outils HTTP
// ---------------------------------------------------------------------

function json(res, statut, objet, entetes = {}) {
  res.writeHead(statut, {
    ...EN_TETES,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...entetes,
  });
  res.end(JSON.stringify(objet));
}

function lireCorps(req, max = 4 * 1024 * 1024) {
  return new Promise((ok, ko) => {
    const morceaux = [];
    let taille = 0;
    req.on('data', (m) => {
      taille += m.length;
      if (taille > max) {
        ko(Object.assign(new Error('Données trop grosses'), { statut: 413 }));
        req.destroy();
      } else morceaux.push(m);
    });
    req.on('end', () => {
      if (!morceaux.length) return ok({});
      try {
        ok(JSON.parse(Buffer.concat(morceaux).toString('utf8')));
      } catch {
        ko(Object.assign(new Error('JSON invalide'), { statut: 400 }));
      }
    });
    req.on('error', ko);
  });
}

function estLocal(req) {
  const ip = req.socket.remoteAddress || '';
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip);
}

function enHttps(req) {
  return config.enLigne || req.headers['x-forwarded-proto'] === 'https';
}

function cookie(req, valeur, maxAgeSecondes) {
  return `${NOM_COOKIE}=${valeur}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSecondes}${enHttps(req) ? '; Secure' : ''}`;
}

/** Ce qui rend le cookie valable : le code + un numéro qui change quand on déconnecte tous les appareils. */
function empreinteCode() {
  if (!config.codeHash) return null;
  const generation = synchro.etat.generationCookie || 0;
  return generation ? `${config.codeHash}:${generation}` : config.codeHash;
}

function nomAppareil(req) {
  const ua = String(req.headers['user-agent'] || '');
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'PC Windows';
  if (/Macintosh|Mac OS X/.test(ua)) return 'Mac';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Appareil inconnu';
}

/** Garde la trace des 30 dernières tentatives de connexion (date, appareil, code bon ou faux). */
async function noterConnexion(req, ok) {
  const liste = Array.isArray(synchro.etat.connexions) ? synchro.etat.connexions : [];
  liste.unshift({ date: new Date().toISOString(), appareil: nomAppareil(req), ok });
  synchro.etat.connexions = liste.slice(0, 30);
  await synchro.sauver();
}

function estConnecte(req) {
  const cookies = securite.lireCookies(req.headers.cookie || '');
  return securite.verifierJetonConnexion(cookies[NOM_COOKIE], config.cleSecrete, empreinteCode());
}

/** Refuse les requêtes envoyées par un autre site (protection CSRF). */
function origineAutorisee(req) {
  const origine = req.headers.origin;
  if (!origine) return true;
  try {
    return new URL(origine).host === req.headers.host;
  } catch {
    return false;
  }
}

function attendre(ms) {
  return new Promise((ok) => setTimeout(ok, ms));
}

// ---------------------------------------------------------------------
// Routes de l'API
// ---------------------------------------------------------------------

function infosServeur() {
  return {
    version: VERSION,
    demo: config.demo,
    enLigne: config.enLigne,
    intervalleMinutes: config.intervalleMinutes,
    codeModifiable: config.codeModifiable && !config.enLigne,
    stockage: config.adresseBase ? 'base' : 'fichier',
  };
}

const routes = {
  'GET /api/etat': async (req, res) => {
    json(res, 200, {
      ...infosServeur(),
      codeDefini: Boolean(config.codeHash),
      codeACreer: !config.codeHash && !config.enLigne && estLocal(req),
      erreurConfig: !config.codeHash && config.enLigne ? 'Il manque la variable CODE_APPLI sur le serveur.' : null,
      connecte: estConnecte(req),
    });
  },

  'POST /api/code-initial': async (req, res) => {
    if (config.codeHash || config.enLigne || !estLocal(req)) return json(res, 403, { erreur: 'Le code est déjà défini.' });
    const { code } = await lireCorps(req);
    if (!/^\d{6,12}$/.test(String(code || ''))) return json(res, 400, { erreur: 'Choisis un code de 6 à 12 chiffres.' });
    config.enregistrerCodeLocal(securite.hacherCode(String(code)));
    const jeton = securite.creerJetonConnexion(config.cleSecrete, empreinteCode());
    json(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, jeton, securite.DUREE_CONNEXION_JOURS * 86400) });
  },

  'POST /api/connexion': async (req, res) => {
    const attente = antiDevinette.secondesRestantes();
    if (attente > 0) return json(res, 429, { erreur: `Trop d’essais. Réessaie dans ${Math.ceil(attente / 60)} min.`, attente });
    const { code } = await lireCorps(req);
    if (config.codeHash && securite.verifierCode(String(code || ''), config.codeHash)) {
      antiDevinette.succes();
      await noterConnexion(req, true);
      const jeton = securite.creerJetonConnexion(config.cleSecrete, empreinteCode());
      return json(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, jeton, securite.DUREE_CONNEXION_JOURS * 86400) });
    }
    antiDevinette.echec();
    await noterConnexion(req, false);
    await attendre(500);
    const bloque = antiDevinette.secondesRestantes();
    json(res, 401, {
      erreur: bloque ? `Code incorrect. Appli bloquée ${Math.ceil(bloque / 60)} min.` : 'Code incorrect.',
      attente: bloque,
    });
  },

  'POST /api/deconnexion': async (req, res) => {
    json(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, '', 0) });
  },

  'POST /api/code-changer': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    if (!config.codeModifiable || config.enLigne) {
      return json(res, 403, { erreur: 'En ligne, le code se change dans la variable CODE_APPLI du serveur.' });
    }
    const { ancien, nouveau } = await lireCorps(req);
    if (!securite.verifierCode(String(ancien || ''), config.codeHash)) return json(res, 400, { erreur: 'Ancien code incorrect.' });
    if (!/^\d{6,12}$/.test(String(nouveau || ''))) return json(res, 400, { erreur: 'Choisis un code de 6 à 12 chiffres.' });
    config.enregistrerCodeLocal(securite.hacherCode(String(nouveau)));
    const jeton = securite.creerJetonConnexion(config.cleSecrete, empreinteCode());
    json(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, jeton, securite.DUREE_CONNEXION_JOURS * 86400) });
  },

  'GET /api/donnees': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    json(res, 200, { pronote: synchro.pourNavigateur(), perso: synchro.etat.perso || {}, serveur: infosServeur() });
  },

  'POST /api/synchro': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const derniere = Date.parse(synchro.etat.synchro.tentative || 0) || 0;
    let resultat = { ok: true, deja: true };
    if (Date.now() - derniere > 45 * 1000) resultat = await synchro.synchroniser();
    apresSynchro(resultat);
    json(res, 200, { resultat, pronote: synchro.pourNavigateur() });
  },

  'PUT /api/perso': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const { perso } = await lireCorps(req);
    if (!perso || typeof perso !== 'object') return json(res, 400, { erreur: 'Données manquantes' });
    synchro.etat.perso = fusionnerPerso(synchro.etat.perso || {}, perso);
    await synchro.sauver();
    json(res, 200, { perso: synchro.etat.perso });
  },

  'POST /api/pronote/lier': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const { qr, pin } = await lireCorps(req);
    const qrValide = qr && typeof qr === 'object' && typeof qr.url === 'string' && typeof qr.jeton === 'string' && typeof qr.login === 'string';
    if (!qrValide) return json(res, 400, { erreur: 'Ce QR code ne vient pas de Pronote.' });
    if (!/^\d{4}$/.test(String(pin || ''))) return json(res, 400, { erreur: 'Le code Pronote fait 4 chiffres.' });
    const resultat = await synchro.lier(qr, String(pin));
    json(res, 200, { resultat, pronote: synchro.pourNavigateur() });
  },

  // --- Sécurité : dernières connexions, déconnecter les autres appareils ---
  'GET /api/securite': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    json(res, 200, { connexions: (synchro.etat.connexions || []).slice(0, 15), cetAppareil: nomAppareil(req) });
  },

  'POST /api/securite/deconnecter-tout': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    synchro.etat.generationCookie = (synchro.etat.generationCookie || 0) + 1;
    await synchro.sauver();
    // Cet appareil-ci reste connecté avec un cookie tout neuf.
    const jeton = securite.creerJetonConnexion(config.cleSecrete, empreinteCode());
    json(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, jeton, securite.DUREE_CONNEXION_JOURS * 86400) });
  },

  // --- Minuteur Pomodoro : prévenir le serveur pour la notification de fin ---
  'POST /api/minuteur': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const { fin, mode, matiere } = await lireCorps(req, 16 * 1024);
    const finNombre = Number(fin);
    synchro.etat.minuteur = fin && Number.isFinite(finNombre) && ['travail', 'pause', 'longue'].includes(mode)
      ? { fin: finNombre, mode, matiere: matiere ? String(matiere).slice(0, 60) : null }
      : null;
    await synchro.sauver();
    programmerFinMinuteur();
    json(res, 200, { ok: true });
  },

  // --- Notifications ---
  'GET /api/push/cle': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    json(res, 200, { cle: await notifications.clePublique(), appareils: notifications.abonnements().length });
  },

  'POST /api/push/abonner': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const { abonnement, appareil } = await lireCorps(req, 64 * 1024);
    await notifications.abonner(abonnement, appareil);
    json(res, 200, { ok: true, appareils: notifications.abonnements().length });
  },

  'POST /api/push/desabonner': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const { endpoint } = await lireCorps(req, 64 * 1024);
    await notifications.desabonner(String(endpoint || ''));
    json(res, 200, { ok: true });
  },

  'POST /api/push/test': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    const r = await notifications.envoyer({ titre: '🔔 Notifications activées !', corps: 'Tu seras prévenu de tes nouvelles notes, de tes prochains cours et de tes contrôles.', url: '/#/accueil', tag: 'test' });
    json(res, 200, r);
  },

  'POST /api/push/boost': async (req, res, { connecte }) => {
    if (!connecte) return json(res, 401, { erreur: 'Non connecté' });
    json(res, 200, await notifications.envoyer(rappels.messageEssai()));
  },

  // Appelée de l'extérieur (étape 5) pour garder le serveur réveillé et vérifier les notes.
  'GET /api/ping': async (req, res, { url }) => {
    if (url.searchParams.get('cle') !== config.cleCron) return json(res, 403, { erreur: 'Clé invalide' });
    synchroAuto().catch(() => {});
    json(res, 200, { ok: true, derniere: synchro.etat.synchro.derniere });
  },
};

// ---------------------------------------------------------------------
// Fichiers de l'appli (dossier public)
// ---------------------------------------------------------------------

async function servirFichier(req, res, url) {
  let chemin;
  if (url.pathname === '/vendor/jsQR.js') {
    chemin = path.join(__dirname, 'node_modules', 'jsqr', 'dist', 'jsQR.js');
  } else {
    const demande = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    chemin = path.normalize(path.join(DOSSIER_PUBLIC, demande));
    if (!chemin.startsWith(DOSSIER_PUBLIC)) {
      res.writeHead(403, EN_TETES);
      return res.end('Interdit');
    }
  }
  let infos;
  try {
    infos = await fs.promises.stat(chemin);
    if (infos.isDirectory()) throw new Error('dossier');
  } catch {
    // Une page inconnue : on renvoie l'appli (elle gère elle-même ses écrans).
    if ((req.headers.accept || '').includes('text/html')) {
      chemin = path.join(DOSSIER_PUBLIC, 'index.html');
      infos = await fs.promises.stat(chemin);
    } else {
      res.writeHead(404, EN_TETES);
      return res.end('Introuvable');
    }
  }
  const etag = `W/"${infos.size}-${Math.round(infos.mtimeMs)}"`;
  const entetes = {
    ...EN_TETES,
    'Content-Type': TYPES[path.extname(chemin).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
    ETag: etag,
  };
  if (path.basename(chemin) === 'sw.js') entetes['Service-Worker-Allowed'] = '/';
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, entetes);
    return res.end();
  }
  res.writeHead(200, entetes);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(chemin).pipe(res);
}

const serveur = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && !origineAutorisee(req)) return json(res, 403, { erreur: 'Origine refusée' });
      const route = routes[`${req.method} ${url.pathname}`];
      if (!route) return json(res, 404, { erreur: 'Route inconnue' });
      return await route(req, res, { url, connecte: estConnecte(req) });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, EN_TETES);
      return res.end();
    }
    return await servirFichier(req, res, url);
  } catch (e) {
    console.error('Erreur :', e);
    if (!res.headersSent) json(res, e.statut || 500, { erreur: e.statut ? e.message : 'Erreur du serveur' });
    else res.end();
  }
});

// ---------------------------------------------------------------------
// Synchronisation automatique
// ---------------------------------------------------------------------

let fichierSessionAEffacer = null;

// --- Fin de Pomodoro : le serveur envoie une notification (même téléphone verrouillé) ---
let minuterieNotif = null;
function programmerFinMinuteur() {
  clearTimeout(minuterieNotif);
  minuterieNotif = null;
  const m = synchro.etat.minuteur;
  if (!m || !m.fin) return;
  const dans = m.fin - Date.now();
  if (dans < -60 * 1000 || dans > 4 * 3600 * 1000) {
    synchro.etat.minuteur = null;
    return;
  }
  minuterieNotif = setTimeout(async () => {
    const message = m.mode === 'travail'
      ? { titre: '🍅 Pomodoro terminé !', corps: m.matiere ? `Bravo pour ce temps de travail en ${m.matiere} ! Prends ta pause.` : 'Bravo ! Prends une petite pause.', url: '/#/revisions/pomodoro', tag: 'minuteur' }
      : { titre: '⏰ Pause terminée', corps: 'On s’y remet ? Lance ton prochain Pomodoro.', url: '/#/revisions/pomodoro', tag: 'minuteur' };
    synchro.etat.minuteur = null;
    try {
      await synchro.sauver();
      await notifications.envoyer(message);
    } catch (e) {
      console.error('Notification du minuteur :', e.message);
    }
  }, Math.max(0, dans));
}

function apresSynchro(resultat) {
  if (resultat && resultat.ok && !resultat.deja) {
    const n = resultat.nouvelles || 0;
    console.log(`✅ Pronote synchronisé ${new Date().toLocaleTimeString('fr-FR')}${n ? ` — ${n} nouvelle(s) note(s) !` : ''}`);
    if (fichierSessionAEffacer) {
      // Le jeton du fichier de test est maintenant périmé (il change à chaque connexion) : on l'efface.
      try {
        fs.unlinkSync(fichierSessionAEffacer);
        console.log('🔒 session-secrete.json effacé : ton jeton est maintenant gardé chiffré dans "donnees".');
      } catch {}
      fichierSessionAEffacer = null;
    }
  }
}

async function synchroAuto() {
  const e = synchro.etat;
  if (!e.pronote) return;
  if (e.synchro.erreur && e.synchro.erreur.type === 'session') return; // il faut relier Pronote
  const heure = heureParis();
  if (heure >= 23 || heure < 6) return; // la nuit, on laisse Pronote tranquille
  const derniere = Date.parse(e.synchro.tentative || 0) || 0;
  let attente = config.intervalleMinutes * 60 * 1000;
  if (e.synchro.erreur) attente = Math.min(attente * 2 ** Math.min(3, Math.max(0, e.synchro.echecs - 1)), 3 * 3600 * 1000);
  if (Date.now() - derniere < attente - 30 * 1000) return;
  const resultat = await synchro.synchroniser();
  apresSynchro(resultat);
}

function importerSessionDeTest() {
  if (synchro.etat.pronote || !fs.existsSync(FICHIER_SESSION_TEST)) return;
  try {
    const s = JSON.parse(fs.readFileSync(FICHIER_SESSION_TEST, 'utf8'));
    if (!s.url || !s.token || !s.username || !s.deviceUUID) return;
    synchro.etat.pronote = {
      url: s.url,
      kind: s.kind ?? 6,
      username: s.username,
      token: s.token,
      deviceUUID: s.deviceUUID,
      navigatorIdentifier: s.navigatorIdentifier,
    };
    fichierSessionAEffacer = FICHIER_SESSION_TEST;
    console.log('🔗 Session Pronote du test importée.');
  } catch (e) {
    console.error('Impossible de lire session-secrete.json :', e.message);
  }
}

async function demarrer() {
  await synchro.charger();
  programmerFinMinuteur();
  importerSessionDeTest();
  await synchro.sauver();

  if (config.demo && !synchro.etat.pronote) {
    await synchro.lier({ url: 'demo', jeton: 'demo', login: 'demo' }, '1234');
  }

  serveur.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`\n❌ Le port ${config.port} est déjà utilisé : l'appli tourne sans doute déjà dans une autre fenêtre.`);
      console.error('   Ferme l’autre fenêtre PowerShell (ou fais Ctrl + C dedans), puis relance.\n');
    } else console.error('Erreur du serveur :', e.message);
    process.exit(1);
  });

  // Sur ton PC, "localhost" peut viser l'adresse IPv6 (::1) : on écoute aussi dessus.
  if (!config.enLigne && config.hote === '127.0.0.1') {
    const serveurIPv6 = http.createServer((req, res) => serveur.emit('request', req, res));
    serveurIPv6.on('error', () => {});
    serveurIPv6.listen(config.port, '::1');
  }

  serveur.listen(config.port, config.hote, () => {
    const adresse = `http://localhost:${config.port}`;
    console.log('');
    console.log('==============================================');
    console.log(`  📚 Mon appli de lycée ${config.demo ? '(DÉMO) ' : ''}— version ${VERSION}`);
    if (!config.enLigne) {
      console.log(`  👉 Ouvre ${adresse} dans ton navigateur`);
      console.log('  Pour arrêter : Ctrl + C');
    }
    console.log('==============================================');
    console.log('');
    if (!config.enLigne && process.platform === 'win32' && !process.env.PAS_DE_NAVIGATEUR) {
      exec(`start "" "${adresse}"`);
    }
  });

  setInterval(() => synchroAuto().catch((e) => console.error(e)), 60 * 1000);
  // Rappels (prochain cours, résumé du matin, contrôles, boosts) : on regarde chaque minute.
  setInterval(() => rappels.verifier().catch((e) => console.error('Rappels :', e.message)), 60 * 1000);

  // En ligne (Render gratuit), le serveur s'endort après 15 min sans visite :
  // il se rend visite à lui-même toutes les 10 min pour rester éveillé.
  if (config.enLigne && config.adressePublique) {
    setInterval(() => {
      fetch(`${config.adressePublique}/api/etat`, { headers: { 'User-Agent': 'mon-lycee-reveil' } }).catch(() => {});
    }, 10 * 60 * 1000);
  }
  setTimeout(() => synchroAuto().catch((e) => console.error(e)), 2000);
}

demarrer().catch((e) => {
  console.error('Impossible de démarrer :', e.message);
  process.exit(1);
});

module.exports = { serveur, synchro, config };
