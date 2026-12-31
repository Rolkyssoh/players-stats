use serde::{Serialize, Serializer, ser::SerializeStruct};

/// Erreurs renvoyées à l'interface : un message en français et, pour une saisie
/// refusée, le champ concerné.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Erreur de base de données : {0}")]
    Database(#[from] rusqlite::Error),
    #[error("Accès au fichier impossible : {0}")]
    Io(#[from] std::io::Error),
    #[error("Grille initiale invalide : {0}")]
    Seed(String),
    #[error(
        "Cette base a été créée par une version plus récente de l’application (schéma {found}, \
         version {supported} au maximum ici). Mettez l’application à jour pour l’ouvrir."
    )]
    NewerSchema { found: u32, supported: u32 },
    #[error("{0}")]
    NotFound(&'static str),
    #[error("{message}")]
    Invalid { field: String, message: String },
    #[error("{0}")]
    Conflict(String),
    #[error("{0}")]
    Backup(&'static str),
    #[error("{0}")]
    Import(String),
    #[error("{0}")]
    Unavailable(String),
}

impl AppError {
    pub fn invalid(field: impl Into<String>, message: impl Into<String>) -> Self {
        Self::Invalid { field: field.into(), message: message.into() }
    }
}

pub type Result<T> = std::result::Result<T, AppError>;

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        let field = match self {
            Self::Invalid { field, .. } => Some(field),
            _ => None,
        };
        let mut error = serializer.serialize_struct("AppError", 2)?;
        error.serialize_field("message", &self.to_string())?;
        error.serialize_field("field", &field)?;
        error.end()
    }
}
