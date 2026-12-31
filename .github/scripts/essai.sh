#!/usr/bin/env bash
# Installe l'application comme un utilisateur, la démarre et vérifie qu'elle crée sa base.
# Une capture d'écran est gardée dans essai/ pour voir l'interface de chaque système.
set -euo pipefail
systeme=$1
identifiant=com.fichesjoueurs.desktop
mkdir -p essai

attendre_base() { # chemin de la base, pid
  for _ in $(seq 60); do
    if [ -s "$1" ]; then
      echo "Base créée : $1"
      sleep 8 # le temps d'afficher l'interface
      return 0
    fi
    kill -0 "$2" 2>/dev/null || { echo "L'application s'est arrêtée au démarrage." >&2; return 1; }
    sleep 1
  done
  echo "La base n'a pas été créée en une minute." >&2
  return 1
}

case $systeme in
  linux)
    sudo apt-get install -y ./installateurs/*.deb
    for programme in fiches-joueurs ./installateurs/*.AppImage; do
      if [ -f "$programme" ]; then chmod +x "$programme"; fi
      donnees=$(mktemp -d)
      nom=$(basename "$programme")
      Xvfb :99 -screen 0 1280x800x24 >/dev/null 2>&1 &
      ecran=$!
      sleep 2
      DISPLAY=:99 XDG_DATA_HOME=$donnees APPIMAGE_EXTRACT_AND_RUN=1 "$programme" >"essai/$nom.log" 2>&1 &
      application=$!
      attendre_base "$donnees/$identifiant/fiches-joueurs.db" "$application"
      import -display :99 -window root "essai/$nom.png" || true
      kill "$application" "$ecran" 2>/dev/null || true
      wait "$application" "$ecran" 2>/dev/null || true
    done
    ;;
  windows)
    # Installation silencieuse, pour l'utilisateur courant.
    MSYS_NO_PATHCONV=1 ./installateurs/*.exe /S
    programme="$(cygpath "$LOCALAPPDATA")/Fiches joueurs/fiches-joueurs.exe"
    for _ in $(seq 60); do [ -f "$programme" ] && break; sleep 1; done
    sleep 3
    "$programme" >essai/windows.log 2>&1 &
    attendre_base "$(cygpath "$APPDATA")/$identifiant/fiches-joueurs.db" $!
    powershell -NoProfile -Command '
      Add-Type -AssemblyName System.Windows.Forms, System.Drawing
      $zone = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
      $image = New-Object System.Drawing.Bitmap $zone.Width, $zone.Height
      [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($zone.Location, [System.Drawing.Point]::Empty, $zone.Size)
      $image.Save("$PWD\essai\windows.png")' || true
    taskkill //F //IM fiches-joueurs.exe || true
    ;;
  macos)
    point=$(mktemp -d)
    hdiutil attach installateurs/*.dmg -mountpoint "$point" -nobrowse -quiet
    mkdir -p "$HOME/Applications"
    cp -R "$point/Fiches joueurs.app" "$HOME/Applications/"
    hdiutil detach "$point" -quiet
    application="$HOME/Applications/Fiches joueurs.app"
    codesign --verify --deep --strict "$application"
    # Le même fichier doit convenir aux Mac Intel et à puce Apple.
    processeurs=$(lipo -archs "$application/Contents/MacOS/fiches-joueurs")
    echo "Processeurs : $processeurs"
    [[ $processeurs == *x86_64* && $processeurs == *arm64* ]]
    "$application/Contents/MacOS/fiches-joueurs" >essai/macos.log 2>&1 &
    attendre_base "$HOME/Library/Application Support/$identifiant/fiches-joueurs.db" $!
    screencapture -x essai/macos.png || true
    pkill -x fiches-joueurs || true
    ;;
  *)
    echo "Système inconnu : $systeme" >&2
    exit 1
    ;;
esac
