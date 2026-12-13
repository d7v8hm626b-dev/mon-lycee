// Écran du code : création (1re fois, sur ton PC) ou déverrouillage.

import { h, icone } from '../ui.js';
import { store } from '../store.js';

export function ecranCode(racine, { creation = false, surSucces }) {
  const LONGUEUR_MIN = 6;
  const LONGUEUR_MAX = 12;
  let code = '';
  let premier = null; // en création : le code tapé la 1re fois
  let occupe = false;

  const titre = h('h1', {}, creation ? 'Choisis ton code' : 'Mon lycée');
  const sousTitre = h('p', { class: 'texte-2 centre' },
    creation ? `Au moins ${LONGUEUR_MIN} chiffres. Il protège ton appli.` : 'Tape ton code pour entrer');
  const points = h('div', { class: 'points-code', 'aria-live': 'polite' });
  const message = h('p', { class: 'message-verrou' });
  const valider = h('button', { class: 'bouton', style: { marginTop: '12px', minWidth: '200px' }, onclick: () => envoyer() }, creation ? 'Continuer' : 'Entrer');

  const dessinerPoints = () => {
    const n = Math.max(LONGUEUR_MIN, code.length);
    points.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { class: i < code.length ? 'plein' : '' })));
    valider.disabled = code.length < LONGUEUR_MIN || occupe;
  };

  const erreur = (texte) => {
    message.textContent = texte;
    points.classList.remove('erreur');
    void points.offsetWidth;
    points.classList.add('erreur');
    code = '';
    dessinerPoints();
  };

  async function envoyer() {
    if (code.length < LONGUEUR_MIN || occupe) return;
    if (creation && premier == null) {
      premier = code;
      code = '';
      titre.textContent = 'Confirme ton code';
      sousTitre.textContent = 'Tape-le une deuxième fois.';
      message.textContent = '';
      dessinerPoints();
      return;
    }
    if (creation && premier !== code) {
      premier = null;
      titre.textContent = 'Choisis ton code';
      sousTitre.textContent = `Au moins ${LONGUEUR_MIN} chiffres. Il protège ton appli.`;
      return erreur('Les deux codes ne sont pas pareils. Recommence.');
    }
    occupe = true;
    dessinerPoints();
    try {
      if (creation) await store.creerCode(code);
      else await store.connexion(code);
      surSucces();
    } catch (e) {
      occupe = false;
      erreur(e.message || 'Erreur');
    }
  }

  const touche = (chiffre) => {
    if (occupe) return;
    message.textContent = '';
    if (code.length < LONGUEUR_MAX) code += chiffre;
    dessinerPoints();
  };
  const effacer = () => {
    code = code.slice(0, -1);
    dessinerPoints();
  };

  const clavier = h('div', { class: 'clavier' },
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((c) => h('button', { onclick: () => touche(c), 'aria-label': c }, c)),
    h('button', { class: 'vide-btn', 'aria-hidden': 'true', tabindex: '-1' }),
    h('button', { onclick: () => touche('0'), 'aria-label': '0' }, '0'),
    h('button', { class: 'vide-btn', onclick: effacer, 'aria-label': 'Effacer' }, icone('effacer')),
  );

  const clavierPhysique = (e) => {
    if (!document.body.contains(clavier)) return document.removeEventListener('keydown', clavierPhysique);
    if (/^\d$/.test(e.key)) touche(e.key);
    else if (e.key === 'Backspace') effacer();
    else if (e.key === 'Enter') envoyer();
  };
  document.addEventListener('keydown', clavierPhysique);

  racine.replaceChildren(h('div', { class: 'verrou' },
    h('div', { class: 'logo' }, icone('cadenas')),
    titre,
    sousTitre,
    points,
    message,
    clavier,
    valider,
  ));
  dessinerPoints();
}
