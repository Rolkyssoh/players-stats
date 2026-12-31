//! Reconnaissance des colonnes d'après leur en-tête. Simple proposition, à vérifier par l'utilisateur.

use std::collections::{HashMap, HashSet};

use rusqlite::Connection;
use serde::Deserialize;

use super::{ColumnMapping, Target};
use crate::{
    error::{AppError, Result},
    models::Statistic,
    text::name_key,
};

const ALIASES: &str = include_str!("../../resources/alias_colonnes.json");

#[derive(Deserialize)]
struct Aliases {
    fields: HashMap<String, Vec<String>>,
    volumes: HashMap<String, Vec<String>>,
    percents: HashMap<String, Vec<String>>,
}

/// Sépare un en-tête en nom et mode : « Duels per 90 » donne (« duels », `per90`).
fn split_basis(header: &str) -> (String, &'static str) {
    let mut key = name_key(header);
    if key.contains('%') {
        return (tidy(&key.replace('%', " ")), "percent");
    }
    for mark in [
        " per 90 minutes",
        " par 90 minutes",
        " per 90 min",
        " par 90 min",
        " per 90",
        " par 90",
        " / 90",
        "/90",
        " p90",
    ] {
        if let Some(base) = key.strip_suffix(mark) {
            key = tidy(base);
            return (key, "per90");
        }
    }
    (tidy(&key), "total")
}

fn tidy(key: &str) -> String {
    name_key(key.trim_matches(|c: char| c.is_whitespace() || ",;:.()".contains(c)))
}

pub fn list_statistics(conn: &Connection) -> Result<Vec<Statistic>> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.name, s.kind FROM statistic s JOIN category c ON c.id = s.category_id
          WHERE s.archived = 0 ORDER BY c.sort_order, c.id, s.id",
    )?;
    let rows = stmt
        .query_map([], |r| Ok(Statistic { id: r.get(0)?, name: r.get(1)?, kind: r.get(2)? }))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

pub fn suggest(conn: &Connection, headers: &[String]) -> Result<Vec<ColumnMapping>> {
    let aliases: Aliases =
        serde_json::from_str(ALIASES).map_err(|e| AppError::Import(e.to_string()))?;

    let mut fields: HashMap<String, Target> = HashMap::new();
    for (field, names) in &aliases.fields {
        let target = match field.as_str() {
            "name" => Target::Name,
            "club" => Target::Club,
            "birth_date" => Target::BirthDate,
            "season" => Target::Season,
            "competition" => Target::Competition,
            _ => Target::Minutes,
        };
        fields.extend(names.iter().map(|n| (name_key(n), target)));
    }
    let mut volumes: HashMap<String, i64> = HashMap::new();
    let mut percents: HashMap<String, i64> = HashMap::new();
    for s in list_statistics(conn)? {
        let (known, list) = if s.kind == "percent" {
            (aliases.percents.get(&s.name), &mut percents)
        } else {
            (aliases.volumes.get(&s.name), &mut volumes)
        };
        for name in known.into_iter().flatten().chain([&s.name]) {
            list.insert(split_basis(name).0, s.id);
        }
    }

    // Une donnée ne vient que d'une colonne. Un total est plus précis qu'une moyenne
    // arrondie : il est préféré si le fichier donne aussi les minutes.
    let has_minutes = headers.iter().any(|h| fields.get(&name_key(h)) == Some(&Target::Minutes));
    let mut parsed: Vec<_> = headers.iter().map(|h| (h, split_basis(h))).collect();
    parsed.sort_by_key(|(_, (_, basis))| (*basis == "per90") == has_minutes);

    let mut used_fields = HashSet::new();
    let mut used_statistics = HashSet::new();
    let mut found = HashMap::new();
    for (header, (base, basis)) in parsed {
        let mapping = |target, statistic_id, basis: Option<&str>| ColumnMapping {
            header: header.clone(),
            target,
            statistic_id,
            basis: basis.map(str::to_owned),
        };
        if let Some(target) = fields.get(&name_key(header)) {
            if used_fields.insert(*target) {
                found.insert(header, mapping(*target, None, None));
            }
        } else if let Some(id) = if basis == "percent" { &percents } else { &volumes }.get(&base)
            && used_statistics.insert(*id)
        {
            found.insert(header, mapping(Target::Statistic, Some(*id), Some(basis)));
        }
    }
    Ok(headers.iter().filter_map(|h| found.remove(h)).collect())
}

#[cfg(test)]
mod tests {
    use super::split_basis;

    #[test]
    fn mode_lu_dans_l_en_tete() {
        for (header, base, basis) in [
            ("Defensive duels per 90", "defensive duels", "per90"),
            ("Duels défensifs par 90", "duels defensifs", "per90"),
            ("Shots on target, %", "shots on target", "percent"),
            ("% Tirs cadrés", "tirs cadres", "percent"),
            ("Goals", "goals", "total"),
        ] {
            assert_eq!(split_basis(header), (base.to_owned(), basis), "{header}");
        }
    }
}
