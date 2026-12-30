use tauri::State;

use crate::{
    db::{self, Database},
    error::Result,
    models::ObservationInput,
};

/// Crée ou modifie une période et ses valeurs, et renvoie son identifiant.
#[tauri::command]
pub fn save_observation(db: State<Database>, observation: ObservationInput) -> Result<i64> {
    db.with(|conn| db::observations::save(conn, &observation))
}

#[tauri::command]
pub fn delete_observation(db: State<Database>, id: i64) -> Result<()> {
    db.with(|conn| db::observations::delete(conn, id))
}
