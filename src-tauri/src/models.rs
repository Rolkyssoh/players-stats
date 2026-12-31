use serde::{Deserialize, Serialize};

use crate::import::{
    ColumnMapping,
    read::{Decimal, Encoding},
};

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

/// Copie gardée automatiquement avant une restauration ou un import.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutomaticCopy {
    pub path: String,
    /// `AAAA-MM-JJ-HHMMSS`, heure locale.
    pub date: String,
    /// `restore` ou `import`.
    pub reason: &'static str,
    pub summary: BackupSummary,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Storage {
    /// Version de l'application installée.
    pub version: String,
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

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Statistic {
    pub id: i64,
    pub name: String,
    pub kind: String,
}

/// Association de colonnes mémorisée pour une source (IV-03).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportProfile {
    pub id: i64,
    pub source_id: i64,
    pub name: String,
    pub column_count: i64,
}

/// Fichier lu, avec l'association de colonnes proposée.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportFile {
    pub file_name: String,
    pub sheets: Vec<String>,
    pub sheet: Option<String>,
    pub delimiter: Option<char>,
    pub encoding: Option<Encoding>,
    pub decimal: Decimal,
    pub headers: Vec<String>,
    /// Premières lignes, telles que lues.
    pub sample: Vec<Vec<String>>,
    pub row_count: usize,
    /// Profil reconnu ; sinon `columns` est une simple proposition.
    pub profile: Option<ImportProfile>,
    pub columns: Vec<ColumnMapping>,
}

/// Statistique du catalogue, avec son usage.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueStatistic {
    pub id: i64,
    pub name: String,
    pub kind: String,
    pub direction: String,
    pub category_id: i64,
    pub category: String,
    pub archived: bool,
    pub grid_count: i64,
    pub value_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatisticInput {
    pub id: Option<i64>,
    pub name: String,
    pub category_id: i64,
    pub kind: String,
    pub direction: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    /// Statistiques de la catégorie, archivées comprises.
    pub statistic_count: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Importance {
    pub id: i64,
    pub name: String,
    pub color: String,
    /// Replié par défaut sur les fiches.
    pub hidden: bool,
    pub usage_count: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportanceInput {
    pub id: Option<i64>,
    pub name: String,
    pub color: String,
    pub hidden: bool,
}
