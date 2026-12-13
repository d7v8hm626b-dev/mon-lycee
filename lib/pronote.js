'use strict';
// Tout ce qui parle à Pronote : connexion par jeton, récupération des notes,
// de l'emploi du temps et des devoirs, détection des nouvelles notes.

const crypto = require('crypto');
const { jourParis, plusJours, texteBrut, nombreOuNull } = require('./outils');

const STATUTS = {
  [-1]: 'erreur',
  0: 'note',
  1: 'absent',
  2: 'dispense',
  3: 'non_note',
  4: 'inapte',
  5: 'non_rendu',
  6: 'absent_zero',
  7: 'non_rendu_zero',
  8: 'felicitations',
};

function etatVide() {
  return {
    version: 1,
    pronote: null, // session secrète : jamais envoyée au navigateur
    eleve: null,
    periodes: [],
    notes: [],
    moyennes: {},
    edt: [],
    devoirs: [],
    historique: [],
    vues: {},
    synchro: { derniere: null, tentative: null, erreur: null, echecs: 0 },
    perso: {},
    abonnementsPush: [],
  };
}

function valeur(v) {
  return v && v.kind === 0 ? nombreOuNull(v.points) : null;
}

function normaliserNote(g, periodeId) {
  const statut = STATUTS[g?.value?.kind] || 'erreur';
  let val = null;
  if (statut === 'note') val = nombreOuNull(g.value.points);
  else if (statut === 'absent_zero' || statut === 'non_rendu_zero') val = 0;
  return {
    id: String(g.id),
    periodeId,
    matiere: (g.subject && g.subject.name) || 'Matière',
    date: jourParis(g.date),
    statut,
    valeur: val,
    sur: valeur(g.outOf) || 20,
    coef: nombreOuNull(g.coefficient) ?? 1,
    moyClasse: valeur(g.average),
    max: valeur(g.max),
    min: valeur(g.min),
    commentaire: String(g.comment || '').trim(),
    bonus: Boolean(g.isBonus),
    optionnel: Boolean(g.isOptional),
    ramene: Boolean(g.isOutOf20),
  };
}

/** Identifiant stable d'une note (l'identifiant Pronote peut changer d'une session à l'autre). */
function cleNote(n) {
  return [n.matiere, n.date, n.commentaire, n.sur, n.coef].join('|');
}

function normaliserCours(c) {
  const base = {
    id: String(c.id),
    debut: new Date(c.startDate).toISOString(),
    fin: new Date(c.endDate).toISOString(),
    couleur: c.backgroundColor || null,
  };
  if (c.is === 'lesson') {
    return {
      ...base,
      type: 'cours',
      matiere: (c.subject && c.subject.name) || 'Cours',
      salle: (c.classrooms || []).join(', '),
      prof: (c.teacherNames || []).join(', '),
      annule: Boolean(c.canceled),
      statut: c.status || '',
      controle: Boolean(c.test),
      dispense: Boolean(c.exempted),
    };
  }
  if (c.is === 'activity') return { ...base, type: 'activite', matiere: c.title || 'Activité', salle: '', prof: '', annule: false };
  if (c.is === 'detention') return { ...base, type: 'retenue', matiere: c.title || 'Retenue', salle: (c.classrooms || []).join(', '), prof: '', annule: false };
  return null;
}

function normaliserDevoir(a) {
  return {
    id: String(a.id),
    matiere: (a.subject && a.subject.name) || 'Devoir',
    description: texteBrut(a.description).slice(0, 2000),
    pourLe: jourParis(a.deadline),
    fait: Boolean(a.done),
    couleur: a.backgroundColor || null,
  };
}

/** Bulletin d'une période : appréciations des profs et moyennes (pour le coach). */
function normaliserBulletin(b, p) {
  const texte = (x) => texteBrut(String(x || '')).replace(/\s+\n/g, '\n').trim();
  return {
    id: String(p.id),
    nom: p.name,
    appreciations: (b.overallAssessments || [])
      .map((a) => ({ nom: String(a.name || '').slice(0, 80), texte: texte(a.value).slice(0, 1200) }))
      .filter((a) => a.texte),
    matieres: (b.subjects || []).map((s) => ({
      matiere: (s.subject && s.subject.name) || 'Matière',
      coef: nombreOuNull(s.coef),
      moi: nombreOuNull(s.averages && s.averages.student),
      classe: nombreOuNull(s.averages && s.averages.classOverall),
      max: nombreOuNull(s.averages && s.averages.max),
      min: nombreOuNull(s.averages && s.averages.min),
      appreciations: (s.assessments || []).map(texte).filter(Boolean).map((x) => x.slice(0, 800)),
      profs: [].concat(...(s.teachers || []).map((t) => (Array.isArray(t) ? t : [t]))).filter((x) => typeof x === 'string').slice(0, 4),
    })),
  };
}

