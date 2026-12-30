use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::{
    error::{AppError, Result},
    models::{Grid, GridStatistic, Position},
};

const NOT_FOUND: AppError = AppError::NotFound("Ce poste n’existe plus.");

fn position(row: &Row) -> rusqlite::Result<Position> {
    Ok(Position { id: row.get(0)?, name: row.get(1)?, comment: row.get(2)? })
}

pub fn list_positions(conn: &Connection) -> Result<Vec<Position>> {
    let mut stmt = conn.prepare("SELECT id, name, comment FROM position ORDER BY id")?;
    let rows = stmt.query_map([], position)?.collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

/// Grille d'un poste, triée par rang d'importance puis ordre de catégorie (GR-02).
pub fn get_grid(conn: &Connection, position_id: i64) -> Result<Grid> {
    let position = conn
        .query_row("SELECT id, name, comment FROM position WHERE id = ?1", [position_id], position)
        .optional()?
        .ok_or(NOT_FOUND)?;

    let mut stmt = conn.prepare(
        "SELECT s.id, s.name, s.kind, s.direction, c.id, c.name, i.id, i.name, i.color,
                i.hidden_by_default, ps.radar_default
           FROM position_statistic ps
           JOIN statistic s ON s.id = ps.statistic_id
           JOIN category c ON c.id = s.category_id
           JOIN importance i ON i.id = ps.importance_id
          WHERE ps.position_id = ?1 AND s.archived = 0
          ORDER BY i.sort_order, i.id, c.sort_order, c.id, s.id",
    )?;
    let statistics = stmt
        .query_map([position_id], |r| {
            Ok(GridStatistic {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                direction: r.get(3)?,
                category_id: r.get(4)?,
                category: r.get(5)?,
                importance_id: r.get(6)?,
                importance: r.get(7)?,
                importance_color: r.get(8)?,
                importance_hidden: r.get(9)?,
                radar_default: r.get(10)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(Grid { position, statistics })
}

/// Modifie le commentaire d'un poste (GG-03) et le renvoie tel qu'il est enregistré.
/// Un texte vide le supprime.
pub fn save_comment(conn: &Connection, position_id: i64, comment: &str) -> Result<Option<String>> {
    let comment = comment.replace("\r\n", "\n");
    let comment = Some(comment.trim()).filter(|c| !c.is_empty());
    match conn
        .execute("UPDATE position SET comment = ?1 WHERE id = ?2", params![comment, position_id])?
    {
        0 => Err(NOT_FOUND),
        _ => Ok(comment.map(str::to_owned)),
    }
}
