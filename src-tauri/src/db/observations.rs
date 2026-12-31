use std::collections::HashMap;

use rusqlite::{Connection, OptionalExtension, params};

use crate::{
    error::{AppError, Result},
    models::{Observation, ObservationInput, StatValue, StatValueInput},
    text::{clean, name_key},
};

const NOT_FOUND: AppError = AppError::NotFound("Cette période n’existe plus.");

/// Périodes d'un joueur, de la plus récente à la plus ancienne (RG-12).
pub fn list(conn: &Connection, player_id: i64) -> Result<Vec<Observation>> {
    let mut stmt = conn.prepare(
        "SELECT v.observation_id, v.statistic_id, v.value, v.basis, v.source_id
           FROM stat_value v
           JOIN observation o ON o.id = v.observation_id
          WHERE o.player_id = ?1
          ORDER BY v.statistic_id",
    )?;
    let mut values: HashMap<i64, Vec<StatValue>> = HashMap::new();
    let mut rows = stmt.query([player_id])?;
    while let Some(r) = rows.next()? {
        values.entry(r.get(0)?).or_default().push(StatValue {
            statistic_id: r.get(1)?,
            value: r.get(2)?,
            basis: r.get(3)?,
            source_id: r.get(4)?,
        });
    }

    let mut stmt = conn.prepare(
        "SELECT id, season, competition, minutes
           FROM observation
          WHERE player_id = ?1
          ORDER BY season DESC, updated_at DESC, id DESC",
    )?;
    let observations = stmt
        .query_map([player_id], |r| {
            let id = r.get(0)?;
            Ok(Observation {
                id,
                season: r.get(1)?,
                competition: r.get(2)?,
                minutes: r.get(3)?,
                values: values.remove(&id).unwrap_or_default(),
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(observations)
}

/// Accepte `2026`, `2025-2026` et `2025/2026`.
pub fn parse_season(raw: &str) -> Option<String> {
    let year = |s: &str| {
        let digits = s.len() == 4 && s.bytes().all(|b| b.is_ascii_digit());
        digits.then(|| s.parse::<u32>().ok()).flatten().filter(|y| (1900..=2100).contains(y))
    };
    let season = raw.trim().replace('/', "-");
    let valid = match season.split_once('-') {
        Some((first, second)) => year(second)? == year(first)? + 1,
        None => year(&season).is_some(),
    };
    valid.then_some(season)
}

pub fn save(conn: &mut Connection, input: &ObservationInput) -> Result<i64> {
    let tx = conn.transaction()?;
    let id = save_in(&tx, input)?;
    tx.commit()?;
    Ok(id)
}

/// Comme `save`, dans la transaction de l'appelant.
pub fn save_in(tx: &Connection, input: &ObservationInput) -> Result<i64> {
    let season = parse_season(&input.season).ok_or_else(|| {
        AppError::invalid("season", "Indiquez une saison comme 2026 ou 2025-2026.")
    })?;
    if input.minutes.is_some_and(|m| m < 0) {
        return Err(AppError::invalid("minutes", "Les minutes ne peuvent pas être négatives."));
    }
    let competition = clean(&input.competition);
    let competition_key = name_key(&competition);

    let duplicate: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM observation
                         WHERE player_id = ?1 AND season = ?2 AND competition_key = ?3
                           AND id IS NOT ?4)",
        params![input.player_id, season, competition_key, input.id],
        |r| r.get(0),
    )?;
    if duplicate {
        return Err(AppError::invalid(
            "season",
            "Ce joueur a déjà une période pour cette saison et cette compétition.",
        ));
    }

    let id = match input.id {
        Some(id) => {
            let changed = tx.execute(
                "UPDATE observation
                    SET season = ?1, competition = ?2, competition_key = ?3, minutes = ?4,
                        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                  WHERE id = ?5 AND player_id = ?6",
                params![season, competition, competition_key, input.minutes, id, input.player_id],
            )?;
            if changed == 0 {
                return Err(NOT_FOUND);
            }
            id
        }
        None => {
            tx.execute(
                "INSERT INTO observation
                   (player_id, season, competition, competition_key, minutes, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
                params![input.player_id, season, competition, competition_key, input.minutes],
            )?;
            tx.last_insert_rowid()
        }
    };
    for value in &input.values {
        save_value(tx, id, value)?;
    }
    Ok(id)
}

fn save_value(tx: &Connection, observation_id: i64, input: &StatValueInput) -> Result<()> {
    let Some(value) = input.value else {
        tx.execute(
            "DELETE FROM stat_value WHERE observation_id = ?1 AND statistic_id = ?2",
            [observation_id, input.statistic_id],
        )?;
        return Ok(());
    };
    let invalid = |message| AppError::invalid(format!("value:{}", input.statistic_id), message);

    let kind: String = tx
        .query_row("SELECT kind FROM statistic WHERE id = ?1", [input.statistic_id], |r| r.get(0))
        .optional()?
        .ok_or(AppError::NotFound("Une statistique saisie n’existe plus."))?;
    match (kind.as_str(), input.basis.as_str()) {
        ("percent", "percent") => {
            if !(0.0..=100.0).contains(&value) {
                return Err(invalid("Un pourcentage va de 0 à 100."));
            }
        }
        ("volume", "per90" | "total") => {
            if value < 0.0 {
                return Err(invalid("La valeur ne peut pas être négative."));
            }
        }
        _ => return Err(invalid("Le mode de saisie ne correspond pas à cette statistique.")),
    }
    tx.execute(
        "INSERT INTO stat_value (observation_id, statistic_id, value, basis, source_id)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (observation_id, statistic_id)
         DO UPDATE SET value = excluded.value, basis = excluded.basis, source_id = excluded.source_id",
        params![observation_id, input.statistic_id, value, input.basis, input.source_id],
    )?;
    Ok(())
}

pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    match conn.execute("DELETE FROM observation WHERE id = ?1", [id])? {
        0 => Err(NOT_FOUND),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::parse_season;

    #[test]
    fn saisons_acceptees_et_refusees() {
        assert_eq!(parse_season(" 2026 ").as_deref(), Some("2026"));
        assert_eq!(parse_season("2025-2026").as_deref(), Some("2025-2026"));
        assert_eq!(parse_season("2025/2026").as_deref(), Some("2025-2026"));
        for raw in ["", "25/26", "2025-2027", "2026-2025", "2025-", "2025-2026-2027", "abcd"] {
            assert_eq!(parse_season(raw), None, "{raw}");
        }
    }
}
