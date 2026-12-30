use tauri::State;

use crate::{
    db::{self, Database},
    error::Result,
    models::{Player, PlayerInput, PlayerSummary},
};

#[tauri::command]
pub fn list_players(db: State<Database>) -> Result<Vec<PlayerSummary>> {
    db.with(|conn| db::players::list(conn))
}

#[tauri::command]
pub fn get_player(db: State<Database>, id: i64) -> Result<Player> {
    db.with(|conn| db::players::get(conn, id))
}

/// Crée ou modifie un joueur et renvoie son identifiant.
#[tauri::command]
pub fn save_player(db: State<Database>, player: PlayerInput) -> Result<i64> {
    db.with(|conn| db::players::save(conn, &player))
}

#[tauri::command]
pub fn delete_player(db: State<Database>, id: i64) -> Result<()> {
    db.with(|conn| db::players::delete(conn, id))
}
