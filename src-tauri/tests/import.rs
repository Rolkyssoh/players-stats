//! Recette de l'import : T-07, T-16 à T-20 et règles RG-09, RG-11.

use std::{collections::HashMap, fs, path::Path};

use fiches_joueurs_lib::{
    db::{Database, observations, players},
    error::{AppError, Result},
    import::{
        Decision, ImportPreview, ImportRequest, ImportResult, MatchStatus, Target, ValueKey, plan,
        profiles,
        read::{self, Cell, Decimal, Encoding, ReadOptions, Table},
        suggest,
    },
    models::{ObservationInput, Player, PlayerInput, StatValueInput},
};

const MANUAL: i64 = 1;
const WYSCOUT: i64 = 2;
const BUTEUR: i64 = 1;

struct Setup {
    dir: tempfile::TempDir,
    db: Database,
}

impl Setup {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("donnees/base.db"));
        Self { dir, db }
    }

    fn file(&self, name: &str, content: impl AsRef<[u8]>) -> Result<Table> {
        let path = self.dir.path().join(name);
        fs::write(&path, content).unwrap();
        read::read(&path, &ReadOptions::default())
    }

    fn player(&self, name: &str, club: Option<&str>, birth_date: Option<&str>) -> i64 {
        let input = PlayerInput {
            id: None,
            name: name.into(),
            position_id: BUTEUR,
            club: club.map(Into::into),
            birth_date: birth_date.map(Into::into),
            foot: None,
        };
        self.db.with(|c| players::save(c, &input)).unwrap()
    }

    fn period(
        &self,
        player_id: i64,
        season: &str,
        minutes: Option<i64>,
        values: &[(&str, f64, &str, i64)],
    ) {
        self.db
            .with(|c| {
                let values = values
                    .iter()
                    .map(|(name, value, basis, source_id)| StatValueInput {
                        statistic_id: stat(c, name),
                        value: Some(*value),
                        basis: (*basis).into(),
                        source_id: *source_id,
                    })
                    .collect();
                let input = ObservationInput {
                    id: None,
                    player_id,
                    season: season.into(),
                    competition: "Ligue 1".into(),
                    minutes,
                    values,
                };
                observations::save(c, &input)
            })
            .unwrap();
    }

    fn stat(&self, name: &str) -> i64 {
        self.db.with(|c| Ok(stat(c, name))).unwrap()
    }

    /// Demande construite à partir de la proposition de l'application.
    fn request(&self, table: &Table) -> ImportRequest {
        ImportRequest {
            source_id: WYSCOUT,
            season: "2025-2026".into(),
            competition: "Ligue 1".into(),
            columns: self.db.with(|c| suggest::suggest(c, &table.headers)).unwrap(),
            fractions: HashMap::new(),
            decisions: HashMap::new(),
            accepted: vec![],
            remember_columns: true,
        }
    }

    fn preview(&self, table: &Table, request: &ImportRequest) -> ImportPreview {
        self.db.with(|c| plan::preview(c, table, request)).unwrap()
    }

    fn apply(&self, table: &Table, request: &ImportRequest) -> Result<ImportResult> {
        self.db.import(|c| plan::apply(c, table, request))
    }

    fn all(&self) -> Vec<Player> {
        self.db.with(|c| players::list(c)?.iter().map(|p| players::get(c, p.id)).collect()).unwrap()
    }

    fn copies(&self) -> usize {
        self.db.automatic_copies().len()
    }
}

fn stat(conn: &rusqlite::Connection, name: &str) -> i64 {
    conn.query_row("SELECT id FROM statistic WHERE name = ?1", [name], |r| r.get(0)).unwrap()
}

fn create_all(preview: &ImportPreview) -> HashMap<String, Decision> {
    preview
        .identities
        .iter()
        .filter(|i| i.decision.is_none())
        .map(|i| (i.key.clone(), Decision::Create { position_id: BUTEUR }))
        .collect()
}

fn value(player: &Player, period: usize, statistic_id: i64) -> Option<(f64, String, i64)> {
    let v = player.observations[period].values.iter().find(|v| v.statistic_id == statistic_id)?;
    Some((v.value, v.basis.clone(), v.source_id))
}

