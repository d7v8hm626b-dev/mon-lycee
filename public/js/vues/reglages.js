// Réglages : thème, Pronote (relier avec un QR code), agenda, sécurité, sauvegarde.

import { h, remplir, majuscule, icone, ilYa, feuille, toast, confirmer, confettis } from '../ui.js';
import { store } from '../store.js';

function chargerScript(src) {
  return new Promise((ok, ko) => {
    if (window.jsQR) return ok();
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => ko(new Error('Impossible de charger le lecteur de QR code.'));
    document.head.append(s);
  });
}

function analyserTexteQr(texte) {
  let qr;
  try {
    qr = JSON.parse(texte);
  } catch {
    throw new Error('Ce QR code ne vient pas de Pronote : il faut celui de l’icône « QR code » dans Pronote.');
  }
  if (!qr || !qr.url || !qr.jeton || !qr.login) throw new Error('Ce QR code ne vient pas de Pronote.');
  return qr;
}

// --- Lecture des QR codes, même sur une photo d'écran ---
// Sur une photo d'écran, les pixels de l'écran créent des "vagues" (moiré) qui gênent la lecture.
// On essaie donc plusieurs tailles et un léger flou, qui fait disparaître ces vagues.

function niveauxDeGris(rgba, n) {
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return g;
}

/** Réduit l'image en faisant la moyenne des pixels (évite d'aggraver le moiré). */
function reduire(g, l, ht, k) {
  if (k >= 1) return { g, l, ht };
  const nl = Math.max(1, Math.round(l * k));
  const nh = Math.max(1, Math.round(ht * k));
  const o = new Float32Array(nl * nh);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y / k);
    const y1 = Math.max(y0 + 1, Math.min(ht, Math.floor((y + 1) / k)));
    for (let x = 0; x < nl; x++) {
      const x0 = Math.floor(x / k);
      const x1 = Math.max(x0 + 1, Math.min(l, Math.floor((x + 1) / k)));
      let somme = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) somme += g[yy * l + xx];
      o[y * nl + x] = somme / ((y1 - y0) * (x1 - x0));
    }
  }
  return { g: o, l: nl, ht: nh };
}

/** Flou rapide (moyenne glissante horizontale puis verticale). */
function flouter(g, l, ht, r) {
  if (!r) return g;
  const t = new Float32Array(l * ht);
  const o = new Float32Array(l * ht);
  const d = 2 * r + 1;
  for (let y = 0; y < ht; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += g[y * l + Math.min(l - 1, Math.max(0, x))];
    for (let x = 0; x < l; x++) {
      t[y * l + x] = s / d;
      s += g[y * l + Math.min(l - 1, x + r + 1)] - g[y * l + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < l; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += t[Math.min(ht - 1, Math.max(0, y)) * l + x];
    for (let y = 0; y < ht; y++) {
      o[y * l + x] = s / d;
      s += t[Math.min(ht - 1, y + r + 1) * l + x] - t[Math.max(0, y - r) * l + x];
    }
  }
  return o;
}

function versRGBA(g, n) {
  const o = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = g[i];
    o[i * 4 + 3] = 255;
  }
  return o;
}

// Combinaisons (taille, flou) essayées dans l'ordre : les plus efficaces d'abord.
const ESSAIS_PHOTO = [[0.5, 1], [0.35, 0], [0.75, 1], [0.25, 0], [1, 2], [0.5, 2], [0.35, 1], [1, 1], [0.75, 2], [0.25, 1], [1, 0], [0.5, 0]];

/** Cherche un QR code dans une image (ImageData) ; renvoie son texte ou null. */
function decoderImage(donnees, l, ht, essais = ESSAIS_PHOTO) {
  const g0 = niveauxDeGris(donnees, l * ht);
  for (const [k, rayon] of essais) {
    const r = reduire(g0, l, ht, k);
    if (r.l < 80 || r.ht < 80) continue;
    const g = flouter(r.g, r.l, r.ht, rayon);
    const code = window.jsQR(versRGBA(g, r.l * r.ht), r.l, r.ht, { inversionAttempts: 'attemptBoth' });
    if (code && code.data) return code.data;
  }
  return null;
}

function chercherQrDansImage(source, largeur, hauteur) {
  // On travaille au plus sur 2400 pixels (assez pour une photo, et rapide).
  const echelle = Math.min(1, 2400 / Math.max(largeur, hauteur));
  const l = Math.max(1, Math.round(largeur * echelle));
  const ht = Math.max(1, Math.round(hauteur * echelle));
  const toile = document.createElement('canvas');
  toile.width = l;
  toile.height = ht;
  const ctx = toile.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, l, ht);
  return decoderImage(ctx.getImageData(0, 0, l, ht).data, l, ht);
}

