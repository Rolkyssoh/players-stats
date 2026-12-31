# Fiches joueurs

Application de bureau hors ligne pour analyser et comparer des joueurs de football.
Tauri 2, React, TypeScript, Rust et SQLite.

- [Télécharger l'application](https://github.com/Rolkyssoh/players-stats/releases)
- [Guide utilisateur](docs/GUIDE.md)

## Prérequis

- Node 20.19 ou plus récent
- pnpm 12 (`corepack enable pnpm`)
- Rust stable (2024 edition)
- Les dépendances système de Tauri : <https://tauri.app/start/prerequisites/>

## Commandes

```bash
pnpm install        # une seule fois
pnpm tauri dev      # lancer l'application en développement
pnpm test           # tests de l'interface
pnpm test:rust      # tests de la base et des règles
pnpm tauri build    # créer l'installateur du système courant
```

## Installateurs

Chaque push sur `main` lance les tests sous Linux, Windows et macOS, puis publie les
installateurs des trois systèmes sur la page
[Releases](https://github.com/Rolkyssoh/players-stats/releases). Rien n'est publié si un système
échoue. Le travail est décrit dans `.github/workflows/installateurs.yml`.

La version est `1.0.<numéro du job>`. Pour passer à 1.1, changer `VERSION` dans ce fichier.

L'installateur Windows embarque WebView2, pour une installation sans connexion. Les installateurs
ne sont pas signés : Windows et macOS affichent un avertissement au premier lancement, expliqué
dans le guide.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `src/pages`, `src/components` | écrans et composants React |
| `src/api` | appels aux commandes Rust |
| `src-tauri/src/commands` | commandes Tauri |
| `src/values.ts` | conversions par 90 minutes ou total, lecture des nombres |
| `src-tauri/src/db` | base SQLite, migrations, requêtes |
| `src-tauri/migrations` | schéma, un fichier SQL par version |
| `src-tauri/src/import` | lecture des fichiers, reconnaissance des colonnes, aperçu et import |
| `src-tauri/resources` | grille initiale (annexes A, B et C du cahier des charges) |
| `src-tauri/resources/alias_colonnes.json` | noms de colonnes reconnus à l’import, en français et en anglais |

## Base de données

Le fichier `fiches-joueurs.db` est créé au premier lancement dans le dossier de données
de l'utilisateur :

- Linux : `~/.local/share/com.fichesjoueurs.desktop/`
- Windows : `%APPDATA%\com.fichesjoueurs.desktop\`

Avant chaque restauration, les données actuelles sont copiées dans le sous-dossier
`sauvegardes`. Ces copies ne sont jamais supprimées automatiquement.

L'écran Paramètres enregistre et restaure une sauvegarde. Avant chaque restauration et
chaque import, les données sont copiées dans le dossier `sauvegardes`, à côté de la base.
Les 10 dernières copies de chaque type sont gardées.

Une migration publiée ne se modifie plus : ajouter un fichier dans `migrations` et une
entrée à la fin de `MIGRATIONS` dans `src-tauri/src/db/migrations.rs`.
