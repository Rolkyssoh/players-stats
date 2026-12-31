// Miroir de src-tauri/src/models.rs.

export interface Position {
  id: number;
  name: string;
  comment: string | null;
}

export interface GridStatistic {
  id: number;
  name: string;
  kind: "volume" | "percent";
  direction: "higher" | "lower" | "neutral";
  categoryId: number;
  category: string;
  importanceId: number;
  importance: string;
  importanceColor: string;
  importanceHidden: boolean;
  radarDefault: boolean;
}

export interface Grid {
  position: Position;
  statistics: GridStatistic[];
}

export interface PlayerSummary {
  id: number;
  name: string;
  positionId: number;
  position: string;
  club: string | null;
  latestSeason: string | null;
}

export type Foot = "right" | "left" | "both";

export interface Player {
  id: number;
  name: string;
  positionId: number;
  position: string;
  club: string | null;
  birthDate: string | null;
  foot: Foot | null;
  observations: Observation[];
}

export interface PlayerInput {
  id: number | null;
  name: string;
  positionId: number;
  club: string | null;
  birthDate: string | null;
  foot: Foot | null;
}

export type Basis = "per90" | "total" | "percent";

export interface StatValue {
  statisticId: number;
  value: number;
  basis: Basis;
  sourceId: number;
}

export interface Observation {
  id: number;
  season: string;
  competition: string;
  minutes: number | null;
  values: StatValue[];
}

/** `value: null` efface la valeur ; une statistique absente de la liste ne change pas. */
export type StatValueInput = Omit<StatValue, "value"> & { value: number | null };

export interface ObservationInput {
  id: number | null;
  playerId: number;
  season: string;
  competition: string;
  minutes: number | null;
  values: StatValueInput[];
}

export interface Source {
  id: number;
  name: string;
  builtIn: boolean;
  valueCount: number;
}

export interface BackupSummary {
  players: number;
  observations: number;
}

export interface AutomaticCopy {
  path: string;
  /** `AAAA-MM-JJ-HHMMSS`, heure locale. */
  date: string;
  reason: "restore" | "import";
  summary: BackupSummary;
}

export interface Storage {
  version: string;
  path: string;
  /** `null` si la base actuelle est illisible. */
  summary: BackupSummary | null;
  copies: AutomaticCopy[];
}

export interface ChosenBackup {
  path: string;
  summary: BackupSummary;
}

export interface Statistic {
  id: number;
  name: string;
  kind: "volume" | "percent";
}

export type ImportTarget =
  | "name"
  | "club"
  | "birthDate"
  | "season"
  | "competition"
  | "minutes"
  | "statistic";

export interface ColumnMapping {
  header: string;
  target: ImportTarget;
  statisticId: number | null;
  basis: Basis | null;
}

export interface ImportProfile {
  id: number;
  sourceId: number;
  name: string;
  columnCount: number;
}

export interface ReadOptions {
  sheet: string | null;
  delimiter: string | null;
  encoding: "utf8" | "utf16" | "windows1252" | null;
  decimal: "auto" | "comma" | "point";
}

export interface ImportFile extends ReadOptions {
  fileName: string;
  /** Vide pour un CSV. */
  sheets: string[];
  headers: string[];
  sample: string[][];
  rowCount: number;
  /** Format déjà connu ; sinon `columns` est une simple proposition. */
  profile: ImportProfile | null;
  columns: ColumnMapping[];
}

export type Decision =
  | { action: "existing"; playerId: number }
  | { action: "create"; positionId: number }
  | { action: "ignore" };

export interface ValueKey {
  line: number;
  statisticId: number;
}

export interface ImportRequest {
  sourceId: number;
  season: string;
  competition: string;
  columns: ColumnMapping[];
  fractions: Record<string, boolean>;
  decisions: Record<string, Decision>;
  accepted: ValueKey[];
  rememberColumns: boolean;
}

export interface Identity {
  key: string;
  name: string;
  club: string | null;
  birthDate: string | null;
  lines: number[];
  status: "matched" | "doubtful" | "unknown";
  candidates: number[];
  decision: Decision | null;
}

export interface Replaced extends ValueKey {
  statistic: string;
  player: string;
  period: string;
  oldValue: number;
  oldBasis: Basis;
  oldSource: string;
  newValue: number;
  newBasis: Basis;
  manual: boolean;
}

export interface ImportPreview {
  identities: Identity[];
  newPlayers: string[];
  newPeriods: number;
  addedValues: number;
  unchangedValues: number;
  replaced: Replaced[];
  minutesChanged: { player: string; period: string; old: number; new: number }[];
  rejected: { line: number; column: string | null; value: string; reason: string }[];
  ignoredLines: number;
  fractionColumns: string[];
}

export interface ImportResult {
  newPlayers: number;
  newPeriods: number;
  addedValues: number;
  replacedValues: number;
}

export type Kind = Statistic["kind"];
export type Direction = GridStatistic["direction"];

export interface CatalogueStatistic extends Statistic {
  direction: Direction;
  categoryId: number;
  category: string;
  archived: boolean;
  gridCount: number;
  valueCount: number;
}

export interface StatisticInput {
  id: number | null;
  name: string;
  categoryId: number;
  kind: Kind;
  direction: Direction;
}

export interface Category {
  id: number;
  name: string;
  statisticCount: number;
}

export interface Importance {
  id: number;
  name: string;
  color: string;
  hidden: boolean;
  usageCount: number;
}

export type ImportanceInput = Omit<Importance, "id" | "usageCount"> & { id: number | null };
