//! Calcule ce qu'un import changerait, puis l'applique. L'aperçu et l'import partagent le même
//! calcul : ce qui est montré est ce qui est écrit (IV-04 à IV-06).

use std::collections::{HashMap, HashSet};

use rusqlite::{Connection, OptionalExtension, params};

use super::{
    ColumnMapping, Decision, Identity, ImportPreview, ImportRequest, ImportResult, MatchStatus,
    MinutesChange, Rejected, Replaced, Target, ValueKey, find_period, period_name, profiles,
    read::{Cell, Decimal, Row, Table, parse_date, parse_number},
};
use crate::{
    db::{observations, players},
    error::{AppError, Result},
    models::{Observation, ObservationInput, PlayerInput, StatValueInput},
    text::{clean, name_key},
};

struct StatisticColumn {
    index: usize,
    header: String,
    id: i64,
    name: String,
    basis: String,
    hundredfold: bool,
}

/// Colonnes du fichier, repérées par leur position.
struct Columns {
    fields: HashMap<Target, (usize, String)>,
    statistics: Vec<StatisticColumn>,
}

struct Write {
    identity: usize,
    observation_id: Option<i64>,
    season: String,
    competition: String,
    minutes: Option<i64>,
    values: Vec<StatValueInput>,
}

struct Plan {
    preview: ImportPreview,
    writes: Vec<Write>,
}

struct KnownPlayer {
    id: i64,
    name: String,
    key: String,
    club_key: Option<String>,
    birth_date: Option<String>,
}

pub fn preview(conn: &Connection, table: &Table, request: &ImportRequest) -> Result<ImportPreview> {
    Ok(plan(conn, table, request)?.preview)
}

/// Écrit tout l'import en une seule transaction, ou rien.
pub fn apply(
    conn: &mut Connection,
    table: &Table,
    request: &ImportRequest,
) -> Result<ImportResult> {
    let tx = conn.transaction()?;
    let Plan { preview, writes } = plan(&tx, table, request)?;
    if preview.identities.iter().any(|i| i.decision.is_none()) {
        return Err(AppError::Import("Il reste des joueurs du fichier à associer.".into()));
    }
    if preview.fraction_columns.iter().any(|h| !request.fractions.contains_key(h)) {
        return Err(AppError::Import(
            "Précisez l’échelle des pourcentages avant d’importer.".into(),
        ));
    }

    let mut created: HashMap<usize, i64> = HashMap::new();
    let mut result = ImportResult {
        new_players: preview.new_players.len(),
        new_periods: preview.new_periods,
        added_values: preview.added_values,
        replaced_values: 0,
    };
    for write in &writes {
        let identity = &preview.identities[write.identity];
        let player_id = match identity.decision {
            Some(Decision::Existing { player_id }) => player_id,
            Some(Decision::Create { position_id }) => match created.get(&write.identity) {
                Some(id) => *id,
                None => {
                    let input = PlayerInput {
                        id: None,
                        name: identity.name.clone(),
                        position_id,
                        club: identity.club.clone(),
                        birth_date: identity.birth_date.clone(),
                        foot: None,
                    };
                    let id = players::save_in(&tx, &input)?;
                    created.insert(write.identity, id);
                    id
                }
            },
            _ => continue,
        };
        observations::save_in(
            &tx,
            &ObservationInput {
                id: write.observation_id,
                player_id,
                season: write.season.clone(),
                competition: write.competition.clone(),
                minutes: write.minutes,
                values: write.values.clone(),
            },
        )?;
    }
    result.replaced_values =
        writes.iter().map(|w| w.values.len()).sum::<usize>() - preview.added_values;

    // Le choix fait pour un joueur vaut pour les prochains fichiers de la même source.
    for (index, identity) in preview.identities.iter().enumerate() {
        let player_id = match identity.decision {
            Some(Decision::Existing { player_id })
                if request.decisions.contains_key(&identity.key) =>
            {
                player_id
            }
            Some(Decision::Create { .. }) => match created.get(&index) {
                Some(id) => *id,
                None => continue,
            },
            _ => continue,
        };
        tx.execute(
            "INSERT INTO player_alias (source_id, name_key, club_key, player_id)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT DO UPDATE SET player_id = excluded.player_id",
            params![
                request.source_id,
                name_key(&identity.name),
                name_key(identity.club.as_deref().unwrap_or_default()),
                player_id
            ],
        )?;
    }
    if request.remember_columns {
        profiles::save(&tx, request.source_id, &request.columns)?;
    }
    tx.commit()?;
    Ok(result)
}

