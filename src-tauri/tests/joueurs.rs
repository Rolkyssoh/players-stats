//! Recette des fiches joueurs : T-02, T-03, T-11, T-16, T-26 et règles liées.

use fiches_joueurs_lib::{
    db::{self, observations, players, sources},
    error::AppError,
    models::{ObservationInput, PlayerInput, StatValueInput},
};
use rusqlite::Connection;

const BUTEUR: i64 = 1;
const AILIER: i64 = 7;
const MANUAL: i64 = 1;
const WYSCOUT: i64 = 2;

fn base() -> (tempfile::TempDir, Connection) {
    let dir = tempfile::tempdir().unwrap();
    let conn = db::open(&dir.path().join("test.db")).unwrap();
    (dir, conn)
}

fn stat(conn: &Connection, name: &str) -> i64 {
    conn.query_row("SELECT id FROM statistic WHERE name = ?1", [name], |r| r.get(0)).unwrap()
}

fn player(name: &str) -> PlayerInput {
    PlayerInput {
        id: None,
        name: name.into(),
        position_id: BUTEUR,
        club: None,
        birth_date: None,
        foot: None,
    }
}

fn period(player_id: i64, season: &str, competition: &str) -> ObservationInput {
    ObservationInput {
        id: None,
        player_id,
        season: season.into(),
        competition: competition.into(),
        minutes: Some(1800),
        values: vec![],
    }
}

fn value(statistic_id: i64, value: f64, basis: &str, source_id: i64) -> StatValueInput {
    StatValueInput { statistic_id, value: Some(value), basis: basis.into(), source_id }
}

fn field(result: Result<i64, AppError>) -> String {
    match result {
        Err(AppError::Invalid { field, .. }) => field,
        other => panic!("saisie refusée attendue, obtenu {other:?}"),
    }
}

#[test]
fn t02_joueur_identique_apres_redemarrage() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.db");
    let mut conn = db::open(&path).unwrap();
    let id = players::save(
        &mut conn,
        &PlayerInput {
            club: Some("  Stade   Test ".into()),
            birth_date: Some("2004-02-29".into()),
            foot: Some("left".into()),
            ..player("  Élie   N’Dour ")
        },
    )
    .unwrap();
    let mut input = period(id, "2025/2026", "Ligue 1");
    input.values = vec![value(stat(&conn, "Buts"), 10.0, "total", WYSCOUT)];
    observations::save(&mut conn, &input).unwrap();
    let before = players::get(&conn, id).unwrap();
    drop(conn);

    let conn = db::open(&path).unwrap();
    let after = players::get(&conn, id).unwrap();
    assert_eq!(after, before);
    assert_eq!((after.name.as_str(), after.club.as_deref()), ("Élie N’Dour", Some("Stade Test")));
    assert_eq!(after.observations[0].season, "2025-2026");
    assert_eq!(after.observations[0].values[0].value, 10.0);
    assert_eq!(after.observations[0].values[0].basis, "total");
}

#[test]
fn identite_invalide_refusee_sur_le_bon_champ() {
    let (_dir, mut conn) = base();
    assert_eq!(field(players::save(&mut conn, &player("   "))), "name");
    assert_eq!(
        field(players::save(&mut conn, &PlayerInput { position_id: 99, ..player("A") })),
        "positionId"
    );
    for date in ["2005-02-30", "05/02/2005", "2999-01-01", "hier"] {
        let input = PlayerInput { birth_date: Some(date.into()), ..player("A") };
        assert_eq!(field(players::save(&mut conn, &input)), "birthDate", "{date}");
    }
    assert!(players::list(&conn).unwrap().is_empty());
}

#[test]
fn t03_valeur_invalide_refusee_sans_rien_enregistrer() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    let (goals, on_target) = (stat(&conn, "Buts"), stat(&conn, "% Tirs cadrés"));
    let bad = [
        value(on_target, 120.0, "percent", MANUAL),
        value(on_target, -1.0, "percent", MANUAL),
        value(on_target, 40.0, "per90", MANUAL),
        value(goals, -0.5, "per90", MANUAL),
        value(goals, 5.0, "percent", MANUAL),
    ];
    for v in bad {
        let expected = format!("value:{}", v.statistic_id);
        let mut input = period(id, "2026", "");
        input.values = vec![value(stat(&conn, "xG"), 1.0, "total", MANUAL), v];
        assert_eq!(field(observations::save(&mut conn, &input)), expected);
    }
    assert!(players::get(&conn, id).unwrap().observations.is_empty());
}

#[test]
fn periode_unique_et_minutes_positives() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    let first = observations::save(&mut conn, &period(id, "2025-2026", "Ligue 1")).unwrap();
    observations::save(&mut conn, &period(id, "2025-2026", "Coupe")).unwrap();
    assert_eq!(
        field(observations::save(&mut conn, &period(id, "2025-2026", " LIGUE  1"))),
        "season"
    );
    let minutes = ObservationInput { minutes: Some(-1), ..period(id, "2026", "") };
    assert_eq!(field(observations::save(&mut conn, &minutes)), "minutes");
    // Enregistrer de nouveau la même période reste possible.
    let same =
        ObservationInput { id: Some(first), minutes: None, ..period(id, "2025-2026", "Ligue 1") };
    assert_eq!(observations::save(&mut conn, &same).unwrap(), first);
}

#[test]
fn rg12_periodes_de_la_plus_recente_a_la_plus_ancienne() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    for season in ["2024-2025", "2026", "2025-2026"] {
        observations::save(&mut conn, &period(id, season, "")).unwrap();
    }
    let seasons: Vec<_> =
        players::get(&conn, id).unwrap().observations.into_iter().map(|o| o.season).collect();
    assert_eq!(seasons, ["2026", "2025-2026", "2024-2025"]);
    assert_eq!(players::list(&conn).unwrap()[0].latest_season.as_deref(), Some("2026"));
}

