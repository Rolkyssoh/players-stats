use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Position {
    pub id: i64,
    pub name: String,
    pub comment: Option<String>,
}

/// Une statistique telle qu'elle apparaît dans la grille d'un poste.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GridStatistic {
    pub id: i64,
    pub name: String,
    /// `volume` ou `percent`.
    pub kind: String,
    /// `higher`, `lower` ou `neutral` (RG-04).
    pub direction: String,
    pub category_id: i64,
    pub category: String,
    pub importance_id: i64,
    pub importance: String,
    pub importance_color: String,
    pub importance_hidden: bool,
    pub radar_default: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Grid {
    pub position: Position,
    pub statistics: Vec<GridStatistic>,
}

/// Ligne de la liste des joueurs (FJ-07).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSummary {
    pub id: i64,
    pub name: String,
    pub position_id: i64,
    pub position: String,
    pub club: Option<String>,
    pub latest_season: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Player {
    pub id: i64,
    pub name: String,
    pub position_id: i64,
    pub position: String,
    pub club: Option<String>,
    pub birth_date: Option<String>,
    /// `right`, `left` ou `both`.
    pub foot: Option<String>,
    /// De la plus récente à la plus ancienne (RG-12).
    pub observations: Vec<Observation>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerInput {
    /// Absent pour une création.
    pub id: Option<i64>,
    pub name: String,
    pub position_id: i64,
    pub club: Option<String>,
    pub birth_date: Option<String>,
    pub foot: Option<String>,
}

/// Période d'observation d'un joueur.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Observation {
    pub id: i64,
    pub season: String,
    pub competition: String,
    pub minutes: Option<i64>,
    pub values: Vec<StatValue>,
}

/// Valeur telle que saisie ; les conversions se font à l'affichage (RG-03).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatValue {
    pub statistic_id: i64,
    pub value: f64,
    /// `per90`, `total` ou `percent`.
    pub basis: String,
    pub source_id: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObservationInput {
    pub id: Option<i64>,
    pub player_id: i64,
    pub season: String,
    pub competition: String,
    pub minutes: Option<i64>,
    /// Seules les statistiques citées changent ; les autres valeurs sont conservées.
    pub values: Vec<StatValueInput>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatValueInput {
    pub statistic_id: i64,
    /// `None` efface la valeur : la statistique redevient « Non renseigné ».
    pub value: Option<f64>,
    pub basis: String,
    pub source_id: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    pub id: i64,
    pub name: String,
    /// « Saisie manuelle », qui ne peut pas être supprimée.
    pub built_in: bool,
    pub value_count: i64,
}

/// Contenu d'une base, pour savoir ce qu'on sauvegarde ou restaure.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSummary {
    pub players: i64,
    pub observations: i64,
}

/// Copie gardée automatiquement avant une restauration.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutomaticCopy {
    pub path: String,
    /// `AAAA-MM-JJ-HHMMSS`, heure locale.
    pub date: String,
    pub summary: BackupSummary,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Storage {
    pub path: String,
    /// Absent si la base actuelle est illisible.
    pub summary: Option<BackupSummary>,
    pub copies: Vec<AutomaticCopy>,
}

/// Sauvegarde choisie par l'utilisateur, avant confirmation.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChosenBackup {
    pub path: String,
    pub summary: BackupSummary,
}
