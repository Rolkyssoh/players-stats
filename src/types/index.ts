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
  summary: BackupSummary;
}

export interface Storage {
  path: string;
  /** `null` si la base actuelle est illisible. */
  summary: BackupSummary | null;
  copies: AutomaticCopy[];
}

export interface ChosenBackup {
  path: string;
  summary: BackupSummary;
}
