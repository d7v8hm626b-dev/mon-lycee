# Mon lycée 📚

Mon appli perso de lycéen : notes Pronote (avec courbes, simulateur et coach Parcoursup), agenda personnalisable, Pomodoro, fiches de révision et suivi du sport. Elle s'installe sur l'iPhone comme une vraie appli (écran d'accueil, plein écran, notifications).

## Comment ça marche
- Un petit serveur Node.js (`serveur.js`) se connecte à Pronote avec la bibliothèque **pawnote-lts**, par **QR code** (aucun mot de passe enregistré), toutes les 10 minutes (sauf la nuit).
- Toutes les données (jeton Pronote compris) sont **chiffrées** (AES-256-GCM) avant d'être enregistrées.
- L'appli est protégée par un **code** (blocage après 5 erreurs).
- Les nouvelles notes déclenchent une **notification** (Web Push) sur les appareils abonnés.

## Sur un PC (pour tester)
```
npm install
node serveur.js          # puis ouvrir http://localhost:3000
node serveur.js --demo   # avec un faux Pronote
```

## En ligne (Render + Neon, gratuit)
Le fichier `render.yaml` décrit le service. Variables d'environnement :
- `SECRET_KEY` : clé de chiffrement (créée automatiquement par Render, ne jamais la changer) ;
- `CODE_APPLI` : le code pour ouvrir l'appli (6 chiffres ou plus) ;
- `DATABASE_URL` : l'adresse de la base PostgreSQL (Neon).

## À ne jamais publier
`config-locale.json`, `session-secrete.json`, le dossier `donnees/` (déjà exclus par `.gitignore`).
