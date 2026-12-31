//! Recette des grilles et des référentiels : T-09 à T-13, T-24, T-25 et règles liées.

use fiches_joueurs_lib::{
    db::{
        self, categories, grid, importances,
        names::{Named, reorder},
        observations, players, positions, statistics,
    },
    error::{AppError, Result},
    models::{
        Grid, GridStatistic, ImportanceInput, ObservationInput, PlayerInput, StatValueInput,
        StatisticInput,
    },
};
use rusqlite::Connection;

const BUTEUR: i64 = 1;
const LATERAL: i64 = 3;
const PRIMORDIALE: i64 = 1;
const SECONDAIRE: i64 = 2;
const INUTILE: i64 = 3;

fn base() -> (tempfile::TempDir, Connection) {
    let dir = tempfile::tempdir().unwrap();
    let conn = db::open(&dir.path().join("test.db")).unwrap();
    (dir, conn)
}

fn find(grid: &Grid, name: &str) -> Option<GridStatistic> {
    grid.statistics.iter().find(|s| s.name == name).cloned()
}

fn stat(conn: &Connection, name: &str) -> i64 {
    conn.query_row("SELECT id FROM statistic WHERE name = ?1", [name], |r| r.get(0)).unwrap()
}

fn player_with_goals(conn: &mut Connection) -> i64 {
    let input = PlayerInput {
        id: None,
        name: "Ana".into(),
        position_id: BUTEUR,
        club: None,
        birth_date: None,
        foot: None,
    };
    let player_id = players::save(conn, &input).unwrap();
    let values = vec![StatValueInput {
        statistic_id: stat(conn, "Buts"),
        value: Some(7.0),
        basis: "total".into(),
        source_id: 1,
    }];
    let input = ObservationInput {
        id: None,
        player_id,
        season: "2026".into(),
        competition: String::new(),
        minutes: Some(900),
        values,
    };
    observations::save(conn, &input).unwrap();
    player_id
}

fn input(id: Option<i64>, name: &str, kind: &str) -> StatisticInput {
    StatisticInput {
        id,
        name: name.into(),
        category_id: 1,
        kind: kind.into(),
        direction: "higher".into(),
    }
}

fn level(id: Option<i64>, name: &str, hidden: bool) -> ImportanceInput {
    ImportanceInput { id, name: name.into(), color: "#2A5CAA".into(), hidden }
}

fn field<T: std::fmt::Debug>(result: Result<T>) -> String {
    match result {
        Err(AppError::Invalid { field, .. }) => field,
        other => panic!("saisie refusée attendue, obtenu {other:?}"),
    }
}

fn conflict<T: std::fmt::Debug>(result: Result<T>) {
    assert!(matches!(result, Err(AppError::Conflict(_))), "{result:?}");
}

#[test]
fn t09_un_poste_duplique_est_independant() {
    let (_dir, mut conn) = base();
    let original = grid::get_grid(&conn, BUTEUR).unwrap();
    let copy = positions::create(&mut conn, "  Avant-centre ", Some(BUTEUR)).unwrap();
    let duplicated = grid::get_grid(&conn, copy).unwrap();
    assert_eq!(
        (duplicated.position.name.as_str(), &duplicated.statistics),
        ("Avant-centre", &original.statistics)
    );

    let goals = stat(&conn, "Buts");
    grid::set_statistic(&conn, copy, goals, INUTILE, false).unwrap();
    grid::remove_statistic(&conn, copy, stat(&conn, "xG")).unwrap();
    assert_eq!(grid::get_grid(&conn, BUTEUR).unwrap(), original);
    let changed = grid::get_grid(&conn, copy).unwrap();
    assert_eq!(find(&changed, "Buts").unwrap().importance, "Inutile");
    assert!(find(&changed, "xG").is_none());

    let empty = positions::create(&mut conn, "Gardien", None).unwrap();
    assert!(grid::get_grid(&conn, empty).unwrap().statistics.is_empty());
}

#[test]
fn gg03_noms_de_postes_uniques() {
    let (_dir, mut conn) = base();
    assert_eq!(field(positions::create(&mut conn, "LATERAL", None)), "name");
    assert_eq!(field(positions::create(&mut conn, "  ", None)), "name");
    assert!(positions::create(&mut conn, "Copie", Some(99)).is_err());
    assert_eq!(field(positions::rename(&conn, BUTEUR, "Latéral")), "name");
    positions::rename(&conn, LATERAL, "Arrière latéral").unwrap();
    positions::rename(&conn, LATERAL, "ARRIÈRE LATÉRAL").unwrap();
    assert!(matches!(positions::rename(&conn, 99, "X"), Err(AppError::NotFound(_))));
    let names: Vec<_> = grid::list_positions(&conn).unwrap().into_iter().map(|p| p.name).collect();
    assert_eq!((names.len(), names[2].as_str()), (7, "ARRIÈRE LATÉRAL"));
}

