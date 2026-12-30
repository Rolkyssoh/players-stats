import { getCurrentWindow } from "@tauri-apps/api/window";

/** Bloque la fermeture de la fenêtre et prévient l'interface. Renvoie la fonction d'arrêt. */
export function interceptClose(onAttempt: () => void): () => void {
  const listening = getCurrentWindow().onCloseRequested((event) => {
    event.preventDefault();
    onAttempt();
  });
  return () => void listening.then((stop) => stop());
}

export const closeWindow = () => void getCurrentWindow().destroy();
