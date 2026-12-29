# Captivo — site photographe

Site statique (GitHub Pages) relié à Supabase (projet Captivo1).

- `index.html` : le site public (accueil, présentation, galerie, tarifs, réservation, contact)
- `admin.html` : l'espace photographe (agenda, demandes, galeries privées, photos du site, messages)
- `css/`, `js/`, `img/` : styles, scripts et images

## Mettre en ligne
Déposer **tout le contenu de ce dossier** à la racine du dépôt GitHub, puis :
Settings → Pages → Source « Deploy from a branch » → branche principale, dossier `/ (root)`.

## Compte admin
Supabase → Authentication → Users → Add user → Create new user (cocher « Auto Confirm User »).
Puis se connecter sur `admin.html` : le premier compte connecté devient administrateur.

## Nom de domaine (plus tard)
Ajouter un fichier `CNAME` contenant `captivo.fr`, puis configurer les DNS chez IONOS.
