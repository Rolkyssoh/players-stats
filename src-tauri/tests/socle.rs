//! Recette du socle : T-01, T-24 et contraintes du schéma.

use std::collections::HashSet;

use fiches_joueurs_lib::{db, error::AppError, text::name_key};
use rusqlite::{Connection, params};

fn base() -> (tempfile::TempDir, Connection) {
    let dir = tempfile::tempdir().unwrap();
    let conn = db::open(&dir.path().join("sous-dossier/test.db")).unwrap();
    (dir, conn)
}

fn count(conn: &Connection, sql: &str) -> i64 {
    conn.query_row(sql, [], |r| r.get(0)).unwrap()
}

#[test]
fn t01_grille_initiale_conforme_aux_annexes() {
    let (_dir, conn) = base();
    // Primordiales, secondaires, inutiles : totaux de l'annexe A.
    let expected = [
        ("Buteur", 21, 9, 9),
        ("Défenseur central", 16, 15, 8),
        ("Latéral", 18, 16, 5),
        ("Milieu défensif", 17, 19, 3),
        ("Milieu central", 18, 17, 4),
        ("Milieu offensif", 22, 9, 8),
        ("Ailier", 21, 10, 8),
    ];
    let positions = db::grid::list_positions(&conn).unwrap();
    assert_eq!(
        positions.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(),
        expected.map(|e| e.0)
    );
    for (p, (name, primary, secondary, useless)) in positions.iter().zip(expected) {
        let grid = db::grid::get_grid(&conn, p.id).unwrap();
        let of = |i: &str| grid.statistics.iter().filter(|s| s.importance == i).count();
        assert_eq!(
            (of("Primordiale"), of("Secondaire"), of("Inutile")),
            (primary, secondary, useless),
            "{name}"
        );
        // Annexe C : 8 axes, tous primordiaux et jamais neutres.
        let radar: Vec<_> = grid.statistics.iter().filter(|s| s.radar_default).collect();
        assert_eq!(radar.len(), 8, "{name}");
        assert!(radar.iter().all(|s| s.importance == "Primordiale" && s.direction != "neutral"));
        // Annexe B, complétée pour le buteur par la migration 2.
        assert!(p.comment.is_some(), "{name}");
    }
    assert_eq!(count(&conn, "SELECT count(*) FROM statistic"), 39);
    assert_eq!(count(&conn, "SELECT count(*) FROM statistic WHERE direction = 'higher'"), 25);
    assert_eq!(count(&conn, "SELECT count(*) FROM statistic WHERE direction = 'neutral'"), 11);
    assert_eq!(
        count(
            &conn,
            "SELECT count(*) FROM statistic WHERE (kind = 'percent') = (name LIKE '\\%%' ESCAPE '\\')"
        ),
        39
    );
    let mut stmt =
        conn.prepare("SELECT name FROM statistic WHERE direction = 'lower' ORDER BY id").unwrap();
    let lower: Vec<String> =
        stmt.query_map([], |r| r.get(0)).unwrap().map(Result::unwrap).collect();
    assert_eq!(lower, ["Fautes", "Cartons jaunes", "Cartons rouges"]);
}

#[test]
fn gr02_tri_par_importance_puis_categorie() {
    let (_dir, conn) = base();
    let grid = db::grid::get_grid(&conn, 1).unwrap();
    let mut seen = HashSet::new();
    let mut previous = (0, 0);
    for s in &grid.statistics {
        let group = (s.importance_id, s.category_id);
        if group != previous {
            assert!(seen.insert(group), "groupe coupé en deux : {group:?}");
            assert!(group > previous, "ordre incorrect");
            previous = group;
        }
    }
}

#[test]
fn la_grille_n_est_chargee_qu_une_fois() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.db");
    let conn = db::open(&path).unwrap();
    conn.execute("DELETE FROM position", []).unwrap();
    drop(conn);
    let conn = db::open(&path).unwrap();
    assert_eq!(count(&conn, "SELECT count(*) FROM position"), 0);
    assert_eq!(count(&conn, "SELECT count(*) FROM statistic"), 39);
}

#[test]
fn t24_un_nom_ne_differe_pas_par_la_casse_ou_les_accents() {
    let (_dir, conn) = base();
    let duplicate = conn.execute(
        "INSERT INTO category (name, name_key, sort_order) VALUES (?1, ?2, 8)",
        params!["DÉFENSE", name_key("DÉFENSE")],
    );
    assert!(duplicate.is_err());
}

#[test]
fn les_cles_etrangeres_sont_actives() {
    let (_dir, conn) = base();
    assert!(conn.execute("DELETE FROM category WHERE id = 1", []).is_err());
}

#[test]
fn poste_inconnu_et_statistique_archivee() {
    let (_dir, conn) = base();
    assert!(matches!(db::grid::get_grid(&conn, 999), Err(AppError::NotFound(_))));
    conn.execute("UPDATE statistic SET archived = 1 WHERE name = 'xG'", []).unwrap();
    let grid = db::grid::get_grid(&conn, 1).unwrap();
    assert_eq!(grid.statistics.len(), 38);
    assert!(grid.statistics.iter().all(|s| s.name != "xG"));
}

#[test]
fn gg03_commentaire_modifiable_sur_chaque_poste() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.db");
    let conn = db::open(&path).unwrap();
    let positions = db::grid::list_positions(&conn).unwrap();
    for p in &positions {
        let saved =
            db::grid::save_comment(&conn, p.id, &format!("  Avis {}\r\n\r\nSuite \n", p.id));
        assert_eq!(saved.unwrap(), Some(format!("Avis {}\n\nSuite", p.id)));
    }
    assert_eq!(db::grid::save_comment(&conn, 1, " \n ").unwrap(), None);
    assert!(matches!(db::grid::save_comment(&conn, 999, "x"), Err(AppError::NotFound(_))));
    drop(conn);

    // Rien n'est réécrit à la réouverture, même pour le buteur vidé.
    let after = db::grid::list_positions(&db::open(&path).unwrap()).unwrap();
    assert_eq!(after[0].comment, None);
    for p in &after[1..] {
        assert_eq!(p.comment, Some(format!("Avis {}\n\nSuite", p.id)));
    }
}