const CSV: &str =
    "Joueur;Équipe;Minutes;Buts;% Tirs cadrés\nAna;Stade;1800;10;45,5\nBilal;Olympic;900;4;38\n";

#[test]
fn classeur_excel_lu_et_colonnes_reconnues() {
    let s = Setup::new();
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/classeur_demo.xlsx");
    let table = read::read(&path, &ReadOptions::default()).unwrap();
    assert_eq!(table.sheets, ["Joueurs", "Notes"]);
    assert_eq!(table.headers[0], "Player");
    assert_eq!(table.rows.iter().map(|r| r.line).collect::<Vec<_>>(), [4, 5, 7]);
    assert_eq!(table.rows[0].cells[2], Cell::Date("2004-02-29".into()));

    let mut request = s.request(&table);
    let targets: HashMap<_, _> = request.columns.iter().map(|c| (c.header.as_str(), c)).collect();
    assert_eq!(targets["Player"].target, Target::Name);
    assert_eq!(targets["Team"].target, Target::Club);
    assert_eq!(targets["Birth date"].target, Target::BirthDate);
    assert_eq!(targets["Minutes played"].target, Target::Minutes);
    // Le total est préféré à la moyenne arrondie, puisque les minutes sont connues.
    assert_eq!(targets["Goals"].statistic_id, Some(s.stat("Buts")));
    assert_eq!(targets["Goals"].basis.as_deref(), Some("total"));
    assert!(!targets.contains_key("Goals per 90"));
    assert_eq!(targets["Shots on target, %"].statistic_id, Some(s.stat("% Tirs cadrés")));
    assert_eq!(targets["Touches in box per 90"].basis.as_deref(), Some("per90"));
    assert!(!targets.contains_key("Market value") && !targets.contains_key("Position"));

    // RG-11 : Excel stocke 45,5 % sous la forme 0,455.
    let preview = s.preview(&table, &request);
    assert_eq!(preview.fraction_columns, ["Shots on target, %", "Aerial duels won, %"]);
    request.decisions = create_all(&preview);
    assert!(matches!(s.apply(&table, &request), Err(AppError::Import(_))), "échelle non précisée");
    assert_eq!((s.all().len(), s.copies()), (0, 0));
    request.fractions = preview.fraction_columns.iter().map(|h| (h.clone(), true)).collect();
    s.apply(&table, &request).unwrap();
    let ana = &s.all()[0];
    assert_eq!((ana.name.as_str(), ana.birth_date.as_deref()), ("Ana Démo", Some("2004-02-29")));
    assert_eq!(ana.observations[0].minutes, Some(1800));
    assert_eq!(value(ana, 0, s.stat("% Tirs cadrés")), Some((45.5, "percent".into(), WYSCOUT)));
    assert_eq!(
        value(ana, 0, s.stat("% Duels aériens gagnés")),
        Some((60.0, "percent".into(), WYSCOUT))
    );
}

#[test]
fn csv_francais_en_windows_1252() {
    let s = Setup::new();
    let (bytes, ..) = encoding_rs::WINDOWS_1252.encode(CSV);
    let table = s.file("export.csv", &bytes).unwrap();
    assert_eq!((table.encoding, table.delimiter), (Some(Encoding::Windows1252), Some(';')));
    assert_eq!(table.headers[1], "Équipe");
    let mut request = s.request(&table);
    assert_eq!(request.columns.len(), 5);
    request.decisions = create_all(&s.preview(&table, &request));
    let result = s.apply(&table, &request).unwrap();
    assert_eq!((result.new_players, result.new_periods, result.added_values), (2, 2, 4));
    assert_eq!(
        value(&s.all()[0], 0, s.stat("% Tirs cadrés")),
        Some((45.5, "percent".into(), WYSCOUT))
    );
}

#[test]
fn relecture_avec_d_autres_choix() {
    let s = Setup::new();
    let path = s.dir.path().join("a.csv");
    fs::write(&path, "Joueur,Buts\nAna,\"1,234\"\n").unwrap();
    let options = ReadOptions { decimal: Decimal::Point, ..Default::default() };
    let table = read::read(&path, &options).unwrap();
    let mut request = s.request(&table);
    request.decisions = create_all(&s.preview(&table, &request));
    s.apply(&table, &request).unwrap();
    assert_eq!(value(&s.all()[0], 0, s.stat("Buts")).unwrap().0, 1234.0);
}

