pub mod grid;
mod migrations;
pub mod observations;
pub mod players;
mod seed;
pub mod sources;

use std::{
    path::Path,
    sync::{Mutex, PoisonError},
    time::Duration,
};

use rusqlite::Connection;

use crate::error::{AppError, Result};

/// Accès unique à la base, partagé par les commandes Tauri.
pub struct Database(Mutex<std::result::Result<Connection, String>>);

impl Database {
    pub fn open(path: &Path) -> Self {
        Self(Mutex::new(open(path).map_err(|e| e.to_string())))
    }

    pub fn unavailable(message: String) -> Self {
        Self(Mutex::new(Err(message)))
    }

    pub fn with<T>(&self, f: impl FnOnce(&mut Connection) -> Result<T>) -> Result<T> {
        let mut guard = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        match guard.as_mut() {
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
