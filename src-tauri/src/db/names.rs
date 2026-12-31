//! Règles communes aux éléments nommés : nom obligatoire, unique, et ordre d'affichage.

use std::collections::HashSet;

use rusqlite::{Connection, params};

use crate::{
    error::{AppError, Result},
    text::{clean, name_key},
};

/// Tables ayant une colonne `name_key` unique. Le nom de table ne vient jamais de l'utilisateur.
#[derive(Clone, Copy)]
pub enum Named {
    Position,
    Category,
    Importance,
    Statistic,
}

impl Named {
    fn table(self) -> &'static str {
        match self {
            Self::Position => "position",
            Self::Category => "category",
            Self::Importance => "importance",
            Self::Statistic => "statistic",
        }
    }
}

/// Nettoie le nom et vérifie qu'il est libre (RG-01). Renvoie le nom et sa clé.
pub fn unique_name(
    conn: &Connection,
    table: Named,
    id: Option<i64>,
    name: &str,
) -> Result<(String, String)> {
    let name = clean(name);
    let key = name_key(&name);
    if key.is_empty() {
        return Err(AppError::invalid("name", "Indiquez un nom."));
    }
    let taken: bool = conn.query_row(
        &format!(
            "SELECT EXISTS (SELECT 1 FROM {} WHERE name_key = ?1 AND id IS NOT ?2)",
            table.table()
        ),
        params![key, id],
        |r| r.get(0),
    )?;
    if taken {
        return Err(AppError::invalid("name", "Ce nom est déjà utilisé."));
    }
    Ok((name, key))
}

/// Range une table à `sort_order` dans l'ordre donné, qui doit citer chaque ligne une fois.
pub fn reorder(conn: &mut Connection, table: Named, ids: &[i64]) -> Result<()> {
    let tx = conn.transaction()?;
    let known: HashSet<i64> = tx
        .prepare(&format!("SELECT id FROM {}", table.table()))?
        .query_map([], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    if ids.len() != known.len() || ids.iter().copied().collect::<HashSet<_>>() != known {
        return Err(AppError::Conflict("La liste a changé entre-temps. Recommencez.".into()));
    }
    for (order, id) in (1i64..).zip(ids) {
        tx.execute(
            &format!("UPDATE {} SET sort_order = ?1 WHERE id = ?2", table.table()),
            [order, *id],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// Prochain rang libre, pour ajouter en fin de liste.
pub fn next_order(conn: &Connection, table: Named) -> Result<i64> {
    let sql = format!("SELECT ifnull(max(sort_order), 0) + 1 FROM {}", table.table());
    Ok(conn.query_row(&sql, [], |r| r.get(0))?)
}

/// Remplaçant exigé pour supprimer un élément utilisé ; il doit exister et être différent.
pub fn check_replacement(
    conn: &Connection,
    table: Named,
    id: i64,
    replacement: Option<i64>,
) -> Result<i64> {
    let missing = || AppError::invalid("replacement", "Choisissez un remplacement.");
    let replacement = replacement.filter(|r| *r != id).ok_or_else(missing)?;
    let exists: bool = conn.query_row(
        &format!("SELECT EXISTS (SELECT 1 FROM {} WHERE id = ?1)", table.table()),
        [replacement],
        |r| r.get(0),
    )?;
    if exists { Ok(replacement) } else { Err(missing()) }
}