function aDesAppreciations(b) {
  return Boolean(b && ((b.appreciations || []).length || (b.matieres || []).some((m) => (m.appreciations || []).length)));
}

function lundiDeLaSemaine(date) {
  const d = new Date(date);
  const jour = (d.getDay() + 6) % 7; // lundi = 0
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - jour);
  return d;
}

function classerErreur(e) {
  const nom = (e && e.name) || '';
  const message = String((e && e.message) || '');
  if (['BadCredentialsError', 'AuthenticateError', 'SessionExpiredError', 'AccessDeniedError', 'AccountDisabledError'].includes(nom)) return 'session';
  if (['SuspendedIPError', 'RateLimitedError'].includes(nom)) return 'bloque';
  if (['BusyPageError', 'UnreachableError'].includes(nom) || /fetch failed|ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|network/i.test(message)) return 'reseau';
  return 'pronote';
}

const MESSAGES = {
  session: 'Pronote a refusé la connexion automatique. Relie à nouveau ton compte avec un QR code (Réglages → Pronote).',
  bloque: 'Pronote limite les connexions pour le moment. Nouvel essai automatique plus tard.',
  reseau: 'Pronote ne répond pas pour l’instant. Nouvel essai automatique dans quelques minutes.',
  pronote: 'Pronote a peut-être changé : l’appli affiche tes dernières notes connues. Si ça dure plus d’une journée, il faudra mettre à jour la bibliothèque pawnote.',
};

class SynchroPronote {
  constructor({ stockage, bibliotheque, journal = console }) {
    this.stockage = stockage;
    this.lib = bibliotheque;
    this.journal = journal;
    this.etat = etatVide();
    this.file = Promise.resolve();
    this.synchroEnCours = null;
    this.ecouteursNouvellesNotes = [];
    this.ecouteursEdt = [];
    this.ancienEdt = null;
    this.ecouteursBulletins = [];
    this.bulletinsNouveaux = [];
  }

  async charger() {
    const lu = await this.stockage.lire();
    this.etat = { ...etatVide(), ...(lu || {}) };
    this.etat.synchro = { ...etatVide().synchro, ...(this.etat.synchro || {}) };
    return this.etat;
  }

  sauver() {
    return this.stockage.ecrire(this.etat);
  }

  surNouvellesNotes(fn) {
    this.ecouteursNouvellesNotes.push(fn);
  }

  /** fn(bulletin, etat) quand un nouveau bulletin (avec appréciations) est publié. */
  surNouveauBulletin(fn) {
    this.ecouteursBulletins.push(fn);
  }

  /** fn(ancienEmploiDuTemps, nouveau) après chaque synchro réussie. */
  surChangementEdt(fn) {
    this.ecouteursEdt.push(fn);
  }

  /** Une seule connexion à la fois : sinon deux connexions utiliseraient le même jeton. */
  exclusif(travail) {
    const resultat = this.file.then(travail, travail);
    this.file = resultat.catch(() => {});
    return resultat;
  }

  synchroniser() {
    if (this.synchroEnCours) return this.synchroEnCours;
    this.synchroEnCours = this.exclusif(() => this._synchroniser()).finally(() => {
      this.synchroEnCours = null;
    });
    return this.synchroEnCours;
  }

  lier(qr, pin) {
    return this.exclusif(() => this._lier(qr, pin));
  }

  async _synchroniser() {
    const etat = this.etat;
    if (!etat.pronote) return { ok: false, erreur: { type: 'non-lie', message: 'Pronote n’est pas encore relié.' } };
    etat.synchro.tentative = new Date().toISOString();

    const session = this.lib.createSessionHandle();
    try {
      const s = etat.pronote;
      const infos = await this.lib.loginToken(session, {
        url: s.url,
        kind: s.kind,
        username: s.username,
        token: s.token,
        deviceUUID: s.deviceUUID,
        navigatorIdentifier: s.navigatorIdentifier,
      });
      // Le jeton change à chaque connexion : on enregistre le nouveau TOUT DE SUITE.
      etat.pronote = {
        ...s,
        url: infos.url || s.url,
        kind: infos.kind ?? s.kind,
        username: infos.username || s.username,
        token: infos.token,
        navigatorIdentifier: infos.navigatorIdentifier || s.navigatorIdentifier,
      };
      await this.sauver();
    } catch (e) {
      return this.echec(e);
    }
    return this.apresConnexion(session);
  }

