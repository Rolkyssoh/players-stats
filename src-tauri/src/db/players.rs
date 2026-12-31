use rusqlite::{Connection, OptionalExtension, params};

use super::observations;
use crate::{
    error::{AppError, Result},
    models::{Player, PlayerInput, PlayerSummary},
    text::{clean, name_key},
};

const NOT_FOUND: AppError = AppError::NotFound("Ce joueur n’existe plus.");

pub fn list(conn: &Connection) -> Result<Vec<PlayerSummary>> {
    let mut stmt = conn.prepare(
        "SELECT p.id, p.name, p.position_id, pos.name, p.club,
                (SELECT max(season) FROM observation o WHERE o.player_id = p.id)
           FROM player p
           JOIN position pos ON pos.id = p.position_id
          ORDER BY p.name_key, p.id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(PlayerSummary {
                id: r.get(0)?,
                name: r.get(1)?,
                position_id: r.get(2)?,
                position: r.get(3)?,
                club: r.get(4)?,
                latest_season: r.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

pub fn get(conn: &Connection, id: i64) -> Result<Player> {
    let mut player = conn
        .query_row(
            "SELECT p.id, p.name, p.position_id, pos.name, p.club, p.birth_date, p.foot
               FROM player p
               JOIN position pos ON pos.id = p.position_id
              WHERE p.id = ?1",
            [id],
            |r| {
                Ok(Player {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    position_id: r.get(2)?,
                    position: r.get(3)?,
                    club: r.get(4)?,
                    birth_date: r.get(5)?,
                    foot: r.get(6)?,
                    observations: Vec::new(),
                })
            },
        )
        .optional()?
        .ok_or(NOT_FOUND)?;
    player.observations = observations::list(conn, id)?;
    Ok(player)
}

pub fn save(conn: &mut Connection, input: &PlayerInput) -> Result<i64> {
    let tx = conn.transaction()?;
    let id = save_in(&tx, input)?;
    tx.commit()?;
    Ok(id)
}

/// Comme `save`, dans la transaction de l'appelant.
pub fn save_in(tx: &Connection, input: &PlayerInput) -> Result<i64> {
    let name = clean(&input.name);
    if name.is_empty() {
        return Err(AppError::invalid("name", "Indiquez le nom du joueur."));
    }
    let club = input.club.as_deref().map(clean).filter(|c| !c.is_empty());
    let birth_date = input.birth_date.as_deref().map(str::trim).filter(|d| !d.is_empty());

    let position_exists: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM position WHERE id = ?1)",
        [input.position_id],
        |r| r.get(0),
    )?;
    if !position_exists {
        return Err(AppError::invalid("positionId", "Choisissez un poste."));
    }
    if let Some(date) = birth_date {
        // `date()` corrige les dates impossibles : 2005-02-30 deviendrait 2005-03-02.
        let valid: bool = tx.query_row(
            "SELECT ifnull(date(?1) = ?1 AND ?1 BETWEEN '1900-01-01' AND date('now', 'localtime'), 0)",
            [date],
            |r| r.get(0),
        )?;
        if !valid {
            return Err(AppError::invalid(
                "birthDate",
                "Cette date de naissance n’est pas valide.",
            ));
        }
    }

    let id = match input.id {
        Some(id) => {
            let changed = tx.execute(
                "UPDATE player
                    SET name = ?1, name_key = ?2, position_id = ?3, club = ?4, birth_date = ?5,
                        foot = ?6, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                  WHERE id = ?7",
                params![name, name_key(&name), input.position_id, club, birth_date, input.foot, id],
            )?;
            if changed == 0 {
                return Err(NOT_FOUND);
            }
            id
        }
        None => {
            tx.execute(
                "INSERT INTO player
                   (name, name_key, position_id, club, birth_date, foot, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6,
                         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
                params![name, name_key(&name), input.position_id, club, birth_date, input.foot],
            )?;
            tx.last_insert_rowid()
        }
    };
    Ok(id)
}

/// Supprime le joueur, ses périodes et ses valeurs.
pub fn delete(conn: &Connection, id: i64) -> Result<()> {
    match conn.execute("DELETE FROM player WHERE id = ?1", [id])? {
        0 => Err(NOT_FOUND),
        _ => Ok(()),
    }
}
