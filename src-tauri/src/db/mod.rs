pub mod backup;
pub mod categories;
pub mod grid;
pub mod importances;
mod migrations;
pub mod names;
pub mod observations;
pub mod players;
pub mod positions;
mod seed;
pub mod sources;
pub mod statistics;

use std::{
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use rusqlite::Connection;

use crate::error::{AppError, Result};

type Connected = std::result::Result<Connection, String>;

/// Accès unique à la base, partagé par les commandes Tauri.
pub struct Database {
    path: PathBuf,
    conn: Mutex<Connected>,
}

impl Database {
    pub fn open(path: &Path) -> Self {
        let conn = open(path).map_err(|e| e.to_string());
        Self { path: path.to_owned(), conn: Mutex::new(conn) }
    }

    pub fn unavailable(message: String) -> Self {
        Self { path: PathBuf::new(), conn: Mutex::new(Err(message)) }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    fn lock(&self) -> MutexGuard<'_, Connected> {
        self.conn.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn with<T>(&self, f: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        match self.lock().as_mut() {
            Ok(conn) => f(conn),
            Err(message) => Err(AppError::Unavailable(message.clone())),
        }
    }
}

/// Ouvre la base, la crée si besoin et la met au dernier schéma.
pub fn open(path: &Path) -> Result<Connection> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let mut conn = Connection::open(path)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.pragma_update(None, "foreign_keys", true)?;
    migrations::run(&mut conn)?;
    Ok(conn)
}