async function lireQrCode(fichier) {
  await chargerScript('/vendor/jsQR.js');
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const texte = chercherQrDansImage(img, img.naturalWidth, img.naturalHeight);
    if (!texte) throw new Error('Aucun QR code trouvé sur cette image. Essaie plutôt le scanner avec la caméra, ou une capture d’écran où le QR code est bien visible.');
    return analyserTexteQr(texte);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Scanner en direct avec la caméra (iPhone ou webcam). Renvoie une fonction pour l'arrêter. */
function scannerCamera(zone, surTrouve) {
  const video = h('video', { class: 'video-scan', autoplay: true });
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  zone.replaceChildren(
    h('div', { class: 'scan' }, video, h('div', { class: 'viseur' })),
    h('p', { class: 'petit texte-2 centre' }, 'Vise le QR code affiché sur ton ordinateur, à 20 ou 30 cm.'),
  );
  let flux = null;
  let fini = false;
  let minuterie = null;
  const toile = document.createElement('canvas');
  const ctx = toile.getContext('2d', { willReadFrequently: true });
  // Une combinaison (taille, flou) différente à chaque image de la caméra.
  const ESSAIS_CAMERA = [[1, 0], [1, 1], [0.6, 0], [1, 2], [0.75, 1], [0.5, 0]];
  let numeroImage = 0;
  const arreter = () => {
    fini = true;
    clearTimeout(minuterie);
    if (flux) flux.getTracks().forEach((piste) => piste.stop());
  };
  (async () => {
    try {
      await chargerScript('/vendor/jsQR.js');
      flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (fini) return arreter();
      video.srcObject = flux;
      await video.play().catch(() => {});
      const boucle = () => {
        if (fini || !document.body.contains(video)) return arreter();
        if (video.readyState >= 2 && video.videoWidth) {
          const echelle = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
          toile.width = Math.round(video.videoWidth * echelle);
          toile.height = Math.round(video.videoHeight * echelle);
          ctx.drawImage(video, 0, 0, toile.width, toile.height);
          const essai = ESSAIS_CAMERA[numeroImage % ESSAIS_CAMERA.length];
          numeroImage += 1;
          const texte = decoderImage(ctx.getImageData(0, 0, toile.width, toile.height).data, toile.width, toile.height, [essai]);
          if (texte) {
            try {
              const qr = analyserTexteQr(texte);
              arreter();
              surTrouve(qr);
              return;
            } catch {
              // Un autre QR code : on continue de chercher.
            }
          }
        }
        minuterie = setTimeout(boucle, 120);
      };
      boucle();
    } catch (e) {
      arreter();
      zone.replaceChildren(h('p', { class: 'petit rouge' }, e && e.name === 'NotAllowedError'
        ? '❌ L’accès à la caméra a été refusé. Autorise-le (sur iPhone : Réglages → Safari → Caméra), ou choisis une image.'
        : `❌ Caméra indisponible (${(e && e.message) || 'erreur'}). Choisis plutôt une image.`));
    }
  })();
  return arreter;
}

export function ouvrirLiaisonPronote() {
  const fermerFeuille = feuille('Relier Pronote', (fermer) => {
    let qr = null;
    let arreterCamera = null;
    const etatQr = h('p', { class: 'petit texte-2' }, 'Pas encore de QR code.');
    const zoneCamera = h('div', {});
    const pin = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', placeholder: '4 chiffres', autocomplete: 'off' });
    const bouton = h('button', { class: 'bouton plein', disabled: true }, icone('lien'), 'Relier');
    const message = h('p', { class: 'petit', style: { marginTop: '10px' } });
    const verifier = () => { bouton.disabled = !qr || !/^\d{4}$/.test(pin.value); };
    pin.addEventListener('input', verifier);

    const qrTrouve = (resultat) => {
      qr = resultat;
      if (arreterCamera) { arreterCamera(); arreterCamera = null; }
      zoneCamera.replaceChildren();
      etatQr.replaceChildren(h('b', { class: 'vert' }, '✅ QR code Pronote lu !'), ' Tape maintenant ton code à 4 chiffres.');
      verifier();
      pin.focus();
    };
    const lireFichier = async (f) => {
      if (!f) return;
      if (arreterCamera) { arreterCamera(); arreterCamera = null; zoneCamera.replaceChildren(); }
      etatQr.textContent = 'Lecture du QR code…';
      try {
        qrTrouve(await lireQrCode(f));
      } catch (err) {
        qr = null;
        etatQr.replaceChildren(`❌ ${err.message}`);
        verifier();
      }
    };

    const fichier = h('input', { type: 'file', accept: 'image/*', class: 'masque', onchange: (e) => lireFichier(e.target.files[0]) });
    const cameraDispo = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    // Sur ordinateur : coller une capture d'écran (Windows + Maj + S, puis Ctrl + V).
    const coller = (e) => {
      if (!document.body.contains(bouton)) return document.removeEventListener('paste', coller);
      const element = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (element) {
        e.preventDefault();
        lireFichier(element.getAsFile());
      }
    };
    document.addEventListener('paste', coller);

    bouton.addEventListener('click', async () => {
      bouton.disabled = true;
      message.textContent = 'Connexion à Pronote… (ça peut prendre 20 secondes)';
      try {
        const r = await store.lierPronote(qr, pin.value);
        if (r.ok) {
          toast('🎉 Pronote relié ! Tes notes arrivent.');
          confettis();
          fermer();
        } else {
          remplir(message, `❌ ${r.erreur?.message || 'Connexion refusée.'}`,
            r.erreur?.technique ? h('div', { class: 'tres-petit texte-3', style: { marginTop: '6px', wordBreak: 'break-word' } }, `Détail technique : ${r.erreur.technique}`) : null);
          qr = null;
          etatQr.replaceChildren('Il faut un nouveau QR code : génère-en un autre sur Pronote et recommence.');
          verifier();
        }
      } catch (err) {
        message.textContent = `❌ ${err.message}`;
        bouton.disabled = false;
      }
    });

    return h('div', {},
      h('ol', { class: 'petit', style: { paddingLeft: '18px', lineHeight: '1.6', margin: '0 0 14px' } },
        h('li', {}, 'Sur ton ordinateur, ouvre Pronote, clique sur l’icône ', h('b', {}, 'QR code'), ' et choisis un code à 4 chiffres.'),
        h('li', {}, cameraDispo ? 'Touche « Scanner avec la caméra » et vise le QR code. (Ou choisis une capture d’écran.)' : 'Choisis une capture d’écran du QR code.'),
        h('li', {}, 'Tape le même code à 4 chiffres, puis « Relier ».'),
      ),
      h('div', { class: cameraDispo ? 'deux-colonnes' : '' },
        cameraDispo ? h('button', {
          class: 'bouton',
          onclick: () => {
            if (arreterCamera) arreterCamera();
            etatQr.textContent = 'Recherche du QR code…';
            arreterCamera = scannerCamera(zoneCamera, qrTrouve);
          },
        }, '📷 Scanner') : null,
        h('label', { class: 'bouton secondaire', style: { cursor: 'pointer' } }, '🖼️ Image', fichier),
      ),
      zoneCamera,
      h('div', { style: { margin: '10px 2px 4px' } }, etatQr),
      h('p', { class: 'tres-petit texte-3', style: { margin: '0 2px 14px' } }, 'Sur ordinateur, tu peux aussi faire Windows + Maj + S sur le QR code, puis Ctrl + V ici.'),
      h('div', { class: 'champ' }, h('label', {}, 'Code Pronote à 4 chiffres'), pin),
      bouton,
      message,
      h('p', { class: 'tres-petit texte-3', style: { marginTop: '12px' } }, 'Ton mot de passe Pronote n’est jamais demandé ni enregistré. Chaque QR code ne marche qu’une fois et expire vite.'),
    );
  });
  return fermerFeuille;
}

function ouvrirChangementCode() {
  feuille('Changer de code', (fermer) => {
    const ancien = h('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'current-password' });
    const nouveau = h('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'new-password' });
    const message = h('p', { class: 'petit rouge', style: { marginTop: '8px' } });
    return h('div', {},
      h('div', { class: 'champ' }, h('label', {}, 'Code actuel'), ancien),
      h('div', { class: 'champ' }, h('label', {}, 'Nouveau code (6 à 12 chiffres)'), nouveau),
      h('button', {
        class: 'bouton plein',
        onclick: async () => {
          try {
            await store.changerCode(ancien.value, nouveau.value);
            toast('🔒 Code changé');
            fermer();
          } catch (e) {
            message.textContent = e.message;
          }
        },
      }, 'Changer'),
      message,
    );
  });
}

function base64VersOctets(base64) {
  const complet = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const brut = atob(complet);
  return Uint8Array.from([...brut].map((c) => c.charCodeAt(0)));
}

let abonnementConnu; // pour redessiner tout de suite (sans clignotement) quand un réglage change

function interrupteur(titre, sous, coche, surChangement, suite = null) {
  return h('div', {},
    h('label', { class: 'interrupteur ligne' },
      h('span', { class: 'flex-1' }, h('div', { class: 'titre' }, titre), sous ? h('div', { class: 'sous' }, sous) : null),
      h('input', { type: 'checkbox', checked: coche, onchange: (e) => surChangement(e.target.checked) }),
    ),
    coche && suite ? suite : null,
  );
}

function choixNotif(options, valeur, cle) {
  return h('div', { class: 'segment', style: { margin: '2px 0 10px' } }, options.map(([v, nom]) => h('button', {
    class: valeur === v ? 'actif' : '', onclick: () => store.changerReglages({ notifs: { [cle]: v } }),
  }, nom)));
}

function choixCartes(options, valeur, cle, colonnes) {
  return h('div', { class: 'choix-cartes', style: { gridTemplateColumns: `repeat(${colonnes}, 1fr)` } }, options.map(([v, nom, aide]) => h('button', {
    class: valeur === v ? 'actif' : '', onclick: () => store.changerReglages({ notifs: { [cle]: v } }),
  }, h('b', {}, nom), h('small', {}, aide))));
}

function preferencesNotifs() {
  const n = store.reglages().notifs;
  const changer = (cle) => (v) => store.changerReglages({ notifs: { [cle]: v } });
  return h('div', { style: { marginTop: '14px' } },
    h('div', { class: 'petit gras texte-2', style: { margin: '0 2px 4px' } }, 'Ce que tu reçois'),
    interrupteur('📬 Nouvelles notes', '« Nouvelle note en Droit-éco : 16/20 🔥 »', n.notes, changer('notes')),
    interrupteur('📍 Prochain cours', 'Matière, heure et salle, juste avant le cours', n.cours, changer('cours'),
      choixNotif([[5, '5 min avant'], [10, '10 min avant'], [15, '15 min avant']], n.avance, 'avance')),
    interrupteur('☀️ Résumé du matin', 'Tes horaires, ton 1er cours, les contrôles du jour', n.matin, changer('matin'),
      choixNotif([['06:30', '6 h 30'], ['07:00', '7 h'], ['07:30', '7 h 30']], n.heureMatin, 'heureMatin')),
    interrupteur('🗓️ Mes événements de l’agenda', 'Révision, sport, activité, trajet… Tu choisis le moment dans chaque événement', n.agenda, changer('agenda')),
    interrupteur('🔄 Changements d’emploi du temps', 'Cours annulé, prof absent, changement de salle…', n.changements, changer('changements')),
    interrupteur('📝 Rappels de contrôles', '3 jours avant et la veille au soir, selon ta préparation', n.controles, changer('controles')),
    interrupteur('🚀 Boosts surprise', 'Un message pour te donner envie de réviser, à un moment où ton agenda est libre : « Allez, 25 min ce soir ? »', n.boost, changer('boost'),
      h('div', { style: { margin: '2px 0 10px' } },
        h('div', { class: 'tres-petit gras texte-2', style: { margin: '0 2px 4px' } }, 'Combien de fois ?'),
        choixCartes([['rare', 'Rarement', '1-2 fois / sem.'], ['parfois', 'Parfois', '3-4 fois / sem.'], ['souvent', 'Souvent', '5-6 fois / sem.'], ['chaque', 'Chaque jour', 'tous les jours']], n.boostFrequence, 'boostFrequence', 2),
        h('div', { class: 'tres-petit gras texte-2', style: { margin: '0 2px 4px' } }, 'À quel moment ?'),
        choixCartes([['apres-cours', 'Après cours', '≈ 17h-19h'], ['soir', 'Le soir', '≈ 18h-20h'], ['tard', 'Tard', '≈ 20h-21h30']], n.boostMoment, 'boostMoment', 3),
        h('p', { class: 'tres-petit texte-3', style: { margin: '-4px 2px 8px' } }, 'Jamais si tu as déjà révisé ce jour-là, ni pendant un cours ou un événement de ton agenda.'),
        h('button', {
          class: 'bouton petit secondaire',
          style: { width: '100%' },
          onclick: async () => {
            const r = await store.requete('POST', '/api/push/boost').catch(() => null);
            toast(r && r.envoyees ? '🚀 Boost envoyé : regarde ton téléphone !' : '⚠️ L’envoi n’a pas marché', 3500);
          },
        }, '🚀 M’en envoyer un maintenant'),
      )),
  );
}

function carteNotifications() {
  const zone = h('div', {});
  const estIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const geree = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const activer = async () => {
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast('Notifications refusées. Tu peux les autoriser dans les réglages du téléphone.', 4500);
        return dessiner();
      }
      const reg = await navigator.serviceWorker.ready;
      const { cle } = await store.requete('GET', '/api/push/cle');
      const abonnement = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64VersOctets(cle) });
      await store.requete('POST', '/api/push/abonner', { abonnement: abonnement.toJSON(), appareil: estIOS ? 'iPhone' : 'Ordinateur' });
      await store.requete('POST', '/api/push/test');
      abonnementConnu = abonnement;
      toast('🔔 Notifications activées ! Tu devrais en recevoir une de test.', 4000);
      confettis(40);
    } catch (e) {
      toast(`⚠️ Impossible d’activer les notifications : ${e.message}`, 5000);
    }
    dessiner();
  };

  async function dessiner() {
    if (estIOS && !installee) {
      return remplir(zone,
        h('p', { class: 'petit texte-2' }, 'Sur iPhone, les notifications marchent quand l’appli est installée sur l’écran d’accueil :'),
        h('ol', { class: 'petit', style: { paddingLeft: '18px', lineHeight: '1.6', margin: '8px 0 0' } },
          h('li', {}, 'Dans Safari, touche ', h('b', {}, 'Partager'), ' (le carré avec une flèche).'),
          h('li', {}, 'Choisis ', h('b', {}, '« Sur l’écran d’accueil »'), ', puis ', h('b', {}, 'Ajouter'), '.'),
          h('li', {}, 'Ouvre l’appli depuis sa nouvelle icône et reviens ici.'),
        ),
      );
    }
    if (!geree) return remplir(zone, h('p', { class: 'petit texte-2' }, 'Ce navigateur ne gère pas les notifications.'));
    if (Notification.permission === 'denied') {
      return remplir(zone, h('p', { class: 'petit texte-2' }, 'Les notifications sont bloquées. Sur iPhone : Réglages → Notifications → Mon lycée → Autoriser les notifications.'));
    }
    if (abonnementConnu !== undefined) rendre(abonnementConnu);
    let abonnement = null;
    try {
      abonnement = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    } catch {}
    if (abonnementConnu === undefined || Boolean(abonnementConnu) !== Boolean(abonnement)) rendre(abonnement);
    abonnementConnu = abonnement;
  }

  function rendre(abonnement) {
    if (abonnement) {
      return remplir(zone,
        h('div', { class: 'ligne' }, h('span', { class: 'pastille', style: { '--couleur': 'var(--vert)' } }), h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, 'Activées sur cet appareil'), h('div', { class: 'sous' }, 'Même quand l’appli est fermée.'))),
        h('div', { class: 'deux-colonnes', style: { marginTop: '10px' } },
          h('button', {
            class: 'bouton secondaire',
            onclick: async () => {
              const r = await store.requete('POST', '/api/push/test').catch(() => null);
              toast(r && r.envoyees ? '🔔 Notification de test envoyée' : '⚠️ L’envoi n’a pas marché', 3500);
            },
          }, 'Tester'),
          h('button', {
            class: 'bouton danger',
            onclick: async () => {
              await store.requete('POST', '/api/push/desabonner', { endpoint: abonnement.endpoint }).catch(() => {});
              await abonnement.unsubscribe().catch(() => {});
              abonnementConnu = null;
              toast('Notifications désactivées sur cet appareil');
              dessiner();
            },
          }, 'Désactiver'),
        ),
        preferencesNotifs(),
      );
    }
    return remplir(zone,
      h('p', { class: 'petit texte-2', style: { marginBottom: '10px' } }, 'Reçois tes nouvelles notes (« Nouvelle note en Droit : 16/20 🔥 »), ton prochain cours avec la salle, les cours annulés et des rappels avant tes contrôles.'),
      h('button', { class: 'bouton plein', onclick: activer }, icone('cloche'), 'Activer les notifications'),
    );
  }
  dessiner();
  return h('div', { class: 'carte anim', style: { '--i': 2 } }, h('div', { class: 'carte-titre' }, h('h2', {}, '🔔 Notifications')), zone);
}

