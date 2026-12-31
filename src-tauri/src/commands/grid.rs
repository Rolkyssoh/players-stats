use tauri::State;

use crate::{
    db::{self, Database},
    error::Result,
    models::{Grid, Position},
};

#[tauri::command]
pub fn list_positions(db: State<Database>) -> Result<Vec<Position>> {
    db.with(|conn| db::grid::list_positions(conn))
}

#[tauri::command]
pub fn get_grid(db: State<Database>, position_id: i64) -> Result<Grid> {
    db.with(|conn| db::grid::get_grid(conn, position_id))
}

/// Renvoie le commentaire enregistré, ou rien s'il a été vidé.
#[tauri::command]
pub fn save_position_comment(
    db: State<Database>,
    position_id: i64,
    comment: String,
) -> Result<Option<String>> {
    db.with(|conn| db::grid::save_comment(conn, position_id, &comment))
}

/// Crée un poste ; `copy_from` donne la grille à dupliquer.
#[tauri::command]
pub fn create_position(db: State<Database>, name: String, copy_from: Option<i64>) -> Result<i64> {
    db.with(|conn| db::positions::create(conn, &name, copy_from))
}

#[tauri::command]
pub fn rename_position(db: State<Database>, id: i64, name: String) -> Result<()> {
    db.with(|conn| db::positions::rename(conn, id, &name))
}

#[tauri::command]
pub fn delete_position(db: State<Database>, id: i64) -> Result<()> {
    db.with(|conn| db::positions::delete(conn, id))
}

#[tauri::command]
pub fn set_grid_statistic(
    db: State<Database>,
    position_id: i64,
    statistic_id: i64,
    importance_id: i64,
    radar_default: bool,
) -> Result<()> {
    db.with(|conn| {
        db::grid::set_statistic(conn, position_id, statistic_id, importance_id, radar_default)
    })
}

#[tauri::command]
pub fn remove_grid_statistic(
    db: State<Database>,
    position_id: i64,
    statistic_id: i64,
) -> Result<()> {
    db.with(|conn| db::grid::remove_statistic(conn, position_id, statistic_id))
}