/// Vérifie l'association des colonnes et les retrouve dans le fichier.
fn columns(conn: &Connection, table: &Table, request: &ImportRequest) -> Result<Columns> {
    let refuse = |message: String| AppError::invalid("columns", message);
    let mut fields = HashMap::new();
    let mut statistics: Vec<StatisticColumn> = Vec::new();
    for ColumnMapping { header, target, statistic_id, basis } in &request.columns {
        let index =
            table.headers.iter().position(|h| h == header).ok_or_else(|| {
                refuse(format!("La colonne « {header} » n’est pas dans ce fichier."))
            })?;
        if *target != Target::Statistic {
            if fields.insert(*target, (index, header.clone())).is_some() {
                return Err(refuse(format!(
                    "« {header} » : cette donnée vient déjà d’une autre colonne."
                )));
            }
            continue;
        }
        let (id, name, kind): (i64, String, String) = conn
            .query_row(
                "SELECT id, name, kind FROM statistic WHERE id = ?1 AND archived = 0",
                [statistic_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?
            .ok_or_else(|| refuse(format!("« {header} » : choisissez une statistique.")))?;
        let basis = basis.clone().unwrap_or_default();
        if !matches!(
            (kind.as_str(), basis.as_str()),
            ("percent", "percent") | ("volume", "per90" | "total")
        ) {
            return Err(refuse(format!("« {header} » : le mode ne correspond pas à « {name} ».")));
        }
        if statistics.iter().any(|s| s.id == id) {
            return Err(refuse(format!("« {name} » est associée à deux colonnes.")));
        }
        let hundredfold = basis == "percent" && request.fractions.get(header) == Some(&true);
        statistics.push(StatisticColumn {
            index,
            header: header.clone(),
            id,
            name,
            basis,
            hundredfold,
        });
    }
    if !fields.contains_key(&Target::Name) {
        return Err(refuse("Associez la colonne qui contient le nom des joueurs.".into()));
    }
    if statistics.is_empty() {
        return Err(refuse("Associez au moins une colonne à une statistique.".into()));
    }
    if !fields.contains_key(&Target::Season)
        && observations::parse_season(&request.season).is_none()
    {
        return Err(AppError::invalid("season", "Indiquez une saison comme 2026 ou 2025-2026."));
    }
    Ok(Columns { fields, statistics })
}

fn known_players(conn: &Connection) -> Result<Vec<KnownPlayer>> {
    let mut stmt = conn.prepare("SELECT id, name, name_key, club, birth_date FROM player")?;
    let rows = stmt
        .query_map([], |r| {
            Ok(KnownPlayer {
                id: r.get(0)?,
                name: r.get(1)?,
                key: r.get(2)?,
                club_key: r.get::<_, Option<String>>(3)?.map(|c| name_key(&c)),
                birth_date: r.get(4)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

fn aliases(conn: &Connection, source_id: i64) -> Result<HashMap<(String, String), i64>> {
    let mut stmt = conn
        .prepare("SELECT name_key, club_key, player_id FROM player_alias WHERE source_id = ?1")?;
    let rows = stmt
        .query_map([source_id], |r| Ok(((r.get(0)?, r.get(1)?), r.get(2)?)))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(rows)
}

/// « K. Mbappé » et « Kylian Mbappé », ou « Neymar » et « Neymar Jr ».
fn similar(a: &str, b: &str) -> bool {
    let words = |s: &str| -> Vec<String> {
        s.split([' ', '-', '.']).filter(|w| !w.is_empty()).map(str::to_owned).collect()
    };
    let (a, b) = (words(a), words(b));
    let (Some(first_a), Some(last_a), Some(first_b), Some(last_b)) =
        (a.first(), a.last(), b.first(), b.last())
    else {
        return false;
    };
    let same_initial =
        a.len() > 1 && b.len() > 1 && first_a.chars().next() == first_b.chars().next();
    let (short, long) = if a.len() <= b.len() { (&a, &b) } else { (&b, &a) };
    (last_a == last_b && same_initial) || short.iter().all(|w| w.len() >= 4 && long.contains(w))
}

/// Rapproche un joueur du fichier des joueurs existants : nom, puis naissance ou club (IV-04).
fn match_player(
    name: &str,
    club: Option<&str>,
    birth_date: Option<&str>,
    known: &[KnownPlayer],
    aliases: &HashMap<(String, String), i64>,
) -> (MatchStatus, Vec<i64>) {
    let key = name_key(name);
    let club_key = club.map(name_key);
    if let Some(id) = aliases.get(&(key.clone(), club_key.clone().unwrap_or_default())) {
        return (MatchStatus::Matched, vec![*id]);
    }
    let same: Vec<&KnownPlayer> = known.iter().filter(|p| p.key == key).collect();
    let born: Vec<_> = same
        .iter()
        .filter(|p| birth_date.is_some() && p.birth_date.as_deref() == birth_date)
        .collect();
    if let [only] = born[..] {
        return (MatchStatus::Matched, vec![only.id]);
    }
    let agrees = |a: Option<&str>, b: Option<&str>| a.is_none() || b.is_none() || a == b;
    let compatible: Vec<_> = same
        .iter()
        .filter(|p| {
            agrees(p.birth_date.as_deref(), birth_date)
                && agrees(p.club_key.as_deref(), club_key.as_deref())
        })
        .collect();
    let same_club: Vec<_> =
        compatible.iter().filter(|p| club_key.is_some() && p.club_key == club_key).collect();
    match (&compatible[..], &same_club[..]) {
        (_, [only]) => return (MatchStatus::Matched, vec![only.id]),
        ([only], _) if same.len() == 1 => return (MatchStatus::Matched, vec![only.id]),
        _ => {}
    }
    let mut candidates: Vec<i64> = same.iter().map(|p| p.id).collect();
    candidates.extend(known.iter().filter(|p| p.key != key && similar(&p.key, &key)).map(|p| p.id));
    let status = if candidates.is_empty() { MatchStatus::Unknown } else { MatchStatus::Doubtful };
    (status, candidates)
}

/// Lit un nombre positif, ou explique pourquoi la cellule est refusée.
fn number(cell: &Cell, decimal: Decimal) -> std::result::Result<f64, &'static str> {
    let value = match cell {
        Cell::Number(n) => Some(*n),
        Cell::Text(s) => parse_number(s, decimal),
        _ => None,
    };
    match value {
        Some(n) if !n.is_finite() => Err("Ce n’est pas un nombre."),
        Some(n) if n < 0.0 => Err("La valeur ne peut pas être négative."),
        Some(n) => Ok(n),
        None => Err("Ce n’est pas un nombre."),
    }
}

/// Une ligne du fichier, une fois le joueur et la période lus.
struct ParsedRow<'a> {
    row: &'a Row,
    identity: usize,
    season: String,
    competition: String,
}

fn plan(conn: &Connection, table: &Table, request: &ImportRequest) -> Result<Plan> {
    let columns = columns(conn, table, request)?;
    let known = known_players(conn)?;
    let aliases = aliases(conn, request.source_id)?;
    let mut sources: HashMap<i64, (String, bool)> = HashMap::new();
    for source in crate::db::sources::list(conn)? {
        sources.insert(source.id, (source.name, source.built_in));
    }
    if !sources.contains_key(&request.source_id) {
        return Err(AppError::invalid("source", "Choisissez la source de ce fichier."));
    }

    let mut preview = ImportPreview::default();
    let rows = read_rows(table, request, &columns, &known, &aliases, &mut preview);
    preview.fraction_columns = fraction_columns(table, &columns);

    let accepted: HashSet<&ValueKey> = request.accepted.iter().collect();
    let mut histories: HashMap<i64, Vec<Observation>> = HashMap::new();
    let mut seen: HashMap<(i64, String, String), u64> = HashMap::new();
    let mut new_players = HashSet::new();
    let mut writes = Vec::new();
    for parsed in rows {
        let ParsedRow { row, identity: index, season, competition } = parsed;
        let identity = &preview.identities[index];
        // Un joueur à créer est repéré par un numéro négatif, sans risque de confusion.
        let (player, existing) = match identity.decision {
            None => continue,
            Some(Decision::Ignore) => {
                preview.ignored_lines += 1;
                continue;
            }
            Some(Decision::Existing { player_id }) => (player_id, true),
            Some(Decision::Create { .. }) => (-1 - index as i64, false),
        };
        let name = match known.iter().find(|p| p.id == player) {
            Some(p) => p.name.clone(),
            None => identity.name.clone(),
        };
        let competition_key = name_key(&competition);
        if let Some(line) = seen.insert((player, season.clone(), competition_key.clone()), row.line)
        {
            seen.insert((player, season, competition_key), line);
            preview.rejected.push(Rejected {
                line: row.line,
                column: None,
                value: name,
                reason: format!("Même joueur et même période que la ligne {line}."),
            });
            continue;
        }
        if existing && !histories.contains_key(&player) {
            histories.insert(player, observations::list(conn, player)?);
        }
        let current =
            histories.get(&player).and_then(|o| find_period(o, &season, &competition_key));
        let period = period_name(&season, current.map_or(&competition, |o| &o.competition));

        let minutes = read_minutes(row, table, &columns, &mut preview);
        let old_minutes = current.and_then(|o| o.minutes);
        if let (Some(old), Some(new)) = (old_minutes, minutes)
            && old != new
        {
            preview.minutes_changed.push(MinutesChange {
                player: name.clone(),
                period: period.clone(),
                old,
                new,
            });
        }

        let mut values = Vec::new();
        for column in &columns.statistics {
            let cell = &row.cells[column.index];
            if cell.is_blank() {
                continue; // une cellule vide n'efface rien (RG-09)
            }
            let value = number(cell, table.decimal).and_then(|n| {
                let n = if column.hundredfold { n * 100.0 } else { n };
                let n = (n * 1e9).round() / 1e9; // 0,07 × 100 ne doit pas donner 7,000000000000001
                if column.basis == "percent" && n > 100.0 {
                    Err("Un pourcentage va de 0 à 100.")
                } else {
                    Ok(n)
                }
            });
            let value = match value {
                Ok(value) => value,
                Err(reason) => {
                    preview.rejected.push(Rejected {
                        line: row.line,
                        column: Some(column.header.clone()),
                        value: cell.display(),
                        reason: reason.into(),
                    });
                    continue;
                }
            };
            let old = current.and_then(|o| o.values.iter().find(|v| v.statistic_id == column.id));
            if let Some(old) = old {
                if old.value == value && old.basis == column.basis {
                    preview.unchanged_values += 1;
                    continue;
                }
                let (old_source, manual) = sources.get(&old.source_id).cloned().unwrap_or_default();
                preview.replaced.push(Replaced {
                    line: row.line,
                    statistic_id: column.id,
                    statistic: column.name.clone(),
                    player: name.clone(),
                    period: period.clone(),
                    old_value: old.value,
                    old_basis: old.basis.clone(),
                    old_source,
                    new_value: value,
                    new_basis: column.basis.clone(),
                    manual,
                });
                if manual
                    && !accepted.contains(&ValueKey { line: row.line, statistic_id: column.id })
                {
                    continue;
                }
            } else {
                preview.added_values += 1;
            }
            values.push(StatValueInput {
                statistic_id: column.id,
                value: Some(value),
                basis: column.basis.clone(),
                source_id: request.source_id,
            });
        }

        if !existing && new_players.insert(index) {
            preview.new_players.push(name);
        }
        if current.is_none() {
            preview.new_periods += 1;
        } else if values.is_empty() && (minutes.is_none() || minutes == old_minutes) {
            continue;
        }
        writes.push(Write {
            identity: index,
            observation_id: current.map(|o| o.id),
            season,
            competition: current.map_or(competition, |o| o.competition.clone()),
            minutes: minutes.or(old_minutes),
            values,
        });
    }
    preview.rejected.sort_by_key(|r| r.line);
    Ok(Plan { preview, writes })
}

/// Lit le joueur et la période de chaque ligne ; les lignes sans joueur ni saison sont rejetées.
fn read_rows<'a>(
    table: &'a Table,
    request: &ImportRequest,
    columns: &Columns,
    known: &[KnownPlayer],
    aliases: &HashMap<(String, String), i64>,
    preview: &mut ImportPreview,
) -> Vec<ParsedRow<'a>> {
    let cell = |row: &'a Row, target| {
        let (index, header) = columns.fields.get(&target)?;
        Some((&row.cells[*index], header)).filter(|(c, _)| !c.is_blank())
    };
    let text =
        |row, target| cell(row, target).map(|(c, _)| clean(&c.display())).filter(|s| !s.is_empty());
    let mut index_of: HashMap<String, usize> = HashMap::new();
    let mut rows = Vec::new();
    for row in &table.rows {
        let mut reject = |column: Option<&String>, value: String, reason: &str| {
            preview.rejected.push(Rejected {
                line: row.line,
                column: column.cloned(),
                value,
                reason: reason.into(),
            });
        };
        let Some(name) = text(row, Target::Name) else {
            reject(None, String::new(), "Le nom du joueur manque.");
            continue;
        };
        let raw_season = text(row, Target::Season).unwrap_or_else(|| request.season.clone());
        let Some(season) = observations::parse_season(&raw_season) else {
            reject(
                columns.fields.get(&Target::Season).map(|f| &f.1),
                raw_season,
                "Cette saison n’est pas lisible.",
            );
            continue;
        };
        let competition =
            text(row, Target::Competition).unwrap_or_else(|| clean(&request.competition));
        let club = text(row, Target::Club);
        let birth_date = cell(row, Target::BirthDate).and_then(|(cell, header)| {
            let date = match cell {
                Cell::Date(d) => Some(d.clone()),
                Cell::Text(t) => parse_date(t),
                _ => None,
            };
            if date.is_none() {
                reject(Some(header), cell.display(), "Cette date n’est pas lisible.");
            }
            date
        });

        let key = [
            name_key(&name),
            name_key(club.as_deref().unwrap_or_default()),
            birth_date.clone().unwrap_or_default(),
        ]
        .join("|");
        let identity = *index_of.entry(key.clone()).or_insert_with(|| {
            let (status, candidates) =
                match_player(&name, club.as_deref(), birth_date.as_deref(), known, aliases);
            let automatic = (status == MatchStatus::Matched)
                .then(|| Decision::Existing { player_id: candidates[0] });
            preview.identities.push(Identity {
                decision: request.decisions.get(&key).cloned().or(automatic),
                key,
                name,
                club,
                birth_date,
                lines: Vec::new(),
                status,
                candidates,
            });
            preview.identities.len() - 1
        });
        preview.identities[identity].lines.push(row.line);
        rows.push(ParsedRow { row, identity, season, competition });
    }
    rows
}

fn read_minutes(
    row: &Row,
    table: &Table,
    columns: &Columns,
    preview: &mut ImportPreview,
) -> Option<i64> {
    let (index, header) = columns.fields.get(&Target::Minutes)?;
    let cell = &row.cells[*index];
    if cell.is_blank() {
        return None;
    }
    let reason = match number(cell, table.decimal) {
        Ok(n) if n.fract() == 0.0 && n < 1e9 => return Some(n as i64),
        Ok(_) => "Les minutes doivent être un nombre entier.",
        Err(reason) => reason,
    };
    preview.rejected.push(Rejected {
        line: row.line,
        column: Some(header.clone()),
        value: cell.display(),
        reason: reason.into(),
    });
    None
}

/// Colonnes de pourcentages dont toutes les valeurs sont entre 0 et 1 : sans doute des fractions (RG-11).
fn fraction_columns(table: &Table, columns: &Columns) -> Vec<String> {
    columns
        .statistics
        .iter()
        .filter(|c| c.basis == "percent")
        .filter(|c| {
            let values: Vec<f64> = table
                .rows
                .iter()
                .map(|r| &r.cells[c.index])
                .filter(|cell| !cell.is_blank())
                .filter_map(|cell| number(cell, table.decimal).ok())
                .collect();
            values.iter().any(|v| *v > 0.0) && values.iter().all(|v| *v <= 1.0)
        })
        .map(|c| c.header.clone())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::similar;

    #[test]
    fn noms_ressemblants() {
        assert!(similar("k. mbappe", "kylian mbappe"));
        assert!(similar("neymar", "neymar jr"));
        assert!(similar("jean-pierre dupont", "j. dupont"));
        assert!(!similar("ana dupont", "bilal dupont"));
        assert!(!similar("ana", "ana lopez"));
        assert!(!similar("", "ana"));
    }
}
