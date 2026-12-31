use rusqlite::{Connection, params};

use super::names::{Named, unique_name};
use crate::error::{AppError, Result};

const NOT_FOUND: AppError = AppError::NotFound("Ce poste n’existe plus.");

/// Crée un poste, avec une grille vide ou la copie d'une autre (GG-01).
pub fn create(conn: &mut Connection, name: &str, copy_from: Option<i64>) -> Result<i64> {
    let tx = conn.transaction()?;
    let (name, key) = unique_name(&tx, Named::Position, None, name)?;
    if let Some(source) = copy_from {
        let exists: bool =
            tx.query_row("SELECT EXISTS (SELECT 1 FROM position WHERE id = ?1)", [source], |r| {
                r.get(0)
            })?;
        if !exists {
            return Err(NOT_FOUND);
        }
    }
    tx.execute("INSERT INTO position (name, name_key) VALUES (?1, ?2)", [&name, &key])?;
    let id = tx.last_insert_rowid();
    tx.execute(
        "INSERT INTO position_statistic (position_id, statistic_id, importance_id, radar_default)
         SELECT ?1, statistic_id, importance_id, radar_default
           FROM position_statistic WHERE position_id = ?2",
        params![id, copy_from],
    )?;
    tx.commit()?;
    Ok(id)
}

pub fn rename(conn: &Connection, id: i64, name: &str) -> Result<()> {
    let (name, key) = unique_name(conn, Named::Position, Some(id), name)?;
    match conn.execute(
        "UPDATE position SET name = ?1, name_key = ?2 WHERE id = ?3",
        params![name, key, id],
    )? {
        0 => Err(NOT_FOUND),
        _ => Ok(()),
    }
}

/// Supprime le poste et sa grille. Refusé tant que des joueurs y sont rattachés (GG-04).
pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    let players: i64 =
        conn.query_row("SELECT count(*) FROM player WHERE position_id = ?1", [id], |r| r.get(0))?;
    if players > 0 {
        return Err(AppError::Conflict(if players == 1 {
            "Un joueur est à ce poste. Changez son poste avant de le supprimer.".into()
        } else {
            format!("{players} joueurs sont à ce poste. Changez leur poste avant de le supprimer.")
        }));
    }
    match conn.execute("DELETE FROM position WHERE id = ?1", [id])? {
        0 => Err(NOT_FOUND),
        _ => Ok(()),
    }
}