  async _lier(qr, pin) {
    const session = this.lib.createSessionHandle();
    const deviceUUID = crypto.randomUUID();
    let infos;
    try {
      infos = await this.lib.loginQrCode(session, { deviceUUID, pin: String(pin), qr });
    } catch (e) {
      this.journal.error(`❌ Liaison Pronote impossible : ${e && e.name}: ${e && e.message}`);
      const type = classerErreur(e);
      const message = type === 'session' || /decrypt|pin|malformed/i.test(String(e && e.message))
        ? 'Connexion refusée : vérifie le code à 4 chiffres et utilise un QR code tout neuf (il expire vite).'
        : MESSAGES[type];
      return { ok: false, erreur: { type, message, technique: `${e && e.name}: ${e && e.message}`.slice(0, 300) } };
    }
    this.etat.pronote = {
      url: infos.url,
      kind: infos.kind,
      username: infos.username,
      token: infos.token,
      deviceUUID,
      navigatorIdentifier: infos.navigatorIdentifier,
    };
    this.etat.synchro.erreur = null;
    this.etat.synchro.echecs = 0;
    await this.sauver();
    return this.apresConnexion(session);
  }

  async apresConnexion(session) {
    try {
      const nouvelles = await this.recuperer(session);
      this.etat.synchro = { ...this.etat.synchro, derniere: new Date().toISOString(), erreur: null, echecs: 0 };
      await this.sauver();
      if (nouvelles.length) {
        for (const fn of this.ecouteursNouvellesNotes) {
          try { await fn(nouvelles, this.etat); } catch (e) { this.journal.error('Notification :', e.message); }
        }
      }
      const bulletins = this.bulletinsNouveaux || [];
      this.bulletinsNouveaux = [];
      for (const b of bulletins) {
        for (const fn of this.ecouteursBulletins) {
          try { await fn(b, this.etat); } catch (e) { this.journal.error('Notification (bulletin) :', e.message); }
        }
      }
      const ancienEdt = this.ancienEdt;
      this.ancienEdt = null;
      if (ancienEdt) {
        for (const fn of this.ecouteursEdt) {
          try { await fn(ancienEdt, this.etat.edt); } catch (e) { this.journal.error('Notification (emploi du temps) :', e.message); }
        }
      }
      return { ok: true, nouvelles: nouvelles.length };
    } catch (e) {
      return this.echec(e);
    }
  }

  async echec(e) {
    const type = classerErreur(e);
    const precedente = this.etat.synchro.erreur;
    this.etat.synchro.erreur = {
      type,
      message: MESSAGES[type],
      technique: `${(e && e.name) || 'Erreur'}: ${(e && e.message) || ''}`.slice(0, 300),
      depuis: (precedente && precedente.depuis) || new Date().toISOString(),
    };
    this.etat.synchro.echecs = (this.etat.synchro.echecs || 0) + 1;
    this.journal.error(`❌ Synchro Pronote : ${this.etat.synchro.erreur.technique}`);
    await this.sauver();
    return { ok: false, erreur: this.etat.synchro.erreur };
  }

