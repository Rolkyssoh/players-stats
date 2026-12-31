use std::path::{Path, PathBuf};

use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder, FilePath};

use crate::{
    db::{Database, backup},
    error::{AppError, Result},
    models::{ChosenBackup, Storage},
};

fn dialog(window: &WebviewWindow, title: &str) -> FileDialogBuilder<tauri::Wry> {
    window
        .dialog()
        .file()
        .set_parent(window)
        .set_title(title)
        .add_filter("Sauvegarde Fiches joueurs", &["db"])
}

fn local(path: FilePath) -> Result<PathBuf> {
    path.into_path().map_err(|_| AppError::Backup("Choisissez un fichier de cet ordinateur."))
}

fn display(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[tauri::command]
pub fn get_storage(app: AppHandle, db: State<Database>) -> Storage {
    Storage {
        version: app.package_info().version.to_string(),
        path: display(db.path()),
        summary: db.summary().ok(),
        copies: db.automatic_copies(),
    }
}

/// Demande où enregistrer la sauvegarde. Renvoie son emplacement, ou rien si l'utilisateur annule.
// `async` : la fenêtre de choix bloque la commande, pas l'interface.
#[tauri::command]
pub async fn export_backup(
    window: WebviewWindow,
    db: State<'_, Database>,
) -> Result<Option<String>> {
    let day = backup::timestamp()?[..10].to_owned();
    let chosen = dialog(&window, "Enregistrer une sauvegarde")
        .set_file_name(format!("fiches-joueurs-{day}.db"))
        .blocking_save_file();
    let Some(chosen) = chosen else { return Ok(None) };
    let mut path = local(chosen)?;
    if path.extension().is_none() {
        path.set_extension("db");
        // La fenêtre n'a pas pu demander confirmation pour ce nom complété.
        if path.exists() {
            return Err(AppError::Conflict(format!(
                "{} existe déjà. Choisissez un autre nom.",
                display(&path)
            )));
        }
    }
    db.export(&path)?;
    Ok(Some(display(&path)))
}

/// Demande une sauvegarde et vérifie son contenu, sans rien restaurer.
#[tauri::command]
pub async fn choose_backup(window: WebviewWindow) -> Result<Option<ChosenBackup>> {
    let Some(chosen) = dialog(&window, "Choisir une sauvegarde").blocking_pick_file() else {
        return Ok(None);
    };
    let path = local(chosen)?;
    let summary = backup::inspect(&path)?;
    Ok(Some(ChosenBackup { path: display(&path), summary }))
}

#[tauri::command]
pub async fn restore_backup(db: State<'_, Database>, path: String) -> Result<()> {
    db.restore(Path::new(&path))
}
