'use strict';
// Notifications sur l'iPhone ("Web Push") : "Nouvelle note en Droit : 16/20 📈".
// Les clés de sécurité (VAPID) sont créées une seule fois et gardées chiffrées avec tes données.

const webpush = require('web-push');

const NOMS = [
  [/^MATH/i, 'Maths'],
  [/DROIT/i, 'Droit-éco'],
  [/MSGN|MANAGEMENT|GESTION/i, 'Management'],
  [/RESS|\bRH\b|COMMUNICAT/i, 'RH & Com'],
  [/PHILO/i, 'Philo'],
  [/FRAN/i, 'Français'],
  [/HIST|GEOGRAPHIE/i, 'Histoire-géo'],
  [/ANGLAIS/i, 'Anglais'],
  [/ESPAGNOL/i, 'Espagnol'],
  [/ALLEMAND/i, 'Allemand'],
  [/ITALIEN/i, 'Italien'],
  [/PHYSIQUE.*SPORT|\bEPS\b|ED\.? ?PHYS/i, 'EPS'],
  [/MORAL|\bEMC\b|CIVIQUE/i, 'EMC'],
];

function nomCourt(nomPronote) {
  const [parent, sous] = String(nomPronote || '').split('>').map((x) => x.trim());
  const regle = NOMS.find(([re]) => re.test(parent));
  const base = regle ? regle[1] : parent.charAt(0) + parent.slice(1).toLowerCase();
  return sous ? `${base} (${sous.toLowerCase()})` : base;
}

const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const STATUTS = {
  absent: 'absent', dispense: 'dispensé', non_note: 'non noté', inapte: 'inapte', non_rendu: 'non rendu',
  absent_zero: 'absent (0)', non_rendu_zero: 'non rendu (0)', felicitations: 'félicitations 🎉',
};

function texteNote(n) {
  if (n.statut !== 'note') return STATUTS[n.statut] || '?';
  return `${nombre.format(n.valeur)}/${nombre.format(n.sur)}`;
}

/** Fabrique le message à afficher pour une liste de nouvelles notes. */
function messagePourNotes(nouvelles, etat) {
  const moyenneMatiere = (n) => {
    const m = (etat.moyennes?.[n.periodeId]?.matieres || []).find((x) => x.matiere === n.matiere);
    return m && m.moi != null ? (m.moi / (m.sur || 20)) * 20 : null;
  };
  if (nouvelles.length === 1) {
    const n = nouvelles[0];
    const sur20 = n.valeur != null ? (n.valeur / n.sur) * 20 : null;
    const moy = moyenneMatiere(n);
    const [emoji, mot] = sur20 == null ? ['📝', null]
      : sur20 >= 16 ? ['🔥', 'Excellent !']
        : sur20 >= 14 ? ['🎉', 'Très bien !']
          : sur20 >= 12 ? ['👍', 'Bien joué !']
            : sur20 >= 10 ? ['🙂', 'C’est la moyenne, continue !']
              : ['💪', 'Courage, tu vas remonter !'];
    const details = [
      mot,
      n.commentaire || null,
      n.moyClasse != null ? `classe ${nombre.format((n.moyClasse / n.sur) * 20)}` : null,
      moy != null ? `ta moyenne : ${nombre.format(Math.round(moy * 100) / 100)}` : null,
    ].filter(Boolean);
    return {
      titre: `Nouvelle note en ${nomCourt(n.matiere)} : ${texteNote(n)} ${emoji}`,
      corps: details.join(' · ') || 'Touche pour voir le détail.',
      url: '/#/notes',
      tag: `note-${n.cle || n.id}`,
    };
  }
  const liste = nouvelles.slice(0, 5).map((n) => `${nomCourt(n.matiere)} ${texteNote(n)}`).join(' · ');
  const valeurs = nouvelles.filter((n) => n.valeur != null).map((n) => (n.valeur / n.sur) * 20);
  const moyenneNouvelles = valeurs.length ? valeurs.reduce((a, b) => a + b, 0) / valeurs.length : null;
  return {
    titre: `${moyenneNouvelles != null && moyenneNouvelles >= 12 ? '🎉' : '📬'} ${nouvelles.length} nouvelles notes !`,
    corps: nouvelles.length > 5 ? `${liste}…` : liste,
    url: '/#/notes',
    tag: `notes-${Date.now()}`,
  };
}

