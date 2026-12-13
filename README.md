# 669Movies

Webapp française pour parcourir les films et séries de Frembed, rechercher les titres français et originaux, sélectionner la VF, choisir un épisode et consulter les chaînes Pluto TV FR. Les autres sources de StreamFlix sont accessibles dans l’onglet Sources.

Le catalogue est servi directement par GitHub Pages. Les épisodes et les vidéos sont demandés au fournisseur quand on choisit un titre. Le site ne contient aucune régie publicitaire. Le lecteur Frembed est chargé uniquement à la demande et peut diffuser des publicités. La programmation et les coupures des chaînes dépendent du diffuseur.

## Publication

Le site statique se trouve à la racine du dépôt. La branche de publication est `gh-pages`, dossier `/ (root)`. Après une modification sur `main`, reporter le commit sur `gh-pages` pour republier. Le site utilise des chemins relatifs compatibles avec le préfixe `/669Movies/`.

## Développement

Lancer `python3 -m http.server 8000` à la racine du dépôt puis ouvrir `http://localhost:8000`. Aucun build ni clé API ne sont nécessaires. Pour actualiser l’index de recherche, lancer `python3 scripts/catalogue.py` avec Python 3 et curl, puis publier les fichiers de `data/`.

L’index regroupe les fiches par identifiant TMDb. Les versions linguistiques et la disponibilité peuvent évoluer. Les images du catalogue viennent du fournisseur et de TMDb. Pour la télévision, le site utilise la playlist du module StreamFlix Pluto TV FR et une copie de secours. La lecture HLS utilise la prise en charge native du navigateur ou hls.js.

[Documentation Frembed](https://frembed.rest/api-docs) · [Playlist Pluto TV FR](https://github.com/BuddyChewChew/app-m3u-generator/blob/main/playlists/plutotv_fr.m3u)