async function importer(e) {
  const fichier = e.target.files[0];
  if (!fichier) return;
  try {
    const contenu = JSON.parse(await fichier.text());
    const perso = contenu.perso || contenu;
    if (!perso || typeof perso !== 'object') throw new Error('fichier non reconnu');
    await store.envoyer();
    await store.requete('PUT', '/api/perso', { perso });
    store.aEnvoyer = false;
    await store.rafraichir();
    toast('✅ Sauvegarde importée');
  } catch (err) {
    toast(`⚠️ Import impossible : ${err.message}`, 4000);
  }
  e.target.value = '';
}

let securiteCache = null;

function carteSecurite(serveur) {
  const zone = h('div', { class: 'liste' });
  const dessiner = (donnees) => {
    const connexions = donnees?.connexions || [];
    remplir(zone,
      connexions.length
        ? connexions.slice(0, 8).map((c) => h('div', { class: 'ligne' },
          h('span', { style: { fontSize: '18px' } }, c.ok ? '✅' : '⛔'),
          h('div', { class: 'flex-1' },
            h('div', { class: 'titre', style: { fontSize: '14.5px' } }, c.appareil, c.ok ? '' : ' — code faux'),
            h('div', { class: 'sous' }, ilYa(c.date)),
          ),
        ))
        : h('p', { class: 'petit texte-2' }, donnees ? 'Aucune connexion enregistrée pour l’instant.' : 'Chargement…'),
    );
  };
  dessiner(securiteCache);
  if (!securiteCache || Date.now() - securiteCache.lu > 30000) {
    store.requete('GET', '/api/securite').then((d) => {
      securiteCache = { ...d, lu: Date.now() };
      dessiner(securiteCache);
    }).catch(() => dessiner({ connexions: [] }));
  }
  return h('div', { class: 'carte anim', style: { '--i': 4 } },
    h('div', { class: 'carte-titre' }, h('h2', {}, '🔒 Sécurité')),
    h('div', { class: 'petit gras texte-2', style: { marginBottom: '2px' } }, 'Dernières connexions à ton appli'),
    zone,
    h('p', { class: 'tres-petit texte-3', style: { margin: '6px 0 12px' } }, 'Si tu vois une connexion que tu ne reconnais pas : change ton code et déconnecte les autres appareils.'),
    h('div', { class: 'liste' },
      serveur.codeModifiable ? h('div', { class: 'ligne cliquable', onclick: ouvrirChangementCode }, icone('cadenas'), h('div', { class: 'flex-1 titre' }, 'Changer le code de l’appli'), icone('droite')) : null,
      h('div', {
        class: 'ligne cliquable',
        onclick: async () => {
          if (!(await confirmer('Déconnecter tous tes autres appareils ? Il faudra y retaper ton code.', { texteOui: 'Déconnecter', danger: true }))) return;
          try {
            await store.requete('POST', '/api/securite/deconnecter-tout');
            toast('🔒 Tous tes autres appareils sont déconnectés');
          } catch (e) {
            toast(`⚠️ ${e.message}`);
          }
        },
      }, icone('sortie'), h('div', { class: 'flex-1 titre' }, 'Déconnecter mes autres appareils'), icone('droite')),
      h('div', {
        class: 'ligne cliquable',
        onclick: async () => {
          if (!(await confirmer('Verrouiller l’appli ? Il faudra retaper ton code.', { texteOui: 'Verrouiller' }))) return;
          await store.deconnexion();
          location.hash = '#/accueil';
          location.reload();
        },
      }, icone('cadenas'), h('div', { class: 'flex-1 titre' }, 'Verrouiller l’appli sur cet appareil'), icone('droite')),
    ),
  );
}