#[test]
fn t10_un_poste_avec_des_joueurs_ne_se_supprime_pas() {
    let (_dir, mut conn) = base();
    let player = player_with_goals(&mut conn);
    conflict(positions::delete(&conn, BUTEUR));
    assert_eq!(grid::get_grid(&conn, BUTEUR).unwrap().statistics.len(), 39);
    players::delete(&conn, player).unwrap();
    positions::delete(&conn, BUTEUR).unwrap();
    assert!(grid::get_grid(&conn, BUTEUR).is_err());
    assert_eq!(statistics::list(&conn).unwrap().len(), 39, "le catalogue ne change pas");
}

#[test]
fn t11_retirer_puis_remettre_une_statistique_garde_les_valeurs() {
    let (_dir, mut conn) = base();
    let player = player_with_goals(&mut conn);
    let goals = stat(&conn, "Buts");
    grid::remove_statistic(&conn, BUTEUR, goals).unwrap();
    assert!(find(&grid::get_grid(&conn, BUTEUR).unwrap(), "Buts").is_none());
    grid::set_statistic(&conn, BUTEUR, goals, SECONDAIRE, true).unwrap();
    let back = find(&grid::get_grid(&conn, BUTEUR).unwrap(), "Buts").unwrap();
    assert_eq!((back.importance.as_str(), back.radar_default), ("Secondaire", true));
    assert_eq!(players::get(&conn, player).unwrap().observations[0].values[0].value, 7.0);
}

#[test]
fn gg10_douze_statistiques_au_plus_sur_le_radar() {
    let (_dir, conn) = base();
    let grid = grid::get_grid(&conn, BUTEUR).unwrap();
    let others: Vec<_> = grid.statistics.iter().filter(|s| !s.radar_default).collect();
    for s in &others[..4] {
        grid::set_statistic(&conn, BUTEUR, s.id, s.importance_id, true).unwrap();
    }
    conflict(grid::set_statistic(&conn, BUTEUR, others[4].id, PRIMORDIALE, true));
    // Changer l'importance d'une statistique déjà au radar reste possible.
    grid::set_statistic(&conn, BUTEUR, others[0].id, SECONDAIRE, true).unwrap();
}

#[test]
fn gg05_gg08_statistique_creee_puis_modifiee_partout() {
    let (_dir, mut conn) = base();
    let id = statistics::save(&mut conn, &input(None, "Arrêts", "volume")).unwrap();
    grid::set_statistic(&conn, BUTEUR, id, PRIMORDIALE, false).unwrap();
    grid::set_statistic(&conn, LATERAL, id, INUTILE, false).unwrap();
    let change = StatisticInput {
        category_id: 5,
        direction: "neutral".into(),
        ..input(Some(id), "% Arrêts", "percent")
    };
    statistics::save(&mut conn, &change).unwrap();
    for position in [BUTEUR, LATERAL] {
        let s = find(&grid::get_grid(&conn, position).unwrap(), "% Arrêts").unwrap();
        assert_eq!(
            (s.category.as_str(), s.kind.as_str(), s.direction.as_str()),
            ("Duels", "percent", "neutral")
        );
    }
    assert_eq!(field(statistics::save(&mut conn, &input(None, "XG", "volume"))), "name");
    assert_eq!(
        field(statistics::save(
            &mut conn,
            &StatisticInput { category_id: 99, ..input(None, "Z", "volume") }
        )),
        "categoryId"
    );
    assert!(statistics::save(&mut conn, &input(None, "Z", "inconnu")).is_err());

    // Le type est figé dès qu'une valeur existe ; le reste se modifie encore.
    player_with_goals(&mut conn);
    let goals = stat(&conn, "Buts");
    assert_eq!(field(statistics::save(&mut conn, &input(Some(goals), "Buts", "percent"))), "kind");
    statistics::save(&mut conn, &input(Some(goals), "Buts marqués", "volume")).unwrap();
}

