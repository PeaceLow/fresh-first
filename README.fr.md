<img src="assets/icon.svg" width="64" height="64" alt="">

# Fresh First

[English version](README.md)

Lit ton historique Hevy, calcule ce que chaque exercice perd selon les séries déjà faites avant lui, et propose un meilleur ordre pour tes routines. Prévu pour Hevy Labs, catégorie Insight. Projet indépendant, non affilié à Hevy.

Une question par écran : quelle séance améliorer, quel exercice compte le plus, puis le nouvel ordre à envoyer dans Hevy. En français et en anglais, sur téléphone comme sur ordinateur.

## Lancer

- Sans compte Hevy (démo et import CSV) : `node dev.js`, puis ouvrir http://127.0.0.1:3000. Aucune installation, aucune étape de build.
- Avec la connexion Hevy : crée une app OAuth sur developers.hevy.com (Hevy Pro nécessaire), copie `.env.example` en `.env`, remplis-le, puis `node --env-file=.env dev.js`.

Redirect URI à déclarer : `APP_URL/api/callback`. Autorisations à cocher, et rien d'autre : `read-workout`, `read-exercise`, `modify-routine`, `read-profile`.

Ne versionne jamais ton propre export ni ton `.env`.

## Fichiers

- `js/engine.js` : lecture du CSV, analyse, optimiseur (fonctions pures, sans dépendance)
- `js/demo.js` : sportif inventé, avec une perte connue de 0,6 % par série
- `js/list.js`, `js/charts.js` : liste de la séance (lignes à déplacer), graphiques
- `js/theme.js` : thème clair ou sombre
- `js/i18n.js` : tous les textes, en français et en anglais
- `js/app.js`, `index.html`, `privacy.html`, `css/app.css` : vues et mise en page
- `api/` : connexion Hevy, lecture des séances, création de la copie de routine
- `dev.js` : serveur local, équivalent de Vercel

## Tests

- `node test.js` : moteur (ajoute le chemin d'un export pour l'analyser)
- `node test-api.js` : connexion, lecture et envoi, contre un faux Hevy local

## Vie privée

Aucune base de données. Les jetons Hevy sont chiffrés dans un cookie que la page ne peut pas lire. Les notes de séance ne quittent jamais le serveur. Un CSV importé reste dans le navigateur. La page ne peut parler qu'à son propre serveur (`connect-src 'self'`).

## Méthode

1. Meilleure série de chaque exercice par séance, convertie en 1RM estimé (Epley, reps plafonnées à 20).
2. Écart à la tendance locale (régression pondérée, noyau de 25 jours, séance testée exclue). La même tendance est retirée du nombre de séries déjà faites, sinon la perte est surestimée.
3. Pente de cet écart selon les séries déjà faites sur des muscles liés, chaque exercice étant comparé à lui-même. Intervalle par rééchantillonnage de séances entières, élargi de 12 % pour contenir la vraie valeur dans environ 94 % des cas sur des sportifs simulés.
4. Pente propre à chaque exercice, ramenée vers la moyenne quand il y a peu de données.
5. Ordre optimal exact, par programmation dynamique, jusqu'à 16 exercices ou supersets. Un superset reste groupé.
