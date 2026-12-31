//! Sauvegarde et restauration de la base (DP-04).

use std::{
    fs::{self, File},
    io,
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, backup::Backup};

use super::{Database, migrations, open};
use crate::{
    error::{AppError, Result},
    models::{AutomaticCopy, BackupSummary},
};

const COPIES_DIR: &str = "sauvegardes";
const COPY_PREFIX: &str = "avant-restauration-";
const LISTED_COPIES: usize = 10;

const NOT_A_BACKUP: AppError =
    AppError::Backup("Ce fichier n’est pas une sauvegarde de Fiches joueurs.");
const DAMAGED: AppError =
    AppError::Backup("Cette sauvegarde est abîmée : elle ne peut pas être restaurée.");
const IN_USE: AppError =
    AppError::Backup("C’est le fichier utilisé par l’application. Choisissez un autre fichier.");

/// Date et heure locales, utilisables dans un nom de fichier.
pub fn timestamp() -> Result<String> {
    let conn = Connection::open_in_memory()?;
    Ok(conn.query_row("SELECT strftime('%Y-%m-%d-%H%M%S', 'now', 'localtime')", [], |r| r.get(0))?)
}

fn same_file(a: &Path, b: &Path) -> bool {
    matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    path.with_file_name(name)
}

fn count(conn: &Connection) -> Result<BackupSummary> {
    Ok(conn.query_row(
        "SELECT (SELECT count(*) FROM player), (SELECT count(*) FROM observation)",
        [],
        |r| Ok(BackupSummary { players: r.get(0)?, observations: r.get(1)? }),
    )?)
}

/// Copie complète et cohérente de la base. Le fichier visé n'est remplacé qu'une fois
/// la copie terminée : un échec ne détruit pas une sauvegarde précédente.
fn write_copy(conn: &Connection, target: &Path) -> Result<()> {
    let partial = sibling(target, ".partiel");
    let result = (|| {
        if partial.exists() {
            fs::remove_file(&partial)?;
        }
        let path =
            partial.to_str().ok_or(AppError::Backup("Ce nom de fichier n’est pas accepté."))?;
        conn.execute("VACUUM INTO ?1", [path])?;
        inspect(&partial)?;
        fs::rename(&partial, target)?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&partial);
    }
    result
}

/// Vérifie qu'un fichier est une sauvegarde lisible par cette version, sans le modifier.
pub fn inspect(path: &Path) -> Result<BackupSummary> {
    let not_a_backup = |e: rusqlite::Error| match e.sqlite_error_code() {
        Some(rusqlite::ErrorCode::NotADatabase) => NOT_A_BACKUP,
        Some(rusqlite::ErrorCode::DatabaseCorrupt) => DAMAGED,
        _ => AppError::Database(e),
    };
    fs::metadata(path)?;
    let conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let tables: i64 = conn
        .query_row(
            "SELECT count(*) FROM sqlite_master WHERE type = 'table'
                AND name IN ('player', 'observation', 'stat_value', 'position_statistic')",
            [],
            |r| r.get(0),
        )
        .map_err(not_a_backup)?;
    let version: u32 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    if tables != 4 || version == 0 {
        return Err(NOT_A_BACKUP);
    }
    migrations::check_supported(version)?;
    let state: String =
        conn.query_row("PRAGMA integrity_check(1)", [], |r| r.get(0)).map_err(not_a_backup)?;
    if state != "ok" {
        return Err(DAMAGED);
    }
    count(&conn)
}

impl Database {
    fn copies_dir(&self) -> PathBuf {
        self.path.with_file_name(COPIES_DIR)
    }

    /// Nom encore libre pour une copie automatique : deux restaurations dans la même
    /// seconde ne doivent pas s'écraser.
    fn new_copy_path(&self) -> Result<PathBuf> {
        let dir = self.copies_dir();
        fs::create_dir_all(&dir)?;
        let name = format!("{COPY_PREFIX}{}", timestamp()?);
        let mut path = dir.join(format!("{name}.db"));
        let mut n = 2;
        while path.exists() {
            path = dir.join(format!("{name}-{n}.db"));
            n += 1;
        }
        Ok(path)
    }

    pub fn summary(&self) -> Result<BackupSummary> {
        self.with(|conn| count(conn))
    }

    pub fn export(&self, target: &Path) -> Result<()> {
        if same_file(target, &self.path) {
            return Err(IN_USE);
        }
        self.with(|conn| write_copy(conn, target))
    }

    /// Remplace toutes les données par celles de la sauvegarde, après avoir gardé une copie
    /// des données actuelles. Fonctionne aussi quand la base actuelle est illisible.
    pub fn restore(&self, source: &Path) -> Result<()> {
        if same_file(source, &self.path) {
            return Err(IN_USE);
        }
        inspect(source)?;
        let prepared = sibling(&self.path, ".restauration");
        let result = self.replace_with(source, &prepared);
        let _ = fs::remove_file(&prepared);
        result
    }

    fn replace_with(&self, source: &Path, prepared: &Path) -> Result<()> {
        // La mise à jour du schéma se fait sur une copie : la sauvegarde reste intacte.
        // Copie du contenu seul : une sauvegarde en lecture seule donnerait une base en lecture seule.
        io::copy(&mut File::open(source)?, &mut File::create(prepared)?)?;
        let candidate = open(prepared)?;
        let orphans = candidate.prepare("PRAGMA foreign_key_check")?.exists([])?;
        if orphans {
            return Err(DAMAGED);
        }

        let copy = self.new_copy_path()?;
        let mut current = self.lock();
        match current.as_mut() {
            Ok(conn) => {
                write_copy(conn, &copy)?;
                // Écrit en une transaction : après un arrêt brutal, la base est l'ancienne ou la nouvelle.
                Backup::new(&candidate, conn)?.run_to_completion(1000, Duration::ZERO, None)?;
            }
            Err(_) => {
                drop(candidate);
                if self.path.exists() {
                    fs::rename(&self.path, &copy)?;
                }
                fs::rename(prepared, &self.path)?;
                *current = open(&self.path).map_err(|e| e.to_string());
            }
        }
        Ok(())
    }

    /// Copies gardées avant chaque restauration, de la plus récente à la plus ancienne.
    pub fn automatic_copies(&self) -> Vec<AutomaticCopy> {
        let Ok(entries) = fs::read_dir(self.copies_dir()) else {
            return Vec::new();
        };
        let mut paths: Vec<_> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.extension().is_some_and(|e| e == "db"))
            .collect();
        paths.sort();
        paths
            .into_iter()
            .rev()
            .take(LISTED_COPIES)
            .filter_map(|path| {
                let date = path.file_stem()?.to_str()?.strip_prefix(COPY_PREFIX)?.to_string();
                // Une base illisible mise de côté ne peut pas être restaurée : on ne la propose pas.
                let summary = inspect(&path).ok()?;
                Some(AutomaticCopy { path: path.to_str()?.to_string(), date, summary })
            })
            .collect()
    }
}
