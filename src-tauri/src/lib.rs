mod commands;
pub mod db;
pub mod error;
pub mod models;
pub mod text;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Une base illisible ne doit pas fermer l'application sans explication :
            // l'erreur est gardée et renvoyée par chaque commande à l'interface.
            let database = match app.path().app_data_dir() {
                Ok(dir) => db::Database::open(&dir.join("fiches-joueurs.db")),
                Err(e) => {
                    db::Database::unavailable(format!("Dossier de données introuvable : {e}"))
                }
            };
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::grid::list_positions,
            commands::grid::get_grid,
            commands::grid::save_position_comment,
            commands::players::list_players,
            commands::players::get_player,
            commands::players::save_player,
            commands::players::delete_player,
            commands::observations::save_observation,
            commands::observations::delete_observation,
            commands::sources::list_sources,
            commands::sources::save_source,
            commands::sources::delete_source,
            commands::backup::get_storage,
            commands::backup::export_backup,
            commands::backup::choose_backup,
            commands::backup::restore_backup,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au démarrage de l'application");
}