#[test]
fn t16_sources_melangees_et_valeurs_non_citees_conservees() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    let (goals, xg) = (stat(&conn, "Buts"), stat(&conn, "xG"));
    let mut input = period(id, "2026", "");
    input.values = vec![value(goals, 10.0, "total", WYSCOUT), value(xg, 0.4, "per90", MANUAL)];
    let observation = observations::save(&mut conn, &input).unwrap();

    // Nouvelle valeur pour l'une (RG-09), rien pour l'autre.
    input.id = Some(observation);
    input.values = vec![value(goals, 0.6, "per90", MANUAL)];
    observations::save(&mut conn, &input).unwrap();
    let values = players::get(&conn, id).unwrap().observations.remove(0).values;
    let of = |s| values.iter().find(|v| v.statistic_id == s).unwrap();
    assert_eq!(
        (of(goals).value, of(goals).basis.as_str(), of(goals).source_id),
        (0.6, "per90", MANUAL)
    );
    assert_eq!((of(xg).value, of(xg).source_id), (0.4, MANUAL));

    // Une valeur vidée redevient « Non renseigné ».
    input.values = vec![StatValueInput { value: None, ..value(goals, 0.0, "per90", MANUAL) }];
    observations::save(&mut conn, &input).unwrap();
    assert_eq!(players::get(&conn, id).unwrap().observations[0].values.len(), 1);
}

#[test]
fn rg07_changer_de_poste_conserve_les_valeurs() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    let mut input = period(id, "2026", "");
    input.values = vec![value(stat(&conn, "Buts"), 3.0, "total", MANUAL)];
    observations::save(&mut conn, &input).unwrap();
    let moved = PlayerInput { id: Some(id), position_id: AILIER, ..player("A") };
    players::save(&mut conn, &moved).unwrap();
    let after = players::get(&conn, id).unwrap();
    assert_eq!((after.position.as_str(), after.observations[0].values.len()), ("Ailier", 1));
}

#[test]
fn t11_statistique_retiree_puis_remise_dans_la_grille() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    let goals = stat(&conn, "Buts");
    let mut input = period(id, "2026", "");
    input.values = vec![value(goals, 3.0, "total", MANUAL)];
    input.id = Some(observations::save(&mut conn, &input).unwrap());
    conn.execute("DELETE FROM position_statistic WHERE statistic_id = ?1", [goals]).unwrap();
    input.values = vec![value(stat(&conn, "xG"), 2.0, "total", MANUAL)];
    observations::save(&mut conn, &input).unwrap();
    let values = players::get(&conn, id).unwrap().observations.remove(0).values;
    assert!(values.iter().any(|v| v.statistic_id == goals && v.value == 3.0));
}

#[test]
fn t26_supprimer_une_periode_puis_un_joueur() {
    let (_dir, mut conn) = base();
    let id = players::save(&mut conn, &player("A")).unwrap();
    let mut ids = vec![];
    for season in ["2025", "2026"] {
        let mut input = period(id, season, "");
        input.values = vec![value(stat(&conn, "Buts"), 3.0, "total", MANUAL)];
        ids.push(observations::save(&mut conn, &input).unwrap());
    }
    observations::delete(&conn, ids[0]).unwrap();
    let left = players::get(&conn, id).unwrap().observations;
    assert_eq!((left.len(), left[0].season.as_str(), left[0].values.len()), (1, "2026", 1));
    assert!(matches!(observations::delete(&conn, ids[0]), Err(AppError::NotFound(_))));

    players::delete(&conn, id).unwrap();
    let rest: i64 = conn
        .query_row(
            "SELECT (SELECT count(*) FROM observation) + (SELECT count(*) FROM stat_value)",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(rest, 0);
    assert!(matches!(players::get(&conn, id), Err(AppError::NotFound(_))));
}

#[test]
fn so01_sources() {
    let (_dir, mut conn) = base();
    assert_eq!(field(sources::save(&mut conn, None, " WYSCOUT ")), "name");
    assert_eq!(field(sources::save(&mut conn, None, " ")), "name");
    let id = sources::save(&mut conn, None, "Relevé vidéo").unwrap();
    sources::save(&mut conn, Some(id), "Relevé vidéo du club").unwrap();
    assert!(matches!(sources::delete(&mut conn, MANUAL), Err(AppError::Conflict(_))));

    let player_id = players::save(&mut conn, &player("A")).unwrap();
    let mut input = period(player_id, "2026", "");
    input.values = vec![value(stat(&conn, "Buts"), 3.0, "total", WYSCOUT)];
    observations::save(&mut conn, &input).unwrap();
    assert!(matches!(sources::delete(&mut conn, WYSCOUT), Err(AppError::Conflict(_))));

    sources::delete(&mut conn, id).unwrap();
    let names: Vec<_> =
        sources::list(&conn).unwrap().into_iter().map(|s| (s.name, s.value_count)).collect();
    assert_eq!(names, [("Saisie manuelle".to_string(), 0), ("Wyscout".to_string(), 1)]);
}

#[test]
fn les_erreurs_portent_le_champ_concerne() {
    let error = serde_json::to_value(AppError::invalid("season", "Saison ?")).unwrap();
    assert_eq!(error, serde_json::json!({ "message": "Saison ?", "field": "season" }));
    let error = serde_json::to_value(AppError::NotFound("Absent.")).unwrap();
    assert_eq!(error, serde_json::json!({ "message": "Absent.", "field": null }));
}
