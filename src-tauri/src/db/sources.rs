use rusqlite::{Connection, OptionalExtension, params};

use crate::{
    error::{AppError, Result},
    models::Source,
    text::{clean, name_key},
};

const NOT_FOUND: AppError = AppError::NotFound("Cette source n’existe plus.");

pub fn list(conn: &Connection) -> Result<Vec<Source>> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.name, s.built_in,
                (SELECT count(*) FROM stat_value v WHERE v.source_id = s.id)
           FROM source s
          ORDER BY s.built_in DESC, s.name_key",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Source {
                id: r.get(0)?,
                name: r.get(1)?,
                built_in: r.get(2)?,
                value_count: r.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

pub fn save(conn: &mut Connection, id: Option<i64>, name: &str) -> Result<i64> {
    let name = clean(name);
    let key = name_key(&name);
    if name.is_empty() {
        return Err(AppError::invalid("name", "Indiquez le nom de la source."));
    }
    let tx = conn.transaction()?;
    let taken: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM source WHERE name_key = ?1 AND id IS NOT ?2)",
        params![key, id],
        |r| r.get(0),
    )?;
    if taken {
        return Err(AppError::invalid("name", "Une source porte déjà ce nom."));
    }
    let id = match id {
        Some(id) => {
            let changed = tx.execute(
                "UPDATE source SET name = ?1, name_key = ?2 WHERE id = ?3",
                params![name, key, id],
            )?;
            if changed == 0 {
                return Err(NOT_FOUND);
            }
            id
        }
        None => {
            tx.execute("INSERT INTO source (name, name_key) VALUES (?1, ?2)", [&name, &key])?;
            tx.last_insert_rowid()
        }
    };
    tx.commit()?;
    Ok(id)
}

pub fn delete(conn: &mut Connection, id: i64) -> Result<()> {
    let tx = conn.transaction()?;
    let (built_in, used): (bool, bool) = tx
        .query_row(
            "SELECT built_in,
                    EXISTS (SELECT 1 FROM stat_value WHERE source_id = s.id)
                    OR EXISTS (SELECT 1 FROM import_profile WHERE source_id = s.id)
               FROM source s WHERE id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or(NOT_FOUND)?;
    if built_in {
        return Err(AppError::Conflict("Cette source ne peut pas être supprimée.".into()));
    }
    if used {
        return Err(AppError::Conflict(
            "Cette source est utilisée par des valeurs ou un format d’import : elle ne peut pas être supprimée."
                .into(),
        ));
    }
    tx.execute("DELETE FROM source WHERE id = ?1", [id])?;
    tx.commit()?;
    Ok(())
}
