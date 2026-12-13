'use strict';
// Petits outils partagés : dates à l'heure de Paris, texte brut, attente.

const FUSEAU = 'Europe/Paris';

const formatJour = new Intl.DateTimeFormat('fr-CA', {
  timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit',
});
const formatHeure = new Intl.DateTimeFormat('fr-FR', {
  timeZone: FUSEAU, hour: '2-digit', hourCycle: 'h23',
});

/** Date au format AAAA-MM-JJ, vue depuis Paris (même si le serveur est ailleurs). */
function jourParis(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return formatJour.format(d);
}

/** Heure (0-23) à Paris. */
function heureParis(date = new Date()) {
  return Number(formatHeure.format(date));
}

/** Ajoute n jours à une date. */
function plusJours(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Transforme un petit morceau de HTML Pronote en texte lisible. */
function texteBrut(html) {
  if (!html) return '';
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Nombre fini, ou null (Pronote renvoie parfois NaN). */
function nombreOuNull(x) {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}

function attendre(ms) {
  return new Promise((ok) => setTimeout(ok, ms));
}

module.exports = { FUSEAU, jourParis, heureParis, plusJours, texteBrut, nombreOuNull, attendre };
