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

async function lireQrCode(fichier) {
  await chargerScript('/vendor/jsQR.js');
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const tailleMax of [1600, 1000, 2400]) {
      const echelle = Math.min(1, tailleMax / Math.max(img.naturalWidth, img.naturalHeight));
      const l = Math.round(img.naturalWidth * echelle);
      const ht = Math.round(img.naturalHeight * echelle);
      const toile = document.createElement('canvas');
      toile.width = l;
      toile.height = ht;
      const ctx = toile.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, l, ht);
      const code = window.jsQR(ctx.getImageData(0, 0, l, ht).data, l, ht);
      if (code && code.data) {
        let qr;
        try { qr = JSON.parse(code.data); } catch { throw new Error('Ce QR code ne vient pas de Pronote.'); }
        if (!qr.url || !qr.jeton || !qr.login) throw new Error('Ce QR code ne vient pas de Pronote.');
        return qr;
      }
    }
    throw new Error('Aucun QR code trouvé sur l’image. Recadre bien le QR code et réessaie.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ouvrirLiaisonPronote() {
  feuille('Relier Pronote', (fermer) => {
    let qr = null;
    const etatQr = h('p', { class: 'petit texte-2' }, 'Aucune image choisie.');
    const pin = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', placeholder: '4 chiffres', autocomplete: 'off' });
    const bouton = h('button', { class: 'bouton plein', disabled: true }, icone('lien'), 'Relier');
    const message = h('p', { class: 'petit', style: { marginTop: '10px' } });
    const verifier = () => { bouton.disabled = !qr || !/^\d{4}$/.test(pin.value); };
    pin.addEventListener('input', verifier);
    const fichier = h('input', {
      type: 'file', accept: 'image/*', class: 'masque',
      onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        etatQr.textContent = 'Lecture du QR code…';
        try {
          qr = await lireQrCode(f);
          etatQr.replaceChildren('✅ QR code Pronote lu.');
        } catch (err) {
          qr = null;
          etatQr.replaceChildren(`❌ ${err.message}`);
        }
        verifier();
      },
    });
    bouton.addEventListener('click', async () => {
      bouton.disabled = true;
      message.textContent = 'Connexion à Pronote…';
      try {
        const r = await store.lierPronote(qr, pin.value);
        if (r.ok) {
          toast('🎉 Pronote relié !');
          confettis();
          fermer();
        } else {
          message.textContent = `❌ ${r.erreur?.message || 'Connexion refusée.'}`;
          bouton.disabled = false;
        }
      } catch (err) {
        message.textContent = `❌ ${err.message}`;
        bouton.disabled = false;
      }
    });
    return h('div', {},
      h('ol', { class: 'petit', style: { paddingLeft: '18px', lineHeight: '1.6', margin: '0 0 14px' } },
        h('li', {}, 'Sur Pronote (via ton ENT), clique sur l’icône ', h('b', {}, 'QR code'), ' et choisis un code à 4 chiffres.'),
        h('li', {}, 'Fais une capture d’écran du QR code (ou prends-le en photo avec ton iPhone).'),
        h('li', {}, 'Choisis cette image ci-dessous, tape ton code à 4 chiffres, puis « Relier ».'),
      ),
      h('label', { class: 'bouton secondaire plein', style: { cursor: 'pointer' } }, icone('image'), 'Choisir l’image du QR code', fichier),
      h('div', { style: { margin: '8px 2px 14px' } }, etatQr),
      h('div', { class: 'champ' }, h('label', {}, 'Code Pronote à 4 chiffres'), pin),
      bouton,
      message,
      h('p', { class: 'tres-petit texte-3', style: { marginTop: '12px' } }, 'Ton mot de passe Pronote n’est jamais demandé ni enregistré. Le QR code expire au bout de quelques minutes : fais vite !'),
    );
  });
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
    let abonnement = null;
    try {
      abonnement = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    } catch {}
    if (abonnement) {
      return remplir(zone,
        h('div', { class: 'ligne' }, h('span', { class: 'pastille', style: { '--couleur': 'var(--vert)' } }), h('div', { class: 'flex-1' }, h('div', { class: 'titre' }, 'Activées sur cet appareil'), h('div', { class: 'sous' }, 'Tu seras prévenu à chaque nouvelle note.'))),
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
              toast('Notifications désactivées sur cet appareil');
              dessiner();
            },
          }, 'Désactiver'),
        ),
      );
    }
    return remplir(zone,
      h('p', { class: 'petit texte-2', style: { marginBottom: '10px' } }, 'Reçois une alerte dès qu’une nouvelle note arrive sur Pronote, par exemple « Nouvelle note en Droit : 16/20 📈 ».'),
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
    ),

    h('div', { class: 'carte anim', style: { '--i': 4 } },
      h('div', { class: 'carte-titre' }, h('h2', {}, '🔒 Sécurité')),
      h('div', { class: 'liste' },
        serveur.codeModifiable ? h('div', { class: 'ligne cliquable', onclick: ouvrirChangementCode }, icone('cadenas'), h('div', { class: 'flex-1 titre' }, 'Changer le code de l’appli'), icone('droite')) : null,
        h('div', {
          class: 'ligne cliquable',
          onclick: async () => {
            if (!(await confirmer('Verrouiller l’appli ? Il faudra retaper ton code.', { texteOui: 'Verrouiller' }))) return;
            await store.deconnexion();
            location.hash = '#/accueil';
            location.reload();
          },
        }, icone('sortie'), h('div', { class: 'flex-1 titre' }, 'Verrouiller l’appli'), icone('droite')),
      ),
    ),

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
