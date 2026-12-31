use rusqlite::{Connection, params};

use super::names::{Named, check_replacement, next_order, unique_name};
use crate::{
    error::{AppError, Result},
    models::{Importance, ImportanceInput},
};

const NOT_FOUND: AppError = AppError::NotFound("Ce niveau d’importance n’existe plus.");

pub fn list(conn: &Connection) -> Result<Vec<Importance>> {
    let mut stmt = conn.prepare(
        "SELECT i.id, i.name, i.color, i.hidden_by_default,
                (SELECT count(*) FROM position_statistic ps WHERE ps.importance_id = i.id)
           FROM importance i ORDER BY i.sort_order, i.id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Importance {
                id: r.get(0)?,
                name: r.get(1)?,
                color: r.get(2)?,
                hidden: r.get(3)?,
                usage_count: r.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

/// Il doit toujours rester un niveau visible en dehors de celui-ci (IM-04).
fn check_other_visible(conn: &Connection, id: Option<i64>) -> Result<()> {
    let visible: bool = conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM importance WHERE NOT hidden_by_default AND id IS NOT ?1)",
        [id],
        |r| r.get(0),
    )?;
    if visible {
        Ok(())
    } else {
        Err(AppError::Conflict(
            "C’est le dernier niveau visible : il ne peut être ni masqué ni supprimé.".into(),
        ))
    }
}

pub fn save(conn: &mut Connection, input: &ImportanceInput) -> Result<i64> {
    let tx = conn.transaction()?;
    let (name, key) = unique_name(&tx, Named::Importance, input.id, &input.name)?;
    let color = input.color.trim();
    let valid = color.len() == 7
        && color.starts_with('#')
        && color[1..].bytes().all(|b| b.is_ascii_hexdigit());
    if !valid {
        return Err(AppError::invalid("color", "Choisissez une couleur."));
    }
    if input.hidden {
        check_other_visible(&tx, input.id)?;
    }
    let id = match input.id {
        None => {
            tx.execute(
                "INSERT INTO importance (name, name_key, sort_order, color, hidden_by_default)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![name, key, next_order(&tx, Named::Importance)?, color, input.hidden],
            )?;
            tx.last_insert_rowid()
        }
        Some(id) => {
            let changed = tx.execute(
                "UPDATE importance SET name = ?1, name_key = ?2, color = ?3, hidden_by_default = ?4 WHERE id = ?5",
                params![name, key, color, input.hidden, id],
            )?;
            if changed == 0 {
                return Err(NOT_FOUND);
            }
            id
        }
    };
    tx.commit()?;
    Ok(id)
}

/// Supprime un niveau ; dans les grilles, le niveau de remplacement prend sa place (IM-04).
pub fn delete(conn: &mut Connection, id: i64, replacement: Option<i64>) -> Result<()> {
    let tx = conn.transaction()?;
    check_other_visible(&tx, Some(id))?;
    let used: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM position_statistic WHERE importance_id = ?1)",
        [id],
        |r| r.get(0),
    )?;
    if used {
        let replacement = check_replacement(&tx, Named::Importance, id, replacement)?;
        tx.execute(
            "UPDATE position_statistic SET importance_id = ?1 WHERE importance_id = ?2",
            [replacement, id],
        )?;
    }
    if tx.execute("DELETE FROM importance WHERE id = ?1", [id])? == 0 {
        return Err(NOT_FOUND);
    }
    tx.commit()?;
    Ok(())
}
