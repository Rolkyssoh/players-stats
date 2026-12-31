//! Catalogue des statistiques, catégories et niveaux d'importance.

use tauri::State;

use crate::{
    db::{
        self, Database,
        names::{Named, reorder},
    },
    error::Result,
    models::{CatalogueStatistic, Category, Importance, ImportanceInput, StatisticInput},
};

#[tauri::command]
pub fn list_catalogue(db: State<Database>) -> Result<Vec<CatalogueStatistic>> {
    db.with(|conn| db::statistics::list(conn))
}

#[tauri::command]
pub fn save_statistic(db: State<Database>, statistic: StatisticInput) -> Result<i64> {
    db.with(|conn| db::statistics::save(conn, &statistic))
}

/// Renvoie `true` si la statistique avait des valeurs et a donc été archivée.
#[tauri::command]
pub fn delete_statistic(db: State<Database>, id: i64) -> Result<bool> {
    db.with(|conn| db::statistics::delete(conn, id))
}

#[tauri::command]
pub fn restore_statistic(db: State<Database>, id: i64) -> Result<()> {
    db.with(|conn| db::statistics::restore(conn, id))
}

#[tauri::command]
pub fn list_categories(db: State<Database>) -> Result<Vec<Category>> {
    db.with(|conn| db::categories::list(conn))
}

#[tauri::command]
pub fn save_category(db: State<Database>, id: Option<i64>, name: String) -> Result<i64> {
    db.with(|conn| db::categories::save(conn, id, &name))
}

#[tauri::command]
pub fn order_categories(db: State<Database>, ids: Vec<i64>) -> Result<()> {
    db.with(|conn| reorder(conn, Named::Category, &ids))
}

#[tauri::command]
pub fn delete_category(db: State<Database>, id: i64, replacement: Option<i64>) -> Result<()> {
    db.with(|conn| db::categories::delete(conn, id, replacement))
}

#[tauri::command]
pub fn list_importances(db: State<Database>) -> Result<Vec<Importance>> {
    db.with(|conn| db::importances::list(conn))
}

#[tauri::command]
pub fn save_importance(db: State<Database>, importance: ImportanceInput) -> Result<i64> {
    db.with(|conn| db::importances::save(conn, &importance))
}

#[tauri::command]
pub fn order_importances(db: State<Database>, ids: Vec<i64>) -> Result<()> {
    db.with(|conn| reorder(conn, Named::Importance, &ids))
}

#[tauri::command]
pub fn delete_importance(db: State<Database>, id: i64, replacement: Option<i64>) -> Result<()> {
    db.with(|conn| db::importances::delete(conn, id, replacement))
}
