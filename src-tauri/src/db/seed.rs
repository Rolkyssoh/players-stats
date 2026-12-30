use std::collections::HashMap;

use rusqlite::{Transaction, params};
use serde::Deserialize;

use crate::{
    error::{AppError, Result},
    text::name_key,
};

/// Annexes A, B et C du cahier des charges.
const INITIAL_GRID: &str = include_str!("../../resources/grille_initiale.json");

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Seed {
    categories: Vec<String>,
    importances: Vec<Importance>,
    sources: Vec<Source>,
    positions: Vec<Position>,
    statistics: Vec<Statistic>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Importance {
    name: String,
    color: String,
    hidden_by_default: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Source {
    name: String,
    built_in: bool,
}

#[derive(Deserialize)]
struct Position {
    name: String,
    comment: Option<String>,
    radar: Vec<String>,
}

#[derive(Deserialize)]
struct Statistic {
    name: String,
    category: String,
    kind: String,
    direction: String,
    /// Importance par nom de poste.
    importance: HashMap<String, String>,
}

fn find(ids: &HashMap<String, i64>, name: &str) -> Result<i64> {
    ids.get(name).copied().ok_or_else(|| AppError::Seed(format!("« {name} » est inconnu")))
}

pub fn load_initial_grid(tx: &Transaction) -> Result<()> {
    let seed: Seed =
        serde_json::from_str(INITIAL_GRID).map_err(|e| AppError::Seed(e.to_string()))?;

    let mut categories = HashMap::new();
    for (order, name) in (1i64..).zip(&seed.categories) {
        tx.execute(
            "INSERT INTO category (name, name_key, sort_order) VALUES (?1, ?2, ?3)",
            params![name, name_key(name), order],
        )?;
        categories.insert(name.clone(), tx.last_insert_rowid());
    }

    let mut importances = HashMap::new();
    for (order, i) in (1i64..).zip(&seed.importances) {
        tx.execute(
            "INSERT INTO importance (name, name_key, sort_order, color, hidden_by_default)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![i.name, name_key(&i.name), order, i.color, i.hidden_by_default],
        )?;
        importances.insert(i.name.clone(), tx.last_insert_rowid());
    }

    for s in &seed.sources {
        tx.execute(
            "INSERT INTO source (name, name_key, built_in) VALUES (?1, ?2, ?3)",
            params![s.name, name_key(&s.name), s.built_in],
        )?;
    }

    let mut statistics = HashMap::new();
    for s in &seed.statistics {
        tx.execute(
            "INSERT INTO statistic (name, name_key, category_id, kind, direction)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                s.name,
                name_key(&s.name),
                find(&categories, &s.category)?,
                s.kind,
                s.direction
            ],
        )?;
        statistics.insert(s.name.clone(), tx.last_insert_rowid());
    }

    for p in &seed.positions {
        tx.execute(
            "INSERT INTO position (name, name_key, comment) VALUES (?1, ?2, ?3)",
            params![p.name, name_key(&p.name), p.comment],
        )?;
        let position_id = tx.last_insert_rowid();
        for name in &p.radar {
            find(&statistics, name)?;
        }
        for s in &seed.statistics {
            let importance = s.importance.get(&p.name).ok_or_else(|| {
                AppError::Seed(format!("importance de « {} » absente pour « {} »", s.name, p.name))
            })?;
            tx.execute(
                "INSERT INTO position_statistic
                   (position_id, statistic_id, importance_id, radar_default)
                 VALUES (?1, ?2, ?3, ?4)",
                params![
                    position_id,
                    find(&statistics, &s.name)?,
                    find(&importances, importance)?,
                    p.radar.contains(&s.name)
                ],
            )?;
        }
    }
    Ok(())
}