function exporter() {
  const blob = new Blob([JSON.stringify({ exporteLe: new Date().toISOString(), perso: store.perso }, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `mon-lycee-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function afficher(racine, { naviguer, boutonSynchro }) {
  const reglages = store.reglages();
  const p = store.pronote;
  const serveur = store.serveur || {};
  const erreur = p?.synchro?.erreur;

  const ligneInterrupteur = (titre, sous, coche, surChangement) => h('label', { class: 'interrupteur ligne' },
    h('span', { class: 'flex-1' }, h('div', { class: 'titre' }, titre), sous ? h('div', { class: 'sous' }, sous) : null),
    h('input', { type: 'checkbox', checked: coche, onchange: (e) => surChangement(e.target.checked) }),
  );

  remplir(racine, h('header', { class: 'entete' },
      h('div', { class: 'ligne-flex' },
        h('button', { class: 'bouton-icone', 'aria-label': 'Retour', onclick: () => naviguer('#/accueil') }, icone('gauche')),
        h('h1', {}, 'Réglages'),
      ),
    ),

    h('div', { class: 'carte anim' },
      h('div', { class: 'carte-titre' }, h('h2', {}, '🎨 Apparence')),
      h('div', { class: 'segment', style: { marginBottom: 0 } }, [['auto', 'Auto'], ['clair', '☀️ Clair'], ['sombre', '🌙 Sombre']].map(([id, nom]) => h('button', {
        class: reglages.theme === id ? 'actif' : '', onclick: () => store.changerReglages({ theme: id }),
      }, nom))),
    ),

    h('div', { class: 'carte anim', style: { '--i': 1 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '🔗 Pronote'), boutonSynchro()),
      h('div', { class: 'liste' },
        h('div', { class: 'ligne' },
          h('span', { class: 'pastille', style: { '--couleur': !p?.lie ? 'var(--texte-3)' : erreur ? 'var(--rouge)' : 'var(--vert)' } }),
          h('div', { class: 'flex-1' },
            h('div', { class: 'titre' }, !p?.lie ? 'Pas relié' : erreur ? 'Problème de connexion' : 'Connecté'),
            h('div', { class: 'sous' }, p?.eleve?.classe ? `${p.eleve.classe} · ${p.eleve.etablissement}` : 'Relie ton compte avec un QR code'),
          ),
        ),
        p?.lie ? h('div', { class: 'ligne' }, icone('horloge'), h('div', { class: 'flex-1' },
          h('div', { class: 'titre' }, `Dernière mise à jour : ${ilYa(p.synchro?.derniere)}`),
          h('div', { class: 'sous' }, `Vérification automatique toutes les ${serveur.intervalleMinutes || 20} min (sauf la nuit).`))) : null,
        erreur ? h('div', { class: 'banniere erreur', style: { margin: '8px 0 0' } }, icone('alerte'), h('div', {}, erreur.message, h('div', { class: 'tres-petit texte-3', style: { marginTop: '4px' } }, erreur.technique || ''))) : null,
      ),
      h('button', { class: `bouton plein ${p?.lie && !erreur ? 'secondaire' : ''}`, style: { marginTop: '12px' }, onclick: ouvrirLiaisonPronote }, icone('lien'), p?.lie ? 'Relier à nouveau (QR code)' : 'Relier Pronote (QR code)'),
    ),

    carteNotifications(),

    h('div', { class: 'carte anim', style: { '--i': 3 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '🗓️ Agenda')),
      ligneInterrupteur('Afficher mes cours Pronote', 'Dans l’agenda et sur l’accueil', reglages.agenda.afficherCours, (v) => store.changerReglages({ agenda: { afficherCours: v } })),
      h('div', { class: 'champ', style: { marginTop: '10px', marginBottom: 0 } },
        h('span', { class: 'label' }, 'L’agenda s’affiche jusqu’à'),
        h('div', { class: 'segment', style: { marginBottom: 0 } }, [[22, '22 h'], [24, 'Minuit'], [25, '1 h'], [26, '2 h']].map(([v, nom]) => h('button', {
          class: (reglages.agenda.fin ?? 25) === v ? 'actif' : '', onclick: () => store.changerReglages({ agenda: { fin: v } }),
        }, nom))),
      ),
    ),

    carteSecurite(serveur),

    h('div', { class: 'carte anim', style: { '--i': 5 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '💾 Mes données')),
      h('p', { class: 'petit texte-2', style: { marginBottom: '10px' } }, 'Tes données sont gardées chiffrées sur ton serveur et une copie reste sur ce téléphone pour marcher sans réseau.'),
      h('div', { class: 'deux-colonnes' },
        h('button', { class: 'bouton secondaire', onclick: exporter }, 'Sauvegarder'),
        h('label', { class: 'bouton secondaire', style: { cursor: 'pointer' } }, 'Importer', h('input', { type: 'file', accept: 'application/json,.json', class: 'masque', onchange: importer })),
      ),
      h('p', { class: 'tres-petit texte-3', style: { marginTop: '8px' } }, 'Importer = récupérer ton agenda, tes fiches et ton sport depuis une sauvegarde (par exemple celle faite sur ton PC).'),
    ),

    h('p', { class: 'centre texte-3 tres-petit' }, `Mon lycée · version ${serveur.version || '?'}${serveur.demo ? ' · MODE DÉMO' : ''}`),
  );
}
