//! Catalogue des statistiques, partagé par toutes les grilles (GG-05, GG-08, GG-09).

use rusqlite::{Connection, OptionalExtension, params};

use super::names::{Named, unique_name};
use crate::{
    error::{AppError, Result},
    models::{CatalogueStatistic, StatisticInput},
};

const NOT_FOUND: AppError = AppError::NotFound("Cette statistique n’existe plus.");

pub fn list(conn: &Connection) -> Result<Vec<CatalogueStatistic>> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.name, s.kind, s.direction, s.category_id, c.name, s.archived,
                (SELECT count(*) FROM position_statistic ps WHERE ps.statistic_id = s.id),
                (SELECT count(*) FROM stat_value v WHERE v.statistic_id = s.id)
           FROM statistic s JOIN category c ON c.id = s.category_id
          ORDER BY c.sort_order, c.id, s.id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(CatalogueStatistic {
                id: r.get(0)?,
                name: r.get(1)?,
                kind: r.get(2)?,
                direction: r.get(3)?,
                category_id: r.get(4)?,
                category: r.get(5)?,
                archived: r.get(6)?,
                grid_count: r.get(7)?,
                value_count: r.get(8)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

fn value_count(conn: &Connection, id: i64) -> Result<i64> {
    Ok(conn
        .query_row("SELECT count(*) FROM stat_value WHERE statistic_id = ?1", [id], |r| r.get(0))?)
}

pub fn save(conn: &mut Connection, input: &StatisticInput) -> Result<i64> {
    let tx = conn.transaction()?;
    let (name, key) = unique_name(&tx, Named::Statistic, input.id, &input.name)?;
    let category: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM category WHERE id = ?1)",
        [input.category_id],
        |r| r.get(0),
    )?;
    if !category {
        return Err(AppError::invalid("categoryId", "Choisissez une catégorie."));
    }
    let id = match input.id {
        None => {
            tx.execute(
                "INSERT INTO statistic (name, name_key, category_id, kind, direction)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![name, key, input.category_id, input.kind, input.direction],
            )?;
            tx.last_insert_rowid()
        }
        Some(id) => {
            let kind: String = tx
                .query_row("SELECT kind FROM statistic WHERE id = ?1", [id], |r| r.get(0))
                .optional()?
                .ok_or(NOT_FOUND)?;
            if kind != input.kind {
                if value_count(&tx, id)? > 0 {
                    return Err(AppError::invalid(
                        "kind",
                        "Le type ne peut plus changer : des valeurs sont déjà enregistrées.",
                    ));
                }
                // Le mode retenu pour les imports ne correspondrait plus au type.
                tx.execute("DELETE FROM import_profile_column WHERE statistic_id = ?1", [id])?;
            }
            tx.execute(
                "UPDATE statistic SET name = ?1, name_key = ?2, category_id = ?3, kind = ?4, direction = ?5
                  WHERE id = ?6",
                params![name, key, input.category_id, input.kind, input.direction, id],
            )?;
            id
        }
    };
    tx.commit()?;
    Ok(id)
}

/// Supprime la statistique, ou l'archive si des valeurs existent (GG-09). Renvoie `true` si archivée.
pub fn delete(conn: &mut Connection, id: i64) -> Result<bool> {
    let tx = conn.transaction()?;
    let archived = value_count(&tx, id)? > 0;
    let sql = if archived {
        "UPDATE statistic SET archived = 1 WHERE id = ?1"
    } else {
        "DELETE FROM statistic WHERE id = ?1"
    };
    if tx.execute(sql, [id])? == 0 {
        return Err(NOT_FOUND);
    }
    tx.commit()?;
    Ok(archived)
}

/// Remet une statistique archivée dans les grilles où elle était.
pub fn restore(conn: &Connection, id: i64) -> Result<()> {
    match conn.execute("UPDATE statistic SET archived = 0 WHERE id = ?1", [id])? {
        0 => Err(NOT_FOUND),
        _ => Ok(()),
    }
}
