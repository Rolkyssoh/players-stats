use tauri::State;

use crate::{
    db::{self, Database},
    error::Result,
    models::Source,
};

#[tauri::command]
pub fn list_sources(db: State<Database>) -> Result<Vec<Source>> {
    db.with(|conn| db::sources::list(conn))
}

/// Crée une source, ou la renomme si `id` est fourni.
#[tauri::command]
pub fn save_source(db: State<Database>, id: Option<i64>, name: String) -> Result<i64> {
    db.with(|conn| db::sources::save(conn, id, &name))
}

#[tauri::command]
pub fn delete_source(db: State<Database>, id: i64) -> Result<()> {
    db.with(|conn| db::sources::delete(conn, id))
}