#[test]
fn t07_fichier_illisible_ou_apercu_abandonne() {
    let s = Setup::new();
    for (name, content) in [
        ("faux.xlsx", "pas un classeur"),
        ("vide.csv", ""),
        ("entete.csv", "Joueur;Buts\n"),
        ("binaire.csv", "a\0b\0c"),
        ("image.png", "x"),
    ] {
        assert!(matches!(s.file(name, content), Err(AppError::Import(_))), "{name}");
    }
    let before = s.db.summary().unwrap();
    let table = s.file("ok.csv", CSV).unwrap();
    let mut request = s.request(&table);
    request.decisions = create_all(&s.preview(&table, &request));
    let preview = s.preview(&table, &request);
    assert_eq!((preview.new_players.len(), preview.added_values), (2, 4));
    assert_eq!(s.db.summary().unwrap(), before);
    assert_eq!(s.copies(), 0);
}

#[test]
fn colonnes_mal_associees_refusees() {
    let s = Setup::new();
    let table = s.file("ok.csv", CSV).unwrap();
    let refused = |change: &dyn Fn(&mut ImportRequest)| {
        let mut request = s.request(&table);
        change(&mut request);
        match s.db.with(|c| plan::preview(c, &table, &request)) {
            Err(AppError::Invalid { field, .. }) => field,
            other => panic!("refus attendu, obtenu {other:?}"),
        }
    };
    assert_eq!(refused(&|r| r.columns.retain(|c| c.target != Target::Name)), "columns");
    assert_eq!(refused(&|r| r.columns.retain(|c| c.target != Target::Statistic)), "columns");
    assert_eq!(refused(&|r| r.columns[3].basis = Some("percent".into())), "columns");
    assert_eq!(refused(&|r| r.columns[4].statistic_id = r.columns[3].statistic_id), "columns");
    assert_eq!(refused(&|r| r.columns[1].target = Target::Name), "columns");
    assert_eq!(refused(&|r| r.season = "25/26".into()), "season");
    assert_eq!(refused(&|r| r.source_id = 99), "source");
}

#[test]
fn t16_t17_valeurs_manuelles_protegees_et_cellules_vides_sans_effet() {
    let s = Setup::new();
    let ana = s.player("Ana", Some("Stade"), None);
    s.period(
        ana,
        "2025-2026",
        Some(1700),
        &[
            ("Buts", 9.0, "total", MANUAL),
            ("xG", 0.4, "per90", WYSCOUT),
            ("xA", 0.2, "per90", MANUAL),
        ],
    );
    let table = s.file("a.csv", "Joueur;Club;Minutes;Buts;xG par 90;xA par 90;Fautes par 90\nAna;Stade;1800;10;0,5;;1,2\n").unwrap();
    let mut request = s.request(&table);
    let preview = s.preview(&table, &request);
    let replaced: Vec<_> = preview
        .replaced
        .iter()
        .map(|r| (r.statistic.as_str(), r.old_value, r.new_value, r.manual))
        .collect();
    assert_eq!(replaced, [("Buts", 9.0, 10.0, true), ("xG", 0.4, 0.5, false)]);
    assert_eq!(
        (preview.added_values, preview.minutes_changed[0].old, preview.minutes_changed[0].new),
        (1, 1700, 1800)
    );

    let result = s.apply(&table, &request).unwrap();
    assert_eq!((result.added_values, result.replaced_values), (1, 1));
    let player = &s.all()[0];
    assert_eq!(value(player, 0, s.stat("Buts")), Some((9.0, "total".into(), MANUAL)), "non cochée");
    assert_eq!(value(player, 0, s.stat("xG")), Some((0.5, "per90".into(), WYSCOUT)));
    assert_eq!(value(player, 0, s.stat("xA")), Some((0.2, "per90".into(), MANUAL)), "cellule vide");
    assert_eq!(value(player, 0, s.stat("Fautes")), Some((1.2, "per90".into(), WYSCOUT)));
    assert_eq!(player.observations[0].minutes, Some(1800));

    request.accepted = vec![ValueKey { line: 2, statistic_id: s.stat("Buts") }];
    assert_eq!(s.apply(&table, &request).unwrap().replaced_values, 1);
    assert_eq!(value(&s.all()[0], 0, s.stat("Buts")), Some((10.0, "total".into(), WYSCOUT)));
}

