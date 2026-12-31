//! Recette de la sauvegarde (DP-04) : T-27 et cas d'échec.

use std::{fs, path::Path};

use fiches_joueurs_lib::{
    db::{Database, backup, observations, players},
    error::AppError,
    models::{ObservationInput, Player, PlayerInput, StatValueInput},
};
use rusqlite::Connection;

fn add_player(db: &Database, name: &str) -> i64 {
    db.with(|conn| {
        let id = players::save(
            conn,
            &PlayerInput {
                id: None,
                name: name.into(),
                position_id: 1,
                club: Some("Stade Test".into()),
                birth_date: None,
                foot: None,
            },
        )?;
        observations::save(
            conn,
            &ObservationInput {
                id: None,
                player_id: id,
                season: "2025-2026".into(),
                competition: "Ligue 1".into(),
                minutes: Some(1800),
                values: vec![StatValueInput {
                    statistic_id: 1,
                    value: Some(10.0),
                    basis: "total".into(),
                    source_id: 2,
                }],
            },
        )?;
        Ok(id)
    })
    .unwrap()
}

fn names(db: &Database) -> Vec<String> {
    db.with(|conn| players::list(conn)).unwrap().into_iter().map(|p| p.name).collect()
}

fn full(db: &Database) -> Vec<Player> {
    db.with(|conn| players::list(conn)?.iter().map(|p| players::get(conn, p.id)).collect()).unwrap()
}

/// Fichiers présents dans le dossier de données, pour repérer un reste de travail.
fn files(dir: &Path) -> Vec<String> {
    let mut names: Vec<_> =
        fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
    names.sort();
    names
}

#[test]
fn t27_restauree_sur_une_autre_installation() {
    let dir = tempfile::tempdir().unwrap();
    let first = Database::open(&dir.path().join("a/base.db"));
    add_player(&first, "Ana");
    first
        .with(|c| Ok(c.execute("UPDATE position SET comment = 'Le mien' WHERE id = 3", [])?))
        .unwrap();
    let file = dir.path().join("copie é.db");
    first.export(&file).unwrap();
    assert_eq!(backup::inspect(&file).unwrap().players, 1);

    let second = Database::open(&dir.path().join("b/base.db"));
    add_player(&second, "Bilal");
    add_player(&second, "Chloé");
    second.restore(&file).unwrap();
    assert_eq!(full(&second), full(&first));
    let comment: String = second
        .with(|c| Ok(c.query_row("SELECT comment FROM position WHERE id = 3", [], |r| r.get(0))?))
        .unwrap();
    assert_eq!(comment, "Le mien");

    // Les données remplacées sont gardées, et se restaurent à leur tour.
    let copies = second.automatic_copies();
    assert_eq!((copies.len(), copies[0].summary.players), (1, 2));
    second.restore(Path::new(&copies[0].path)).unwrap();
    assert_eq!(names(&second), ["Bilal", "Chloé"]);
    assert_eq!(files(&dir.path().join("b/sauvegardes")).len(), 2, "aucune copie écrasée");
    assert_eq!(files(&dir.path().join("b")), ["base.db", "sauvegardes"]);

    // La base restaurée reste utilisable et ses contraintes actives, y compris après relance.
    assert!(second.with(|c| Ok(c.execute("DELETE FROM category WHERE id = 1", [])?)).is_err());
    drop(second);
    assert_eq!(names(&Database::open(&dir.path().join("b/base.db"))), ["Bilal", "Chloé"]);
}

