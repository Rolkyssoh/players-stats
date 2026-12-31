mod commands;
pub mod db;
pub mod error;
pub mod import;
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
            app.manage(import::ImportSession::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::grid::list_positions,
            commands::grid::get_grid,
            commands::grid::save_position_comment,
            commands::grid::create_position,
            commands::grid::rename_position,
            commands::grid::delete_position,
            commands::grid::set_grid_statistic,
            commands::grid::remove_grid_statistic,
            commands::references::list_catalogue,
            commands::references::save_statistic,
            commands::references::delete_statistic,
            commands::references::restore_statistic,
            commands::references::list_categories,
            commands::references::save_category,
            commands::references::order_categories,
            commands::references::delete_category,
            commands::references::list_importances,
            commands::references::save_importance,
            commands::references::order_importances,
            commands::references::delete_importance,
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
            commands::import::choose_import_file,
            commands::import::read_import_file,
            commands::import::preview_import,
            commands::import::apply_import,
            commands::import::list_statistics,
            commands::import::list_import_profiles,
            commands::import::delete_import_profile,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au démarrage de l'application");
}
