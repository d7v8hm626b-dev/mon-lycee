'use strict';
// Stockage de l'état de l'appli, toujours CHIFFRÉ (AES-256-GCM).
// Sur ton PC : un fichier dans le dossier "donnees".
// En ligne (étape 5) : la même chose dans une base de données.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function deriverCle(secret) {
  return crypto.scryptSync(String(secret), 'mes-notes:stockage:v1', 32);
}

function chiffrer(objet, cle) {
  const iv = crypto.randomBytes(12);
  const chiffreur = crypto.createCipheriv('aes-256-gcm', cle, iv);
  const donnees = Buffer.concat([chiffreur.update(JSON.stringify(objet), 'utf8'), chiffreur.final()]);
  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: chiffreur.getAuthTag().toString('base64'),
    donnees: donnees.toString('base64'),
  });
}

function dechiffrer(texte, cle) {
  const o = JSON.parse(texte);
  const dechiffreur = crypto.createDecipheriv('aes-256-gcm', cle, Buffer.from(o.iv, 'base64'));
  dechiffreur.setAuthTag(Buffer.from(o.tag, 'base64'));
  const clair = Buffer.concat([dechiffreur.update(Buffer.from(o.donnees, 'base64')), dechiffreur.final()]);
  return JSON.parse(clair.toString('utf8'));
}

class StockageFichier {
  constructor(dossier, secret) {
    this.dossier = dossier;
    this.fichier = path.join(dossier, 'etat.chiffre');
    this.cle = deriverCle(secret);
    this.file = Promise.resolve();
  }

  async lire() {
    if (!fs.existsSync(this.fichier)) return null;
    const texte = await fs.promises.readFile(this.fichier, 'utf8');
    try {
      return dechiffrer(texte, this.cle);
    } catch (e) {
      // Clé changée ou fichier abîmé : on garde une copie et on repart de zéro.
      const copie = `${this.fichier}.illisible-${Date.now()}`;
      await fs.promises.rename(this.fichier, copie);
      console.error(`⚠️  Données illisibles (clé différente ?). Copie gardée : ${copie}`);
      return null;
    }
  }

  /** Écritures l'une après l'autre, et jamais de fichier à moitié écrit. */
  ecrire(objet) {
    const travail = async () => {
      await fs.promises.mkdir(this.dossier, { recursive: true });
      const temporaire = `${this.fichier}.tmp`;
      await fs.promises.writeFile(temporaire, chiffrer(objet, this.cle), 'utf8');
      // Sous Windows, un antivirus peut bloquer le fichier un court instant : on réessaie.
      for (let essai = 1; ; essai++) {
        try {
          await fs.promises.rename(temporaire, this.fichier);
          break;
        } catch (e) {
          if (essai >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
          await new Promise((ok) => setTimeout(ok, 150 * essai));
        }
      }
    };
    this.file = this.file.then(travail, travail);
    return this.file;
  }
}

/** En ligne : une petite base PostgreSQL (par exemple Neon, gratuite). Le contenu reste chiffré. */
class StockagePostgres {
  constructor(adresse, secret) {
    const { Pool } = require('pg');
    // "require" et "verify-full" veulent dire la même chose ici ; on écrit le second pour éviter un avertissement.
    const adresseSure = String(adresse).replace(/sslmode=require/, 'sslmode=verify-full');
    this.pool = new Pool({ connectionString: adresseSure, max: 2, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 });
    this.pool.on('error', (e) => console.error('Base de données :', e.message));
    this.cle = deriverCle(secret);
    this.file = Promise.resolve();
    this.pret = null;
  }

  preparer() {
    if (!this.pret) {
      this.pret = this.pool.query(
        'CREATE TABLE IF NOT EXISTS etat_appli (id TEXT PRIMARY KEY, donnees TEXT NOT NULL, maj TIMESTAMPTZ NOT NULL DEFAULT now())',
      ).catch((e) => { this.pret = null; throw e; });
    }
    return this.pret;
  }

  async lire() {
    await this.preparer();
    const r = await this.pool.query('SELECT donnees FROM etat_appli WHERE id = $1', ['principal']);
    if (!r.rows.length) return null;
    try {
      return dechiffrer(r.rows[0].donnees, this.cle);
    } catch {
      // Clé différente : on garde une copie de côté et on repart de zéro.
      await this.pool.query(
        'INSERT INTO etat_appli (id, donnees) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
        [`illisible-${Date.now()}`, r.rows[0].donnees],
      );
      console.error('⚠️  Données illisibles (SECRET_KEY a changé ?). Une copie a été gardée dans la base.');
      return null;
    }
  }

  ecrire(objet) {
    const travail = async () => {
      await this.preparer();
      await this.pool.query(
        'INSERT INTO etat_appli (id, donnees, maj) VALUES ($1, $2, now()) ON CONFLICT (id) DO UPDATE SET donnees = EXCLUDED.donnees, maj = now()',
        ['principal', chiffrer(objet, this.cle)],
      );
    };
    this.file = this.file.then(travail, travail);
    return this.file;
  }
}

function creerStockage(config) {
  if (config.adresseBase) return new StockagePostgres(config.adresseBase, config.cleSecrete);
  return new StockageFichier(config.dossierDonnees, config.cleSecrete);
}

module.exports = { creerStockage, chiffrer, dechiffrer, deriverCle };
