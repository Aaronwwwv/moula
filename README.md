# Moula

Une ligue entre potes : chacun ajoute ce qu'il gagne (ou dépense) sur ses nouveaux business, et sa pile de pièces monte dans l'arène. Les revenus déjà existants (cours particuliers, job) n'entrent pas dans le jeu.

App : https://aaronwwwv.github.io/moula/

## Règles

- Le score est le net (revenus moins dépenses) de chaque joueur.
- Niveau n atteint à 25 × n² € : niveau 1 à 25 €, 4 à 400 €, 10 à 2 500 €, 20 à 10 000 €.
- Titres : Fauché, Débrouillard (1), Hustler (3), Entrepreneur (5), Patron (8), Investisseur (12), Magnat (15), Tycoon (20), Légende (30).
- L'avatar gagne des objets : montre (3), chaîne (5), lunettes (8), couronne (15).
- L'arène se filtre par total, mois ou semaine.

## Thèmes

Nuit, Aube, Jour, Crépuscule, ou Auto qui suit l'heure : aube de 6 h à 9 h, jour de 9 h à 18 h, crépuscule de 18 h à 21 h, nuit le reste du temps. Réglage dans l'onglet Ligue, propre à chaque téléphone.

## Mise en ligne de la ligue (une fois, par celui qui crée)

1. Créer un projet gratuit sur https://supabase.com (région Europe).
2. Ouvrir l'app, « Créer une ligue », toucher « Copier le script ».
3. Dans Supabase, SQL Editor, coller le script et lancer Run.
4. Dans Project Settings, API : copier l'URL du projet et la clé `anon public`, les coller dans l'app.
5. Créer son joueur, puis onglet Ligue, « Partager le lien » vers Florian, Justin, Ruben.

Chacun ouvre le lien sur son téléphone, choisit « Nouveau joueur » et fait son avatar.

## Installer sur le téléphone

- iPhone : ouvrir le lien dans Safari, bouton Partager, « Sur l'écran d'accueil ».
- Android : ouvrir dans Chrome, menu, « Installer l'application ».

## Notifications

- Dans l'app (onglet Ligue) : notification quand quelqu'un encaisse pendant que l'app tourne.
- App fermée : installer l'app ntfy (iOS, Android), s'abonner au canal affiché dans l'onglet Ligue. Chaque montant ajouté y est poussé.

## Sécurité

Le lien d'invitation donne accès à la ligue : ne l'envoyer qu'aux joueurs. Pas de mot de passe, c'est fait pour un groupe d'amis.

## Développement

```
npm install
npm run dev
```

Chaque push sur `main` redéploie GitHub Pages.
