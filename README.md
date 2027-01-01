# Moula

Une ligue entre potes : chacun ajoute ce qu'il gagne ou dépense sur ses nouveaux business, et son QG grandit dans la rue commune. Les revenus déjà existants (cours particuliers, job) n'entrent pas dans le jeu.

App : https://aaronwwwv.github.io/moula/

## Règles

- Le montant est le net : revenus moins dépenses.
- Rangs et QG : Broke (0 €, coin de rue), Hustler (1 500 €, food truck), Grinder (2 500 €, boutique), Elite (4 500 €, immeuble), Bossman (15 000 €, tour), Gazo (40 000 €, gratte-ciel d'or), Dragon céleste (100 000 €, palais). Bouton i en haut à droite.
- Duel de la semaine : du lundi au lundi suivant 12 h, heure de Paris. Points d'argent : `100 × log2(1 + net / 100)`. Chaque jour de taf publié vaut 20 points, 5 jours au maximum.
- À nombre impair, un joueur affronte son fantôme : la moyenne de ses 4 dernières semaines, 100 points au minimum.
- Saison d'un mois : victoire 3 trophées, nul 1, un de plus pour avoir battu sa propre moyenne. Le premier prend la coupe.
- Flamme : elle monte chaque jour où au moins la moitié du groupe (2 minimum) publie son taf. Le week-end ne la casse pas, et il y a 2 jokers par mois.

## Thèmes

Nuit, Aube, Jour, Crépuscule, ou selon l'heure : aube de 6 h à 9 h, jour de 9 h à 18 h, crépuscule de 18 h à 21 h, nuit le reste du temps. Réglage propre à chaque téléphone (roue crantée).

## Mise en ligne de la ligue (une fois, par celui qui crée)

1. Créer un projet gratuit sur https://supabase.com (région Europe).
2. Dans l'app, « Créer une ligue », toucher « Copier le script ».
3. Dans Supabase, SQL Editor, coller le script et lancer Run. Le script peut être relancé, il n'efface rien.
4. Dans Project Settings, copier l'URL du projet et la clé `anon` ou `publishable`, les coller dans l'app.
5. Créer son joueur, puis « Inviter ».

## Installer sur le téléphone

- iPhone : ouvrir le lien dans Safari, bouton Partager, « Sur l'écran d'accueil ».
- Android : ouvrir dans Chrome, menu, « Installer l'application ».

## Notifications

Roue crantée, Notifications, « Sur ce téléphone ». Sur iPhone, l'app doit être sur l'écran d'accueil. Une ligue créée avant cette version doit relancer `supabase/schema.sql` une fois.

Le téléphone qui ajoute un montant chiffre et signe le message, la fonction Postgres `push_relay` le transmet aux services de notification.

## Éviter la mise en pause

Supabase met en pause les projets gratuits presque pas utilisés pendant 7 jours. `.github/workflows/keepalive.yml` lit la ligue toutes les 4 heures. Il lui faut deux secrets dans le dépôt (Settings, Secrets and variables, Actions) : `SUPABASE_URL` et `SUPABASE_ANON_KEY`. GitHub coupe les tâches planifiées après 60 jours sans activité sur le dépôt : les réactiver dans l'onglet Actions.

## Sans réseau

Les ajouts restent sur le téléphone et partent au retour du réseau, sans doublon.

## Sécurité

Le lien d'invitation donne accès à toute la ligue, en lecture et en écriture : ne l'envoyer qu'aux joueurs. Pas de mot de passe, c'est fait pour un groupe d'amis.

## Développement

```
npm install
npm run dev
npm test
```

`src/game.js` contient les règles, `src/store.js` les données, `src/world` la ville, `src/views` les écrans. Chaque push sur `main` redéploie GitHub Pages.