#[test]
fn t18_t19_reimporter_ne_cree_pas_de_doublon_et_propose_le_profil() {
    let s = Setup::new();
    let table = s.file("a.csv", CSV).unwrap();
    assert!(s.db.with(|c| profiles::matching(c, &table.headers)).unwrap().is_none());
    let mut request = s.request(&table);
    request.columns.retain(|c| c.header != "% Tirs cadrés");
    request.decisions = create_all(&s.preview(&table, &request));
    s.apply(&table, &request).unwrap();
    let first = s.all();

    // T-19 : un second fichier aux mêmes en-têtes, colonnes en plus et ordre différent compris.
    let second = s
        .file(
            "b.csv",
            "Buts;Âge;Joueur;Minutes;Équipe\n10;21;Ana;1800;Stade\n4;22;Bilal;900;Olympic\n",
        )
        .unwrap();
    let (profile, columns) =
        s.db.with(|c| profiles::matching(c, &second.headers)).unwrap().unwrap();
    assert_eq!((profile.source_id, profile.column_count), (WYSCOUT, 4));
    let request = ImportRequest { columns, decisions: HashMap::new(), ..request };
    let preview = s.preview(&second, &request);
    assert!(preview.identities.iter().all(|i| i.status == MatchStatus::Matched));
    assert_eq!(
        (preview.new_players.len(), preview.new_periods, preview.unchanged_values),
        (0, 0, 2)
    );
    s.apply(&second, &request).unwrap();
    assert_eq!(s.all(), first);
    assert_eq!(s.db.with(|c| profiles::list(c)).unwrap().len(), 1, "profil mis à jour, pas doublé");
}

#[test]
fn t20_cellules_invalides_rejetees_avec_leur_place() {
    let s = Setup::new();
    let table = s
        .file(
            "a.csv",
            "Joueur;Minutes;Buts;% Tirs cadrés\nAna;abc;10;120\nBilal;900;-3;40\n;900;1;1\nChloé;90,5;n/a;50\n",
        )
        .unwrap();
    let mut request = s.request(&table);
    request.decisions = create_all(&s.preview(&table, &request));
    let preview = s.preview(&table, &request);
    let rejected: Vec<_> =
        preview.rejected.iter().map(|r| (r.line, r.column.as_deref(), r.value.as_str())).collect();
    assert_eq!(
        rejected,
        [
            (2, Some("Minutes"), "abc"),
            (2, Some("% Tirs cadrés"), "120"),
            (3, Some("Buts"), "-3"),
            (4, None, ""),
            (5, Some("Minutes"), "90,5"),
        ]
    );
    s.apply(&table, &request).unwrap();
    let players = s.all();
    assert_eq!(players.len(), 3);
    assert_eq!(value(&players[0], 0, s.stat("Buts")).unwrap().0, 10.0);
    assert_eq!(players[0].observations[0].minutes, None);
}