#[test]
fn t25_statistique_archivee_puis_restauree() {
    let (_dir, mut conn) = base();
    let player = player_with_goals(&mut conn);
    let (goals, xg) = (stat(&conn, "Buts"), stat(&conn, "xG"));
    let before = grid::get_grid(&conn, BUTEUR).unwrap();

    assert!(statistics::delete(&mut conn, goals).unwrap(), "archivée");
    assert!(find(&grid::get_grid(&conn, BUTEUR).unwrap(), "Buts").is_none());
    assert!(statistics::list(&conn).unwrap().iter().any(|s| s.id == goals && s.archived));
    assert_eq!(field(statistics::save(&mut conn, &input(None, "Buts", "volume"))), "name");
    statistics::restore(&conn, goals).unwrap();
    assert_eq!(grid::get_grid(&conn, BUTEUR).unwrap(), before);
    assert_eq!(players::get(&conn, player).unwrap().observations[0].values[0].value, 7.0);

    assert!(!statistics::delete(&mut conn, xg).unwrap(), "sans valeur : supprimée");
    assert!(statistics::list(&conn).unwrap().iter().all(|s| s.id != xg));
    assert!(matches!(statistics::delete(&mut conn, xg), Err(AppError::NotFound(_))));
}

#[test]
fn ca01_a_ca04_categories() {
    let (_dir, mut conn) = base();
    let id = categories::save(&conn, None, "Gardien").unwrap();
    assert_eq!(field(categories::save(&conn, None, "DÉFENSE")), "name");
    categories::save(&conn, Some(1), "Buts et tirs").unwrap(); // T-12
    assert_eq!(grid::get_grid(&conn, BUTEUR).unwrap().statistics[0].category, "Buts et tirs");

    // CA-03 : l'ordre se voit dans les grilles.
    let mut ids: Vec<i64> = categories::list(&conn).unwrap().iter().map(|c| c.id).collect();
    assert_eq!(ids.last(), Some(&id));
    ids.reverse();
    reorder(&mut conn, Named::Category, &ids).unwrap();
    assert_eq!(categories::list(&conn).unwrap()[0].id, id);
    assert_eq!(grid::get_grid(&conn, BUTEUR).unwrap().statistics[0].category, "Duels");
    conflict(reorder(&mut conn, Named::Category, &ids[1..]));
    conflict(reorder(&mut conn, Named::Category, &[&ids[1..], &ids[1..2]].concat()));

    // T-13 : remplacement exigé si elle est utilisée, archivées comprises.
    categories::delete(&mut conn, id, None).unwrap();
    for wrong in [None, Some(1), Some(99)] {
        assert_eq!(field(categories::delete(&mut conn, 1, wrong)), "replacement");
    }
    categories::delete(&mut conn, 1, Some(2)).unwrap();
    assert_eq!(statistics::list(&conn).unwrap().len(), 39, "aucune statistique perdue");
    assert_eq!(categories::list(&conn).unwrap().len(), 6);
}

#[test]
fn im01_a_im04_niveaux_d_importance() {
    let (_dir, mut conn) = base();
    let id = importances::save(&mut conn, &level(None, "Bonus", true)).unwrap();
    assert_eq!(importances::list(&conn).unwrap().last().unwrap().id, id);
    assert_eq!(field(importances::save(&mut conn, &level(None, "primordiale", false))), "name");
    for color in ["bleu", "#12345", "#12345g", "#éééa"] {
        let bad = ImportanceInput { color: color.into(), ..level(None, "X", false) };
        assert_eq!(field(importances::save(&mut conn, &bad)), "color", "{color}");
    }
    importances::save(&mut conn, &level(Some(PRIMORDIALE), "Capitale", false)).unwrap(); // T-12
    let first = &grid::get_grid(&conn, BUTEUR).unwrap().statistics[0];
    assert_eq!(
        (first.importance.as_str(), first.importance_color.as_str()),
        ("Capitale", "#2A5CAA")
    );

    // T-13
    assert_eq!(field(importances::delete(&mut conn, INUTILE, None)), "replacement");
    importances::delete(&mut conn, INUTILE, Some(SECONDAIRE)).unwrap();
    assert_eq!(grid::get_grid(&conn, BUTEUR).unwrap().statistics.len(), 39);

    // Le dernier niveau visible reste.
    importances::save(&mut conn, &level(Some(SECONDAIRE), "Secondaire", true)).unwrap();
    conflict(importances::save(&mut conn, &level(Some(PRIMORDIALE), "Capitale", true)));
    conflict(importances::delete(&mut conn, PRIMORDIALE, Some(SECONDAIRE)));
    assert_eq!(importances::list(&conn).unwrap().len(), 3);
}
