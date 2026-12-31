use std::{path::Path, sync::PoisonError};

use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::{
    db::Database,
    error::{AppError, Result},
    import::{
        ImportPreview, ImportRequest, ImportResult, ImportSession, plan, profiles,
        read::{self, Cell, ReadOptions, Table},
        suggest,
    },
    models::{ImportFile, ImportProfile, Statistic},
};

const SAMPLE_ROWS: usize = 5;

fn describe(db: &Database, table: &Table) -> Result<ImportFile> {
    db.with(|conn| {
        let (profile, columns) = match profiles::matching(conn, &table.headers)? {
            Some((profile, columns)) => (Some(profile), columns),
            None => (None, suggest::suggest(conn, &table.headers)?),
        };
        Ok(ImportFile {
            file_name: table.file_name.clone(),
            sheets: table.sheets.clone(),
            sheet: table.sheet.clone(),
            delimiter: table.delimiter,
            encoding: table.encoding,
            decimal: table.decimal,
            headers: table.headers.clone(),
            sample: table
                .rows
                .iter()
                .take(SAMPLE_ROWS)
                .map(|r| r.cells.iter().map(Cell::display).collect())
                .collect(),
            row_count: table.rows.len(),
            profile,
            columns,
        })
    })
}

fn with_table<T>(session: &ImportSession, f: impl FnOnce(&Table) -> Result<T>) -> Result<T> {
    let guard = session.0.lock().unwrap_or_else(PoisonError::into_inner);
    let table =
        guard.as_ref().ok_or_else(|| AppError::Import("Choisissez d’abord un fichier.".into()))?;
    f(table)
}

/// Demande un fichier, le lit et propose une association des colonnes.
// `async` : la fenêtre de choix bloque la commande, pas l'interface.
#[tauri::command]
pub async fn choose_import_file(
    window: WebviewWindow,
    db: State<'_, Database>,
    session: State<'_, ImportSession>,
) -> Result<Option<ImportFile>> {
    let chosen = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Choisir un fichier de statistiques")
        .add_filter("Excel ou CSV", &["xlsx", "csv", "txt"])
        .blocking_pick_file();
    let Some(chosen) = chosen else { return Ok(None) };
    let path = chosen
        .into_path()
        .map_err(|_| AppError::Import("Choisissez un fichier de cet ordinateur.".into()))?;
    let table = read::read(&path, &ReadOptions::default())?;
    let file = describe(&db, &table)?;
    *session.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(table);
    Ok(Some(file))
}

/// Relit le fichier choisi avec une autre feuille, un autre séparateur ou un autre encodage.
#[tauri::command]
pub async fn read_import_file(
    db: State<'_, Database>,
    session: State<'_, ImportSession>,
    options: ReadOptions,
) -> Result<ImportFile> {
    let path = with_table(&session, |t| Ok(t.path.clone()))?;
    let table = read::read(Path::new(&path), &options)?;
    let file = describe(&db, &table)?;
    *session.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(table);
    Ok(file)
}

#[tauri::command]
pub async fn preview_import(
    db: State<'_, Database>,
    session: State<'_, ImportSession>,
    request: ImportRequest,
) -> Result<ImportPreview> {
    with_table(&session, |table| db.with(|conn| plan::preview(conn, table, &request)))
}

/// Applique l'import, après une copie automatique des données.
#[tauri::command]
pub async fn apply_import(
    db: State<'_, Database>,
    session: State<'_, ImportSession>,
    request: ImportRequest,
) -> Result<ImportResult> {
    with_table(&session, |table| db.import(|conn| plan::apply(conn, table, &request)))
}

#[tauri::command]
pub fn list_statistics(db: State<Database>) -> Result<Vec<Statistic>> {
    db.with(|conn| suggest::list_statistics(conn))
}

#[tauri::command]
pub fn list_import_profiles(db: State<Database>) -> Result<Vec<ImportProfile>> {
    db.with(|conn| profiles::list(conn))
}

#[tauri::command]
pub fn delete_import_profile(db: State<Database>, id: i64) -> Result<()> {
    db.with(|conn| profiles::delete(conn, id))
}
