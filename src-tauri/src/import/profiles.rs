//! Associations de colonnes mémorisées par source (IV-03).

use std::collections::HashSet;

use rusqlite::{Connection, params};

use super::{ColumnMapping, Target};
use crate::{
    error::{AppError, Result},
    models::ImportProfile,
};

pub fn list(conn: &Connection) -> Result<Vec<ImportProfile>> {
    let mut stmt = conn.prepare(
        "SELECT p.id, p.source_id, p.name,
                (SELECT count(*) FROM import_profile_column c WHERE c.profile_id = p.id)
           FROM import_profile p ORDER BY p.source_id, p.id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(ImportProfile {
                id: r.get(0)?,
                source_id: r.get(1)?,
                name: r.get(2)?,
                column_count: r.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

fn columns(conn: &Connection, profile_id: i64) -> Result<Vec<ColumnMapping>> {
    let mut stmt = conn.prepare(
        "SELECT c.header, c.target, c.statistic_id, c.basis
           FROM import_profile_column c
           LEFT JOIN statistic s ON s.id = c.statistic_id
          WHERE c.profile_id = ?1 AND ifnull(s.archived, 0) = 0",
    )?;
    let rows = stmt
        .query_map([profile_id], |r| Ok((r.get(0)?, r.get::<_, String>(1)?, r.get(2)?, r.get(3)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(rows
        .into_iter()
        .filter_map(|(header, target, statistic_id, basis)| {
            Some(ColumnMapping { header, target: Target::from_sql(&target)?, statistic_id, basis })
        })
        .collect())
}

/// Profil dont toutes les colonnes sont dans le fichier ; le plus complet s'il y en a plusieurs.
pub fn matching(
    conn: &Connection,
    headers: &[String],
) -> Result<Option<(ImportProfile, Vec<ColumnMapping>)>> {
    let headers: HashSet<&str> = headers.iter().map(String::as_str).collect();
    let mut best = None;
    for profile in list(conn)? {
        let columns = columns(conn, profile.id)?;
        let fits =
            !columns.is_empty() && columns.iter().all(|c| headers.contains(c.header.as_str()));
        let better = best.as_ref().is_none_or(|(_, c): &(_, Vec<_>)| columns.len() > c.len());
        if fits && better {
            best = Some((profile, columns));
        }
    }
    Ok(best)
}

/// Mémorise l'association. Un profil de la même source ayant les mêmes en-têtes est mis à jour.
pub fn save(conn: &Connection, source_id: i64, mapping: &[ColumnMapping]) -> Result<()> {
    let headers =
        |c: &[ColumnMapping]| -> HashSet<String> { c.iter().map(|c| c.header.clone()).collect() };
    let profiles: Vec<_> = list(conn)?.into_iter().filter(|p| p.source_id == source_id).collect();
    let mut known = None;
    for p in &profiles {
        if headers(&columns(conn, p.id)?) == headers(mapping) {
            known = Some(p.id);
        }
    }
    let id = match known {
        Some(id) => {
            conn.execute("DELETE FROM import_profile_column WHERE profile_id = ?1", [id])?;
            id
        }
        None => {
            let name = (1..)
                .map(|n| format!("Format {n}"))
                .find(|n| profiles.iter().all(|p| p.name != *n))
                .unwrap_or_default();
            conn.execute(
                "INSERT INTO import_profile (source_id, name) VALUES (?1, ?2)",
                params![source_id, name],
            )?;
            conn.last_insert_rowid()
        }
    };
    let mut insert = conn.prepare(
        "INSERT INTO import_profile_column (profile_id, header, target, statistic_id, basis)
         VALUES (?1, ?2, ?3, ?4, ?5)",
    )?;
    for c in mapping {
        insert.execute(params![id, c.header, c.target.as_sql(), c.statistic_id, c.basis])?;
    }
    Ok(())
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    match conn.execute("DELETE FROM import_profile WHERE id = ?1", [id])? {
        0 => Err(AppError::NotFound("Ce format d’import n’existe plus.")),
        _ => Ok(()),
    }
}
