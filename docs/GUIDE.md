# Guide utilisateur

Fiches joueurs sert à noter les statistiques de joueurs de football, poste par poste, puis à
les comparer. L'application fonctionne sans connexion et garde toutes les données sur votre
ordinateur.

- [Installer](#installer)
- [Premiers pas](#premiers-pas)
- [Fiches et périodes](#fiches-et-périodes)
- [Importer un fichier](#importer-un-fichier)
- [Comparer des joueurs](#comparer-des-joueurs)
- [Modifier les grilles](#modifier-les-grilles)
- [Sauvegarder et restaurer](#sauvegarder-et-restaurer)
- [Questions fréquentes](#questions-fréquentes)

## Installer

Les installateurs sont sur la page
[Releases](https://github.com/Rolkyssoh/players-stats/releases). La version la plus récente est
en haut.

### Windows 10 et 11

1. Téléchargez le fichier `_windows.exe` et ouvrez-le.
2. Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur **Informations
   complémentaires**, puis sur **Exécuter quand même**. L'application n'est pas signée, ce qui
   déclenche cet avertissement.

### macOS

1. Téléchargez le fichier `_macos.dmg`, ouvrez-le et glissez l'application dans **Applications**.
2. Au premier lancement, macOS la bloque. Ouvrez **Réglages Système**, **Confidentialité et
   sécurité**, puis cliquez sur **Ouvrir quand même** en bas de la page.

### Linux

- **Ubuntu 24.04 et plus récent, Debian 13 :** téléchargez le fichier `_linux.deb`, puis
  `sudo apt install ./Fiches-joueurs_*_linux.deb`.
- **Autres distributions récentes :** téléchargez le fichier `_linux.AppImage`, rendez-le
  exécutable (`chmod +x`), puis ouvrez-le.

### Mettre à jour

Installez la nouvelle version par-dessus l'ancienne : vos données sont gardées. Faites une
sauvegarde avant, par précaution. L'application ne se met pas à jour toute seule. La version
installée est affichée en bas de l'écran **Paramètres**.

## Premiers pas

1. **Grille** montre, pour chaque poste, les statistiques à regarder et leur importance.
   Choisissez un poste sur le terrain.
2. **Joueurs** contient les fiches. Créez-en une, ou importez un fichier.
3. **Comparaison** met deux ou trois joueurs du même poste côte à côte.
4. **Référentiels** regroupe les catégories, les niveaux d'importance et les sources.
5. **Paramètres** sert à sauvegarder et à restaurer.

Le bouton en bas du menu bascule entre mode clair et mode sombre.

## Fiches et périodes

Une fiche a un nom, un poste et, si vous le souhaitez, un club, une date de naissance et un pied
fort. Les chiffres se saisissent par **période** : une saison (`2026` ou `2025-2026`), une
compétition et les minutes jouées.

- **Par 90 minutes ou en total :** choisissez pour toute la période, ou ligne par ligne.
  L'application garde ce que vous avez saisi et calcule l'autre valeur, signalée par « calculé ».
- **Minutes jouées :** sans elles, un total ne peut être ni converti ni comparé.
- **Source :** chaque valeur garde la sienne. Un chiffre que vous corrigez à la main devient une
  « Saisie manuelle ».
- **Case vide :** elle s'affiche « Non renseigné », jamais 0.
- La touche **Entrée** passe à la valeur suivante.

## Importer un fichier

Dans **Joueurs**, cliquez sur **Importer des valeurs**. Le fichier doit être un classeur `.xlsx`
ou un `.csv`, avec une ligne d'en-têtes et une ligne par joueur.

1. **Fichier :** choisissez-le et indiquez sa source.
2. **Colonnes :** vérifiez à quoi correspond chaque colonne. L'application en reconnaît une partie
   d'après leur nom. Indiquez la saison si le fichier ne la donne pas.
3. **Joueurs :** confirmez les noms ressemblants, puis créez ou ignorez les inconnus.
4. **Aperçu :** contrôlez ce qui va changer. Rien n'est écrit avant **Importer**.

Vos saisies manuelles sont gardées, sauf si vous cochez celles à remplacer. Une cellule vide
n'efface rien. Une copie de vos données est faite avant chaque import.

## Comparer des joueurs

Choisissez un poste, puis deux ou trois joueurs ayant chacun au moins une période.

- **Radar :** il est relatif aux joueurs comparés. Le bord correspond au meilleur d'entre eux, pas
  à un niveau absolu. Passez sur un axe pour lire les vraies valeurs, et cochez de 3 à 12
  statistiques dans la colonne **Radar**.
- **Valeur surlignée :** c'est la meilleure, toujours jugée par 90 minutes. Une statistique neutre,
  comme les passes tentées, n'en a pas.
- **À prendre en compte :** l'application signale un temps de jeu faible ou très différent, les
  valeurs manquantes et les sources différentes.

## Modifier les grilles

Dans **Grille** :

- les boutons sous le terrain créent, renomment ou suppriment un poste ;
- **Modifier la grille** change l'importance d'une statistique, l'ajoute au radar ou la retire ;
- **Catalogue** modifie une statistique dans toutes les grilles à la fois ;
- le commentaire du poste se modifie sous le terrain.

Retirer une statistique d'une grille n'efface aucune valeur. Supprimer du catalogue une
statistique qui a des valeurs l'archive : vous pourrez la restaurer.

## Sauvegarder et restaurer

Dans **Paramètres**, **Enregistrer une sauvegarde** crée un seul fichier contenant toutes vos
données. Gardez-le sur une clé USB ou un autre disque : l'application ne fait pas de sauvegarde
régulière toute seule.

**Choisir une sauvegarde** remplace toutes les données par celles du fichier, après confirmation.
Avant chaque restauration et chaque import, l'application garde une copie automatique. Les 10
dernières de chaque type sont listées dans cet écran.

La sauvegarde n'est pas chiffrée. Elle contient des noms et des dates de naissance : ne la
partagez qu'avec des personnes de confiance.

## Questions fréquentes

**Où sont mes données ?** Leur emplacement est affiché dans **Paramètres**. Rien n'est envoyé sur
Internet.

**Puis-je changer d'ordinateur ?** Oui, même d'un système à un autre : enregistrez une sauvegarde
sur le premier et restaurez-la sur le second.

**Pourquoi un joueur manque-t-il dans la comparaison ?** Seuls les joueurs du poste choisi sont
proposés, et il faut au moins deux joueurs à ce poste.

**Pourquoi une statistique n'est-elle pas sur le radar ?** Il manque sa valeur pour l'un des
joueurs. Elle est alors citée sous le radar.