/** « Ton bulletin du trimestre 1 est arrivé ! » */
function messageBulletin(b, etat) {
  const m = etat && etat.moyennes && etat.moyennes[b.id];
  const generale = m && m.generale != null ? m.generale : null;
  let mention = null;
  for (const a of b.appreciations || []) {
    const trouve = String(a.texte || '').match(/f[ée]licitations|compliments|encouragements|avertissement|mise en garde/i);
    if (trouve && (/mention|conseil/i.test(a.nom || '') || trouve)) { mention = trouve[0]; break; }
  }
  const bonne = mention && /f[ée]licitation|compliment|encouragement/i.test(mention);
  return {
    titre: `📄 Ton bulletin du ${String(b.nom || 'trimestre').toLowerCase()} est arrivé !`,
    corps: [
      generale != null ? `Moyenne ${nombre.format(Math.round(generale * 100) / 100)}` : null,
      mention ? `${bonne ? '🏅 ' : '⚠️ '}${mention.charAt(0).toUpperCase()}${mention.slice(1).toLowerCase()}` : null,
      'Touche pour voir ce qui va bien et ce qu’il faut améliorer.',
    ].filter(Boolean).join(' · '),
    url: '/#/notes/bulletins',
    tag: `bulletin-${b.id}`,
  };
}

class Notifications {
  constructor({ synchro, config, journal = console }) {
    this.synchro = synchro;
    this.config = config;
    this.journal = journal;
    this.prete = false;
  }

  async cles() {
    if (this.config.vapidPublique && this.config.vapidPrivee) {
      return { publicKey: this.config.vapidPublique, privateKey: this.config.vapidPrivee };
    }
    const etat = this.synchro.etat;
    if (!etat.vapid || !etat.vapid.publicKey) {
      etat.vapid = webpush.generateVAPIDKeys();
      await this.synchro.sauver();
    }
    return etat.vapid;
  }

  async preparer() {
    if (this.prete) return;
    const c = await this.cles();
    const adresse = this.config.adressePublique;
    const sujet = adresse && adresse.startsWith('https://') ? adresse : 'mailto:mon-lycee@users.noreply.github.com';
    webpush.setVapidDetails(sujet, c.publicKey, c.privateKey);
    this.prete = true;
  }

  async clePublique() {
    return (await this.cles()).publicKey;
  }

  abonnements() {
    const e = this.synchro.etat;
    e.abonnementsPush = Array.isArray(e.abonnementsPush) ? e.abonnementsPush : [];
    return e.abonnementsPush;
  }

  async abonner(abonnement, appareil = '') {
    const ok = abonnement && typeof abonnement.endpoint === 'string' && /^https:\/\//.test(abonnement.endpoint)
      && abonnement.keys && typeof abonnement.keys.p256dh === 'string' && typeof abonnement.keys.auth === 'string';
    if (!ok) throw Object.assign(new Error('Abonnement invalide'), { statut: 400 });
    const liste = this.abonnements().filter((a) => a.endpoint !== abonnement.endpoint);
    liste.push({ endpoint: abonnement.endpoint, keys: { p256dh: abonnement.keys.p256dh, auth: abonnement.keys.auth }, appareil: String(appareil).slice(0, 80), depuis: new Date().toISOString() });
    this.synchro.etat.abonnementsPush = liste.slice(-10);
    await this.synchro.sauver();
  }

  async desabonner(endpoint) {
    this.synchro.etat.abonnementsPush = this.abonnements().filter((a) => a.endpoint !== endpoint);
    await this.synchro.sauver();
  }

  /** Envoie un message à tous tes appareils abonnés. */
  async envoyer(message) {
    const liste = this.abonnements();
    if (!liste.length) return { envoyees: 0, erreurs: 0 };
    await this.preparer();
    let envoyees = 0;
    let erreurs = 0;
    const perimes = new Set();
    const { ttl, ...contenu } = message;
    // Un rappel de cours qui arrive en retard ne sert à rien : chaque message a sa durée de vie.
    const TTL = Number(ttl) > 0 ? Math.min(Math.round(Number(ttl)), 2 * 24 * 3600) : 24 * 3600;
    for (const a of liste) {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: a.keys }, JSON.stringify(contenu), { TTL, urgency: 'high' });
        envoyees += 1;
      } catch (e) {
        erreurs += 1;
        if (e.statusCode === 404 || e.statusCode === 410) perimes.add(a.endpoint);
        this.journal.error(`Notification non envoyée (${e.statusCode || e.code || e.message})`);
      }
    }
    if (perimes.size) {
      this.synchro.etat.abonnementsPush = liste.filter((a) => !perimes.has(a.endpoint));
      await this.synchro.sauver();
    }
    return { envoyees, erreurs };
  }

  async nouveauBulletin(b, etat) {
    const r = await this.envoyer(messageBulletin(b, etat));
    if (r.envoyees) this.journal.log(`🔔 Notification envoyée (bulletin ${b.nom}).`);
  }

  async nouvellesNotes(nouvelles, etat) {
    if (!nouvelles.length) return;
    const r = await this.envoyer(messagePourNotes(nouvelles, etat));
    if (r.envoyees) this.journal.log(`🔔 Notification envoyée (${nouvelles.length} note(s)).`);
  }
}

module.exports = { Notifications, messagePourNotes, messageBulletin, nomCourt };