#[test]
fn un_fichier_invalide_ne_change_rien() {
    let dir = tempfile::tempdir().unwrap();
    let data = dir.path().join("donnees");
    let db = Database::open(&data.join("base.db"));
    add_player(&db, "Ana");
    let path = |name: &str| dir.path().join(name);

    fs::write(path("texte.db"), "ceci n'est pas une base de données, mais un texte assez long")
        .unwrap();
    fs::write(path("vide.db"), "").unwrap();
    Connection::open(path("autre.db"))
        .unwrap()
        .execute_batch("CREATE TABLE x (a); PRAGMA user_version = 1;")
        .unwrap();
    db.export(&path("futur.db")).unwrap();
    Connection::open(path("futur.db")).unwrap().pragma_update(None, "user_version", 99).unwrap();
    db.export(&path("tronque.db")).unwrap();
    let bytes = fs::read(path("tronque.db")).unwrap();
    fs::write(path("tronque.db"), &bytes[..bytes.len() / 2]).unwrap();
    db.export(&path("orphelin.db")).unwrap();
    Connection::open(path("orphelin.db"))
        .unwrap()
        .execute_batch("PRAGMA foreign_keys = OFF; DELETE FROM player;")
        .unwrap();

    for name in
        ["texte.db", "vide.db", "autre.db", "futur.db", "tronque.db", "orphelin.db", "absent.db"]
    {
        let result = db.restore(&path(name));
        assert!(result.is_err(), "{name} aurait dû être refusé");
        assert_eq!(names(&db), ["Ana"], "{name}");
    }
    assert!(matches!(db.restore(&path("futur.db")), Err(AppError::NewerSchema { found: 99, .. })));
    assert!(matches!(db.restore(&path("texte.db")), Err(AppError::Backup(_))));
    assert!(!path("absent.db").exists());
    assert_eq!(files(&data), ["base.db"], "ni copie ni fichier de travail");
}

#[test]
fn la_base_utilisee_n_est_ni_ecrasee_ni_restauree_sur_elle_meme() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("base.db");
    let db = Database::open(&path);
    add_player(&db, "Ana");
    assert!(matches!(db.export(&path), Err(AppError::Backup(_))));
    assert!(matches!(db.restore(&path), Err(AppError::Backup(_))));
    assert_eq!(names(&db), ["Ana"]);
}

#[test]
fn une_sauvegarde_existante_est_remplacee_ou_gardee_intacte() {
    let dir = tempfile::tempdir().unwrap();
    let db = Database::open(&dir.path().join("donnees/base.db"));
    let file = dir.path().join("copie.db");
    db.export(&file).unwrap();
    add_player(&db, "Ana");
    db.export(&file).unwrap();
    assert_eq!(backup::inspect(&file).unwrap().players, 1);
    // Dossier inexistant : l'échec est signalé.
    assert!(db.export(&dir.path().join("absent/copie.db")).is_err());
    assert_eq!(files(dir.path()), ["copie.db", "donnees"]);
}

#[test]
fn une_sauvegarde_en_lecture_seule_donne_une_base_modifiable() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("donnees/base.db");
    let file = dir.path().join("copie.db");
    Database::open(&path).export(&file).unwrap();
    let mut permissions = fs::metadata(&file).unwrap().permissions();
    permissions.set_readonly(true);
    fs::set_permissions(&file, permissions).unwrap();

    fs::write(&path, "fichier abîmé, qui n'est plus une base de données lisible").unwrap();
    let db = Database::open(&path);
    db.restore(&file).unwrap();
    add_player(&db, "Ana");
    assert_eq!(names(&db), ["Ana"]);
}

#[test]
fn une_ancienne_sauvegarde_est_mise_a_jour_sans_toucher_au_fichier() {
    let dir = tempfile::tempdir().unwrap();
    let db = Database::open(&dir.path().join("donnees/base.db"));
    let file = dir.path().join("ancienne.db");
    db.export(&file).unwrap();
    // Remet le fichier dans l'état de la première version du schéma.
    Connection::open(&file)
        .unwrap()
        .execute_batch("UPDATE position SET comment = NULL WHERE id = 1; PRAGMA user_version = 1;")
        .unwrap();
    let before = fs::read(&file).unwrap();
    db.restore(&file).unwrap();
    let comment: Option<String> = db
        .with(|c| Ok(c.query_row("SELECT comment FROM position WHERE id = 1", [], |r| r.get(0))?))
        .unwrap();
    assert!(comment.unwrap().starts_with("Pour le buteur"));
    assert_eq!(fs::read(&file).unwrap(), before);
}

#[test]
fn restaurer_repare_une_base_illisible() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("donnees/base.db");
    let db = Database::open(&path);
    add_player(&db, "Ana");
    let file = dir.path().join("copie.db");
    db.export(&file).unwrap();
    drop(db);

    fs::write(&path, "fichier abîmé, qui n'est plus une base de données lisible").unwrap();
    let db = Database::open(&path);
    assert!(db.summary().is_err());
    db.restore(&file).unwrap();
    assert_eq!(names(&db), ["Ana"]);
    // Le fichier abîmé est mis de côté, mais pas proposé comme copie à restaurer.
    assert_eq!(files(&dir.path().join("donnees/sauvegardes")).len(), 1);
    assert!(db.automatic_copies().is_empty());
}
