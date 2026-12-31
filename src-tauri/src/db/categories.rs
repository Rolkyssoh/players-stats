use rusqlite::{Connection, params};

use super::names::{Named, check_replacement, next_order, unique_name};
use crate::{
    error::{AppError, Result},
    models::Category,
};

const NOT_FOUND: AppError = AppError::NotFound("Cette catégorie n’existe plus.");

pub fn list(conn: &Connection) -> Result<Vec<Category>> {
    let mut stmt = conn.prepare(
        "SELECT c.id, c.name, (SELECT count(*) FROM statistic s WHERE s.category_id = c.id)
           FROM category c ORDER BY c.sort_order, c.id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Category { id: r.get(0)?, name: r.get(1)?, statistic_count: r.get(2)? })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

pub fn save(conn: &Connection, id: Option<i64>, name: &str) -> Result<i64> {
    let (name, key) = unique_name(conn, Named::Category, id, name)?;
    let Some(id) = id else {
        conn.execute(
            "INSERT INTO category (name, name_key, sort_order) VALUES (?1, ?2, ?3)",
            params![name, key, next_order(conn, Named::Category)?],
        )?;
        return Ok(conn.last_insert_rowid());
    };
    match conn.execute(
        "UPDATE category SET name = ?1, name_key = ?2 WHERE id = ?3",
        params![name, key, id],
    )? {
        0 => Err(NOT_FOUND),
        _ => Ok(id),
    }
}

/// Supprime une catégorie. Ses statistiques, archivées comprises, passent dans la catégorie
/// de remplacement (CA-04).
pub fn delete(conn: &mut Connection, id: i64, replacement: Option<i64>) -> Result<()> {
    let tx = conn.transaction()?;
    let used: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM statistic WHERE category_id = ?1)",
        [id],
        |r| r.get(0),
    )?;
    if used {
        let replacement = check_replacement(&tx, Named::Category, id, replacement)?;
        tx.execute(
            "UPDATE statistic SET category_id = ?1 WHERE category_id = ?2",
            [replacement, id],
        )?;
    }
    if tx.execute("DELETE FROM category WHERE id = ?1", [id])? == 0 {
        return Err(NOT_FOUND);
    }
    tx.commit()?;
    Ok(())
}
