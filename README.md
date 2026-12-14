# 669Movies

Webapp française pour parcourir les films et séries de Frembed, rechercher les titres français et originaux, sélectionner la VF, choisir un épisode et consulter les chaînes Pluto TV FR. Les autres sources de StreamFlix sont accessibles dans l’onglet Sources.

Le catalogue est servi directement par GitHub Pages. Les épisodes et les vidéos sont demandés au fournisseur quand on choisit un titre. Le lecteur principal utilise uniquement des médias directs référencés dans le registre sans publicité. L’ancienne interface demeure accessible sous `classique/` pour les titres dépendant du lecteur externe. Cette version peut comporter des publicités.

## Publication

Le site statique se trouve à la racine du dépôt. La branche de publication est `gh-pages`, dossier `/ (root)`. Après une modification sur `main`, reporter le commit sur `gh-pages` pour republier. Le site utilise des chemins relatifs compatibles avec le préfixe `/669Movies/`.

## Développement

Lancer `python3 -m http.server 8000` à la racine du dépôt puis ouvrir `http://localhost:8000`. Aucun build ni clé API ne sont nécessaires. Pour actualiser l’index de recherche, lancer `python3 scripts/catalogue.py` avec Python 3 et curl, puis publier les fichiers de `data/`.

L’index regroupe les fiches par identifiant TMDb. Les versions linguistiques et la disponibilité peuvent évoluer. Les images du catalogue viennent du fournisseur et de TMDb. Pour la télévision, le site utilise la playlist du module StreamFlix Pluto TV FR et une copie de secours. La lecture HLS utilise la prise en charge native du navigateur ou hls.js.

[Documentation Frembed](https://frembed.rest/api-docs) · [Playlist Pluto TV FR](https://github.com/BuddyChewChew/app-m3u-generator/blob/main/playlists/plutotv_fr.m3u)

## Lecture sans publicité

La page d’accueil et la vue filtrée `sans-pub/` utilisent exclusivement le lecteur vidéo du navigateur. Les entrées de `data/servers.json` correspondent à un programme précis. Seuls les médias directs dont le contenu est identifié doivent y être inscrits. La politique de sécurité de cette page refuse les cadres embarqués. Le numéro identifie une adresse de lecture pour ce programme. Le mode automatique passe à l’adresse suivante en cas d’erreur. Un choix manuel reste sur l’adresse sélectionnée.

La page d’accueil WiTv fournit 71 références de chaînes en complément du bouquet Pluto TV. Le répertoire et la disponibilité d’un flux sont deux informations distinctes. Pour franceinfo, les deux listes mènent aux flux de France Télévisions. Le filtre « Serveur disponible » permet de voir les programmes dotés d’un flux. Les entrées de WiTv et du catalogue d’animés correspondent à une capture du 14 décembre 2026.

Big Buck Bunny © 2008 Blender Foundation, sous licence [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). [Film et crédits](https://peach.blender.org/). Les deux distributions sont hébergées par W3C et Mux. Pour les autres films, les fiches des fichiers détaillent les auteurs et les éditions : [Nosferatu de F. W. Murnau](https://commons.wikimedia.org/wiki/File:Nosferatu_le_vampire-Film_Murnau_1922.webm) et [Namakura Gatana de Jun’ichi Kōuchi](https://commons.wikimedia.org/wiki/File:Kouichi_Jun%27ichi_-_Namakura_Gatana_(1917)_-_4-minute_restored_version.webm).

Les fiches du catalogue restent accessibles à l’accueil. Si aucun flux direct n’est référencé, la version classique est un choix explicite pour les films et séries. La vue `sans-pub/` masque les programmes indisponibles par défaut et ne propose aucune sortie vers la version classique.