#[test]
fn iv04_rapprochement_des_joueurs() {
    let s = Setup::new();
    let ana = s.player("Ana Lopez", Some("Stade"), Some("2004-02-29"));
    let twin = s.player("Ana Lopez", Some("Olympic"), Some("2000-01-01"));
    let kylian = s.player("Kylian Exemple", Some("Stade"), None);
    let table = s
        .file(
            "a.csv",
            "Joueur;Club;Date de naissance;Buts\n\
             ANA  LOPEZ;Racing;29/02/2004;1\n\
             Ana Lopez;Olympic;;2\n\
             Ana Lopez;Racing;;3\n\
             K. Exemple;Stade;;4\n\
             Kylian Exemple;;;5\n\
             Zoé Nouvelle;Stade;;6\n",
        )
        .unwrap();
    let mut request = s.request(&table);
    let found: Vec<_> = s
        .preview(&table, &request)
        .identities
        .into_iter()
        .map(|i| (i.status, i.candidates))
        .collect();
    use MatchStatus::*;
    assert_eq!(
        found,
        [
            (Matched, vec![ana]),
            (Matched, vec![twin]),
            (Doubtful, vec![ana, twin]),
            (Doubtful, vec![kylian]),
            (Matched, vec![kylian]),
            (Unknown, vec![]),
        ]
    );

    // Tant qu'un joueur n'est pas associé, rien n'est écrit.
    assert!(matches!(s.apply(&table, &request), Err(AppError::Import(_))));
    assert_eq!((s.db.summary().unwrap().observations, s.copies()), (0, 0));

    // K. Exemple et Kylian Exemple sont le même joueur : la seconde ligne est signalée.
    let key = |i: usize| s.preview(&table, &s.request(&table)).identities[i].key.clone();
    request.decisions = HashMap::from([
        (key(2), Decision::Ignore),
        (key(3), Decision::Existing { player_id: kylian }),
        (key(5), Decision::Ignore),
    ]);
    let preview = s.preview(&table, &request);
    assert_eq!(preview.ignored_lines, 2);
    assert_eq!((preview.rejected[0].line, preview.rejected[0].column.clone()), (6, None));
    s.apply(&table, &request).unwrap();
    assert_eq!(s.all().len(), 3, "aucun joueur créé");

    // Le choix fait pour « K. Exemple » est retenu.
    let again = s.preview(&table, &s.request(&table));
    assert_eq!(
        (again.identities[3].status.clone(), again.identities[3].candidates.clone()),
        (Matched, vec![kylian])
    );
}

#[test]
fn un_nouveau_joueur_sur_plusieurs_saisons_n_est_cree_qu_une_fois() {
    let s = Setup::new();
    let table = s
        .file("a.csv", "Joueur;Club;Saison;Compétition;Buts\nAna;Stade;2024-2025;Coupe;1\nAna;Stade;2025/2026;Coupe;2\nAna;Stade;hier;Coupe;3\n")
        .unwrap();
    let mut request = s.request(&table);
    request.decisions = create_all(&s.preview(&table, &request));
    let result = s.apply(&table, &request).unwrap();
    assert_eq!((result.new_players, result.new_periods), (1, 2));
    let player = &s.all()[0];
    let periods: Vec<_> =
        player.observations.iter().map(|o| (o.season.as_str(), o.competition.as_str())).collect();
    assert_eq!(periods, [("2025-2026", "Coupe"), ("2024-2025", "Coupe")]);
}

#[test]
fn copie_automatique_avant_chaque_import_et_retour_arriere() {
    let s = Setup::new();
    s.player("Avant", None, None);
    let table = s.file("a.csv", CSV).unwrap();
    let mut request = s.request(&table);
    request.decisions = create_all(&s.preview(&table, &request));
    s.apply(&table, &request).unwrap();
    let copies = s.db.automatic_copies();
    assert_eq!((copies.len(), copies[0].reason, copies[0].summary.players), (1, "import", 1));
    s.db.restore(Path::new(&copies[0].path)).unwrap();
    assert_eq!(s.all().iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Avant"]);

    // Au plus dix copies par type.
    let request = s.request(&table);
    for _ in 0..12 {
        let mut request = request.clone();
        request.decisions = create_all(&s.preview(&table, &request));
        s.apply(&table, &request).unwrap();
    }
    let count = |reason| s.db.automatic_copies().iter().filter(|c| c.reason == reason).count();
    assert_eq!((count("import"), count("restore")), (10, 1));
}

#[test]
fn mille_joueurs_en_un_temps_raisonnable() {
    let s = Setup::new();
    let headers = [
        "Buts",
        "xG",
        "xA",
        "Fautes",
        "Interceptions",
        "Dribbles tentés",
        "Centres tentés",
        "% Tirs cadrés",
    ];
    let mut csv = format!("Joueur;Club;Minutes;{}\n", headers.join(";"));
    for i in 0..1000 {
        csv += &format!("Prénom{i} Nom{i};Club {};900{}\n", i % 40, ";1,5".repeat(headers.len()));
    }
    let table = s.file("grand.csv", csv).unwrap();
    let mut request = s.request(&table);
    let start = std::time::Instant::now();
    request.decisions = create_all(&s.preview(&table, &request));
    s.apply(&table, &request).unwrap();
    request.decisions.clear();
    s.preview(&table, &request);
    assert_eq!(s.all().len(), 1000);
    assert!(start.elapsed().as_secs() < 20, "{:?}", start.elapsed());
}
