//! Lecture d'un classeur .xlsx ou d'un fichier .csv en tableau de cellules (IV-01).

use std::{collections::HashMap, fs, path::Path};

use calamine::{Data, Reader, Xlsx, open_workbook};
use serde::{Deserialize, Serialize};

use crate::{
    error::{AppError, Result},
    text::clean,
};

const MAX_BYTES: u64 = 50 * 1024 * 1024;
const MAX_ROWS: usize = 20_000;

#[derive(Debug, Clone, PartialEq)]
pub enum Cell {
    Empty,
    Number(f64),
    Text(String),
    /// Date au format `AAAA-MM-JJ`.
    Date(String),
    /// Erreur Excel comme `#DIV/0!`.
    Error(String),
}

impl Cell {
    pub fn display(&self) -> String {
        match self {
            Self::Empty => String::new(),
            Self::Number(n) => n.to_string().replace('.', ","),
            Self::Text(s) | Self::Date(s) | Self::Error(s) => s.clone(),
        }
    }

    /// Cellule vide, ou marque d'absence courante dans les exports.
    pub fn is_blank(&self) -> bool {
        match self {
            Self::Empty => true,
            Self::Text(s) => {
                matches!(
                    s.trim().to_lowercase().as_str(),
                    "" | "-" | "–" | "—" | "n/a" | "na" | "nan"
                )
            }
            _ => false,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Decimal {
    /// Virgule ou point ; si les deux sont présents, le dernier est le séparateur décimal.
    #[default]
    Auto,
    Comma,
    Point,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Encoding {
    Utf8,
    Utf16,
    Windows1252,
}

/// Choix de lecture ; ce qui est absent est deviné.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadOptions {
    pub sheet: Option<String>,
    pub delimiter: Option<char>,
    pub encoding: Option<Encoding>,
    #[serde(default)]
    pub decimal: Decimal,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Row {
    /// Numéro de ligne tel qu'affiché par un tableur.
    pub line: u64,
    pub cells: Vec<Cell>,
}

#[derive(Debug, Clone)]
pub struct Table {
    pub path: String,
    pub file_name: String,
    /// Feuilles du classeur ; vide pour un CSV.
    pub sheets: Vec<String>,
    pub sheet: Option<String>,
    pub delimiter: Option<char>,
    pub encoding: Option<Encoding>,
    pub decimal: Decimal,
    pub headers: Vec<String>,
    pub rows: Vec<Row>,
}

pub fn read(path: &Path, options: &ReadOptions) -> Result<Table> {
    if fs::metadata(path)?.len() > MAX_BYTES {
        return Err(AppError::Import("Ce fichier dépasse 50 Mo.".into()));
    }
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    let mut table = Table {
        path: path.to_string_lossy().into_owned(),
        file_name: path.file_name().unwrap_or_default().to_string_lossy().into_owned(),
        sheets: Vec::new(),
        sheet: None,
        delimiter: None,
        encoding: None,
        decimal: options.decimal,
        headers: Vec::new(),
        rows: Vec::new(),
    };
    let rows = match extension.as_str() {
        "xlsx" => read_xlsx(path, options, &mut table)?,
        "csv" | "txt" => read_csv(path, options, &mut table)?,
        _ => return Err(AppError::Import("Choisissez un fichier .xlsx ou .csv.".into())),
    };
    fill(&mut table, rows)?;
    Ok(table)
}

/// Sépare l'en-tête des données. Un titre isolé au-dessus du tableau est ignoré.
fn fill(table: &mut Table, rows: Vec<Row>) -> Result<()> {
    let filled = |row: &Row| row.cells.iter().filter(|c| **c != Cell::Empty).count();
    let mut rows = rows.into_iter().skip_while(|r| filled(r) < 2);
    let header = rows.next().ok_or_else(|| {
        AppError::Import(
            "Aucun tableau trouvé : il faut une ligne d’en-têtes et une ligne par joueur.".into(),
        )
    })?;
    table.rows = rows.filter(|r| r.cells.iter().any(|c| !c.is_blank())).collect();
    if table.rows.is_empty() {
        return Err(AppError::Import(
            "Le tableau ne contient aucune ligne sous les en-têtes.".into(),
        ));
    }
    if table.rows.len() > MAX_ROWS {
        return Err(AppError::Import(format!("Ce fichier dépasse {MAX_ROWS} lignes.")));
    }

    let width =
        table.rows.iter().map(|r| r.cells.len()).chain([header.cells.len()]).max().unwrap_or(0);
    let mut seen: HashMap<String, usize> = HashMap::new();
    table.headers = (0..width)
        .map(|i| {
            let name = header.cells.get(i).map(|c| clean(&c.display())).unwrap_or_default();
            let name = if name.is_empty() { format!("Colonne {}", i + 1) } else { name };
            // Deux colonnes de même nom doivent rester distinctes.
            let count = seen.entry(name.clone()).or_default();
            *count += 1;
            if *count == 1 { name } else { format!("{name} ({count})") }
        })
        .collect();
    for row in &mut table.rows {
        row.cells.resize(width, Cell::Empty);
    }
    Ok(())
}

fn read_xlsx(path: &Path, options: &ReadOptions, table: &mut Table) -> Result<Vec<Row>> {
    let unreadable = |_| AppError::Import("Ce classeur Excel est illisible ou protégé.".into());
    let mut workbook: Xlsx<_> = open_workbook(path).map_err(unreadable)?;
    table.sheets = workbook.sheet_names();
    let sheet = options
        .sheet
        .clone()
        .filter(|s| table.sheets.contains(s))
        .or_else(|| table.sheets.first().cloned())
        .ok_or_else(|| AppError::Import("Ce classeur ne contient aucune feuille.".into()))?;
    let range = workbook.worksheet_range(&sheet).map_err(unreadable)?;
    table.sheet = Some(sheet);
    let first = u64::from(range.start().map_or(0, |(row, _)| row)) + 1;
    Ok((first..)
        .zip(range.rows())
        .map(|(line, cells)| Row { line, cells: cells.iter().map(excel_cell).collect() })
        .collect())
}

fn excel_cell(data: &Data) -> Cell {
    match data {
        Data::Empty => Cell::Empty,
        Data::Int(n) => Cell::Number(*n as f64),
        Data::Float(n) => Cell::Number(*n),
        Data::Bool(b) => Cell::Text(if *b { "VRAI" } else { "FAUX" }.into()),
        Data::String(s) if s.trim().is_empty() => Cell::Empty,
        Data::String(s) => Cell::Text(s.trim().to_owned()),
        Data::DateTime(d) if d.is_datetime() => {
            let (year, month, day, ..) = d.to_ymd_hms_milli();
            Cell::Date(format!("{year:04}-{month:02}-{day:02}"))
        }
        Data::DateTime(d) => Cell::Number(d.as_f64()),
        Data::DateTimeIso(s) => Cell::Date(s.chars().take(10).collect()),
        Data::DurationIso(s) => Cell::Text(s.clone()),
        Data::Error(e) => Cell::Error(e.to_string()),
    }
}

fn read_csv(path: &Path, options: &ReadOptions, table: &mut Table) -> Result<Vec<Row>> {
    let bytes = fs::read(path)?;
    let encoding = options.encoding.unwrap_or_else(|| guess_encoding(&bytes));
    let decoder = match encoding {
        Encoding::Utf8 => encoding_rs::UTF_8,
        Encoding::Utf16 => encoding_rs::UTF_16LE,
        Encoding::Windows1252 => encoding_rs::WINDOWS_1252,
    };
    // `decode` suit la marque d'ordre des octets du fichier, s'il y en a une.
    let (text, _, _) = decoder.decode(&bytes);
    if text.contains('\0') {
        return Err(AppError::Import("Ce fichier n’est pas un fichier CSV lisible.".into()));
    }
    let delimiter =
        options.delimiter.filter(char::is_ascii).unwrap_or_else(|| guess_delimiter(&text));
    table.encoding = Some(encoding);
    table.delimiter = Some(delimiter);

    parse_csv(&text, delimiter)
}

fn parse_csv(text: &str, delimiter: char) -> Result<Vec<Row>> {
    let mut reader = csv::ReaderBuilder::new()
        .delimiter(delimiter as u8)
        .has_headers(false)
        .flexible(true)
        .from_reader(text.as_bytes());
    let mut rows = Vec::new();
    for record in reader.records() {
        let record =
            record.map_err(|e| AppError::Import(format!("Fichier CSV illisible : {e}")))?;
        let line = record.position().map_or(0, csv::Position::line);
        let cells = record
            .iter()
            .map(|s| match s.trim() {
                "" => Cell::Empty,
                s => Cell::Text(s.to_owned()),
            })
            .collect();
        rows.push(Row { line, cells });
    }
    Ok(rows)
}

fn guess_encoding(bytes: &[u8]) -> Encoding {
    if bytes.starts_with(&[0xFF, 0xFE]) || bytes.starts_with(&[0xFE, 0xFF]) {
        Encoding::Utf16
    } else if std::str::from_utf8(bytes).is_ok() {
        Encoding::Utf8
    } else {
        Encoding::Windows1252
    }
}

/// Séparateur qui donne le plus de colonnes régulières sur les premières lignes.
fn guess_delimiter(text: &str) -> char {
    let sample: String = text.lines().take(20).collect::<Vec<_>>().join("\n");
    let score = |delimiter: char| {
        let widths: Vec<usize> = parse_csv(&sample, delimiter)
            .unwrap_or_default()
            .iter()
            .map(|r| r.cells.len())
            .filter(|w| *w > 1)
            .collect();
        let common = widths.iter().max_by_key(|w| widths.iter().filter(|x| x == w).count());
        common.map_or(0, |w| w * widths.iter().filter(|x| *x == w).count())
    };
    // En cas d'égalité, `max_by_key` garde le dernier : le point-virgule des fichiers français.
    [',', '|', '\t', ';'].into_iter().max_by_key(|d| score(*d)).unwrap_or(';')
}

/// Nombre écrit à la française ou à l'anglaise, avec un « % » facultatif.
pub fn parse_number(text: &str, decimal: Decimal) -> Option<f64> {
    let compact: String = text.chars().filter(|c| !c.is_whitespace() && *c != '\'').collect();
    let compact = compact.strip_suffix('%').unwrap_or(&compact);
    let decimal_mark = match decimal {
        Decimal::Comma => ',',
        Decimal::Point => '.',
        Decimal::Auto => match (compact.rfind(','), compact.rfind('.')) {
            (Some(comma), Some(point)) if point > comma => '.',
            (Some(_), _) => ',',
            _ => '.',
        },
    };
    let thousands = if decimal_mark == ',' { '.' } else { ',' };
    let normal: String = compact
        .chars()
        .filter(|c| *c != thousands)
        .map(|c| if c == decimal_mark { '.' } else { c })
        .collect();
    let digits = normal.strip_prefix(['-', '+']).unwrap_or(&normal);
    let valid = digits.bytes().any(|b| b.is_ascii_digit())
        && digits.bytes().all(|b| b.is_ascii_digit() || b == b'.');
    if valid { normal.parse().ok() } else { None }
}

/// Date `JJ/MM/AAAA` ou `AAAA-MM-JJ`, rendue en `AAAA-MM-JJ`. La validité est vérifiée par la base.
pub fn parse_date(text: &str) -> Option<String> {
    let parts: Vec<&str> = text.trim().split(['/', '-', '.', ' ']).collect();
    let [a, b, c, ..] = parts[..] else { return None };
    let (year, month, day) = if a.len() == 4 { (a, b, c) } else { (c, b, a) };
    let number =
        |s: &str| s.bytes().all(|x| x.is_ascii_digit()).then(|| s.parse::<u32>().ok()).flatten();
    if year.len() != 4 {
        return None;
    }
    Some(format!("{:04}-{:02}-{:02}", number(year)?, number(month)?, number(day)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nombres_selon_le_separateur() {
        use Decimal::*;
        for (text, decimal, expected) in [
            ("0,45", Auto, Some(0.45)),
            ("0.45", Auto, Some(0.45)),
            ("1 234,5", Auto, Some(1234.5)),
            ("1\u{202f}800", Auto, Some(1800.0)),
            ("1,234.5", Auto, Some(1234.5)),
            ("1.234,5", Auto, Some(1234.5)),
            ("1,234", Point, Some(1234.0)),
            ("1.234", Comma, Some(1234.0)),
            ("45 %", Auto, Some(45.0)),
            ("-3", Auto, Some(-3.0)),
            ("abc", Auto, None),
            ("1.2.3", Auto, None),
            (",", Auto, None),
            ("1e5", Auto, None),
            ("inf", Auto, None),
        ] {
            assert_eq!(parse_number(text, decimal), expected, "{text}");
        }
    }

    #[test]
    fn dates() {
        assert_eq!(parse_date("29/02/2004").as_deref(), Some("2004-02-29"));
        assert_eq!(parse_date("2004-02-29 00:00:00").as_deref(), Some("2004-02-29"));
        assert_eq!(parse_date("5.2.2004").as_deref(), Some("2004-02-05"));
        for text in ["22", "hier", "29/02/04", ""] {
            assert_eq!(parse_date(text), None, "{text}");
        }
    }

    #[test]
    fn separateur_devine() {
        assert_eq!(guess_delimiter("Joueur;Buts\nAna;1,5\nBilal;2,5"), ';');
        assert_eq!(guess_delimiter("Player,Goals,xG\n\"Doe, Ana\",1,0.5"), ',');
        assert_eq!(guess_delimiter("Joueur\tButs\nAna\t1,5"), '\t');
    }
}