  async recuperer(session) {
    const lib = this.lib;
    const etat = this.etat;
    const ressource = session.userResource || (session.user && session.user.resources && session.user.resources[0]);
    etat.eleve = {
      nom: (ressource && ressource.name) || '',
      classe: (ressource && ressource.className) || '',
      etablissement: (ressource && ressource.establishmentName) || '',
    };

    // --- Notes ---
    const onglet = ressource && ressource.tabs && ressource.tabs.get(lib.TabLocation.Grades);
    let nouvelles = [];
    if (onglet) {
      const periodes = [];
      const toutes = new Map();
      const moyennes = {};
      for (const p of onglet.periods) {
        const periode = { id: String(p.id), nom: p.name, debut: jourParis(p.startDate), fin: jourParis(p.endDate) };
        periodes.push(periode);
        const apercu = await lib.gradesOverview(session, p);
        const compteur = new Map();
        const cles = [];
        for (const g of apercu.grades || []) {
          const n = normaliserNote(g, periode.id);
          let cle = cleNote(n);
          const k = (compteur.get(cle) || 0) + 1;
          compteur.set(cle, k);
          if (k > 1) cle += `#${k}`;
          n.cle = cle;
          if (!toutes.has(cle)) toutes.set(cle, n);
          cles.push(cle);
        }
        moyennes[periode.id] = {
          generale: valeur(apercu.overallAverage),
          generaleClasse: valeur(apercu.classAverage),
          matieres: (apercu.subjectsAverages || []).map((m) => ({
            matiere: (m.subject && m.subject.name) || 'Matière',
            moi: valeur(m.student),
            classe: valeur(m.class_average),
            max: valeur(m.max),
            min: valeur(m.min),
            sur: valeur(m.outOf) || 20,
            couleur: m.backgroundColor || null,
          })),
          notes: cles,
        };
      }

      const premiereFois = Object.keys(etat.vues || {}).length === 0;
      const maintenant = new Date().toISOString();
      etat.vues = etat.vues || {};
      for (const [cle, n] of toutes) {
        if (!etat.vues[cle]) {
          etat.vues[cle] = maintenant;
          if (!premiereFois && n.statut !== 'erreur') nouvelles.push(n);
        }
        n.vueLe = etat.vues[cle];
      }

      etat.periodes = periodes;
      etat.notes = [...toutes.values()];
      etat.moyennes = moyennes;

      // Une "photo" de la moyenne générale par jour et par période (pour la tendance).
      const jour = jourParis();
      for (const p of periodes) {
        const g = moyennes[p.id].generale;
        if (g == null) continue;
        const entree = { jour, periodeId: p.id, generale: g };
        const i = etat.historique.findIndex((h) => h.jour === jour && h.periodeId === p.id);
        if (i >= 0) etat.historique[i] = entree;
        else etat.historique.push(entree);
      }
      etat.historique = etat.historique.slice(-1500);
    }

    // --- Emploi du temps (3 semaines) ---
    try {
      const debut = lundiDeLaSemaine(new Date());
      const fin = plusJours(debut, 20);
      const edt = await lib.timetableFromIntervals(session, debut, fin);
      lib.parseTimetable(session, edt, { withSuperposedCanceledClasses: false, withCanceledClasses: true, withPlannedClasses: true });
      this.ancienEdt = etat.edt || [];
      etat.edt = (edt.classes || []).map(normaliserCours).filter(Boolean);
    } catch (e) {
      this.journal.error(`(emploi du temps indisponible : ${e && e.message})`);
    }

    // --- Devoirs (4 semaines) ---
    try {
      const devoirs = await lib.assignmentsFromIntervals(session, plusJours(new Date(), -3), plusJours(new Date(), 28));
      etat.devoirs = (devoirs || []).map(normaliserDevoir);
    } catch (e) {
      this.journal.error(`(devoirs indisponibles : ${e && e.message})`);
    }

    // --- Bulletins : appréciations des profs ---
    // Toutes les 12 h ; toutes les 3 h quand un bulletin est attendu (trimestre fini, pas encore publié).
    try {
      const ongletB = ressource && ressource.tabs && lib.TabLocation && lib.TabLocation.Gradebook != null
        ? ressource.tabs.get(lib.TabLocation.Gradebook) : null;
      const avant = etat.bulletins || null;
      const anciens = new Map(((avant && avant.periodes) || []).map((b) => [b.id, b]));
      const maintenant = new Date();
      const commencees = ((ongletB && ongletB.periods) || []).filter((x) => !x.startDate || new Date(x.startDate) <= maintenant);
      const attendu = commencees.some((x) => x.endDate && new Date(x.endDate) < maintenant && !aDesAppreciations(anciens.get(String(x.id))));
      const derniere = Date.parse((avant && avant.maj) || 0) || 0;
      if (ongletB && typeof lib.gradebook === 'function' && Date.now() - derniere > (attendu ? 3 : 12) * 3600 * 1000) {
        const periodes = [];
        const nouveaux = [];
        for (const x of commencees) {
          let b = null;
          try {
            b = normaliserBulletin(await lib.gradebook(session, x), x);
          } catch {
            b = null; // Bulletin pas encore publié : c'est normal en cours de trimestre.
          }
          const ancien = anciens.get(String(x.id));
          if (b && (b.matieres.length || b.appreciations.length)) {
            periodes.push(b);
            if (avant && aDesAppreciations(b) && !aDesAppreciations(ancien)) nouveaux.push(b);
          } else if (ancien) periodes.push(ancien); // Pronote n'a pas répondu cette fois : on garde l'ancien.
        }
        etat.bulletins = { maj: new Date().toISOString(), periodes };
        this.bulletinsNouveaux = nouveaux;
      }
    } catch (e) {
      this.journal.error(`(bulletins indisponibles : ${e && e.message})`);
    }

    return nouvelles;
  }

  /** Ce qu'on envoie au navigateur : tout SAUF la session secrète. */
  pourNavigateur() {
    const e = this.etat;
    return {
      lie: Boolean(e.pronote),
      eleve: e.eleve,
      periodes: e.periodes,
      notes: e.notes,
      moyennes: e.moyennes,
      edt: e.edt,
      devoirs: e.devoirs,
      historique: e.historique,
      bulletins: e.bulletins || null,
      synchro: e.synchro,
    };
  }
}

module.exports = { SynchroPronote, etatVide, normaliserNote, cleNote, classerErreur };
