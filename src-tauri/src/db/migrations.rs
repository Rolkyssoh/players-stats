use rusqlite::{Connection, Transaction};

use super::seed;
use crate::error::{AppError, Result};

struct Migration {
    sql: &'static str,
    /// Données à insérer dans la même transaction que le schéma.
    data: Option<fn(&Transaction) -> Result<()>>,
}

/// Une migration publiée ne se modifie plus : on en ajoute une à la fin.
/// `PRAGMA user_version` contient le nombre de migrations déjà appliquées.
const MIGRATIONS: &[Migration] = &[
    Migration {
        sql: include_str!("../../migrations/0001_schema_initial.sql"),
        // La grille initiale est liée à la création de la base (DP-01) : elle n'est
        // jamais rechargée, même si l'utilisateur supprime ensuite tous les postes.
        data: Some(seed::load_initial_grid),
    },
    Migration { sql: include_str!("../../migrations/0002_commentaire_buteur.sql"), data: None },
];

pub fn run(conn: &mut Connection) -> Result<()> {
    apply(conn, MIGRATIONS)
}

/// Refuse un schéma créé par une version plus récente de l'application.
pub fn check_supported(found: u32) -> Result<()> {
    let supported = MIGRATIONS.len() as u32;
    if found > supported {
        return Err(AppError::NewerSchema { found, supported });
    }
    Ok(())
}

fn apply(conn: &mut Connection, migrations: &[Migration]) -> Result<()> {
    let done: u32 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let supported = migrations.len() as u32;
    if done > supported {
        return Err(AppError::NewerSchema { found: done, supported });
    }
    for (version, migration) in (1u32..).zip(migrations).skip(done as usize) {
        let tx = conn.transaction()?;
        tx.execute_batch(migration.sql)?;
        if let Some(load) = migration.data {
            load(&tx)?;
        }
        tx.pragma_update(None, "user_version", version)?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tables(conn: &Connection) -> i64 {
        conn.query_row("SELECT count(*) FROM sqlite_master WHERE type = 'table'", [], |r| r.get(0))
            .unwrap()
    }

    #[test]
    fn une_migration_en_echec_ne_laisse_aucune_trace() {
        let mut conn = Connection::open_in_memory().unwrap();
        let broken = [Migration {
            sql: "CREATE TABLE a (id INTEGER);",
            data: Some(|_| Err(AppError::Seed("essai".into()))),
        }];
        assert!(apply(&mut conn, &broken).is_err());
        assert_eq!(tables(&conn), 0);
        let version: i64 = conn.pragma_query_value(None, "user_version", |r| r.get(0)).unwrap();
        assert_eq!(version, 0);
    }

    #[test]
    fn une_base_plus_recente_est_refusee() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "user_version", 99).unwrap();
        assert!(matches!(run(&mut conn), Err(AppError::NewerSchema { found: 99, .. })));
        assert_eq!(tables(&conn), 0);
    }

    fn striker_comment(conn: &Connection) -> Option<String> {
        conn.query_row("SELECT comment FROM position WHERE name_key = 'buteur'", [], |r| r.get(0))
            .unwrap()
    }

    #[test]
    fn migration_2_complete_une_base_existante() {
        let mut conn = Connection::open_in_memory().unwrap();
        apply(&mut conn, &MIGRATIONS[..1]).unwrap();
        assert_eq!(striker_comment(&conn), None);
        run(&mut conn).unwrap();
        let comment = striker_comment(&conn).unwrap();
        assert_eq!(comment.split("\n\n").count(), 4);
        assert!(comment.starts_with("Pour le buteur"));
    }

    #[test]
    fn migration_2_garde_un_commentaire_deja_ecrit() {
        let mut conn = Connection::open_in_memory().unwrap();
        apply(&mut conn, &MIGRATIONS[..1]).unwrap();
        conn.execute("UPDATE position SET comment = 'Le mien' WHERE name_key = 'buteur'", [])
            .unwrap();
        run(&mut conn).unwrap();
        assert_eq!(striker_comment(&conn).as_deref(), Some("Le mien"));
    }
}
