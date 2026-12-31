#!/usr/bin/env bash
# Range les installateurs construits dans installateurs/, avec un nom simple par système.
# Compatible avec bash 3.2, celui de macOS.
set -euo pipefail
version=$1
mkdir -p installateurs
shopt -s nullglob

ranger() { # motif, nom final
  local trouves=(src-tauri/target/release/bundle/$1 src-tauri/target/universal-apple-darwin/release/bundle/$1)
  case ${#trouves[@]} in
    0) ;;
    1) cp "${trouves[0]}" "installateurs/$2" ;;
    *)
      echo "Plusieurs fichiers pour $1 :" "${trouves[@]}" >&2
      exit 1
      ;;
  esac
}

ranger 'deb/*.deb' "Fiches-joueurs_${version}_linux.deb"
ranger 'appimage/*.AppImage' "Fiches-joueurs_${version}_linux.AppImage"
ranger 'nsis/*.exe' "Fiches-joueurs_${version}_windows.exe"
ranger 'dmg/*.dmg' "Fiches-joueurs_${version}_macos.dmg"
ls -lh installateurs
