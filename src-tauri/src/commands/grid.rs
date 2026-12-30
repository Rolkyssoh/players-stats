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
