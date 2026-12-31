//! Import des valeurs des joueurs depuis un fichier Excel ou CSV (IV-01 à IV-06).

pub mod plan;
pub mod profiles;
pub mod read;
pub mod suggest;

use std::{collections::HashMap, sync::Mutex};

use serde::{Deserialize, Serialize};

use crate::models::Observation;

/// Fichier en cours d'import. L'aperçu et l'import lisent le même contenu, même si le
/// fichier change entre-temps sur le disque.
#[derive(Default)]
pub struct ImportSession(pub Mutex<Option<read::Table>>);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Target {
    Name,
    Club,
    BirthDate,
    Season,
    Competition,
    Minutes,
    Statistic,
}

impl Target {
    /// Valeur de la colonne `target` de `import_profile_column`.
    pub fn as_sql(self) -> &'static str {
        match self {
            Self::Name => "player_name",
            Self::Club => "club",
            Self::BirthDate => "birth_date",
            Self::Season => "season",
            Self::Competition => "competition",
            Self::Minutes => "minutes",
            Self::Statistic => "statistic",
        }
    }

    pub fn from_sql(value: &str) -> Option<Self> {
        [
            Self::Name,
            Self::Club,
            Self::BirthDate,
            Self::Season,
            Self::Competition,
            Self::Minutes,
            Self::Statistic,
        ]
        .into_iter()
        .find(|t| t.as_sql() == value)
    }
}

/// Association d'une colonne du fichier à une donnée (IV-02).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnMapping {
    pub header: String,
    pub target: Target,
    pub statistic_id: Option<i64>,
    /// `per90`, `total` ou `percent`, pour une statistique.
    pub basis: Option<String>,
}

/// Ce que l'utilisateur décide pour un joueur du fichier (IV-04).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Decision {
    Existing { player_id: i64 },
    Create { position_id: i64 },
    Ignore,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportRequest {
    pub source_id: i64,
    /// Saison et compétition de tout le fichier, si aucune colonne ne les donne.
    pub season: String,
    pub competition: String,
    pub columns: Vec<ColumnMapping>,
    /// Réponse à RG-11, par en-tête : faut-il multiplier la colonne par 100 ?
    pub fractions: HashMap<String, bool>,
    /// Par clé de joueur du fichier.
    pub decisions: HashMap<String, Decision>,
    /// Valeurs saisies à la main que l'utilisateur accepte de remplacer (RG-09).
    pub accepted: Vec<ValueKey>,
    pub remember_columns: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValueKey {
    pub line: u64,
    pub statistic_id: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum MatchStatus {
    /// Reconnu sans hésitation, ou choix mémorisé pour cette source.
    Matched,
    /// Un ou plusieurs joueurs ressemblants : à confirmer.
    Doubtful,
    Unknown,
}

/// Un joueur du fichier, qui peut occuper plusieurs lignes (une par saison).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    pub key: String,
    pub name: String,
    pub club: Option<String>,
    pub birth_date: Option<String>,
    pub lines: Vec<u64>,
    pub status: MatchStatus,
    /// Joueurs proposés, le plus probable d'abord.
    pub candidates: Vec<i64>,
    /// Décision retenue : celle de l'utilisateur, sinon le rapprochement sûr.
    pub decision: Option<Decision>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Replaced {
    pub line: u64,
    pub statistic_id: i64,
    pub statistic: String,
    pub player: String,
    pub period: String,
    pub old_value: f64,
    pub old_basis: String,
    pub old_source: String,
    pub new_value: f64,
    pub new_basis: String,
    /// Saisie à la main : remplacée seulement si l'utilisateur l'accepte.
    pub manual: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MinutesChange {
    pub player: String,
    pub period: String,
    pub old: i64,
    pub new: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Rejected {
    pub line: u64,
    /// Absente si toute la ligne est rejetée.
    pub column: Option<String>,
    pub value: String,
    pub reason: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreview {
    pub identities: Vec<Identity>,
    pub new_players: Vec<String>,
    pub new_periods: usize,
    pub added_values: usize,
    pub unchanged_values: usize,
    pub replaced: Vec<Replaced>,
    pub minutes_changed: Vec<MinutesChange>,
    pub rejected: Vec<Rejected>,
    pub ignored_lines: usize,
    /// Colonnes de pourcentages dont toutes les valeurs sont entre 0 et 1 (RG-11).
    pub fraction_columns: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub new_players: usize,
    pub new_periods: usize,
    pub added_values: usize,
    pub replaced_values: usize,
}

pub(crate) fn period_name(season: &str, competition: &str) -> String {
    if competition.is_empty() { season.to_owned() } else { format!("{season} {competition}") }
}

pub(crate) fn find_period<'a>(
    observations: &'a [Observation],
    season: &str,
    competition_key: &str,
) -> Option<&'a Observation> {
    observations
        .iter()
        .find(|o| o.season == season && crate::text::name_key(&o.competition) == competition_key)
}
