import { invoke } from "@tauri-apps/api/core";
import type {
  CatalogueStatistic,
  Category,
  ChosenBackup,
  Grid,
  Importance,
  ImportanceInput,
  ImportFile,
  ImportPreview,
  ImportProfile,
  ImportRequest,
  ImportResult,
  ObservationInput,
  Player,
  PlayerInput,
  PlayerSummary,
  Position,
  ReadOptions,
  Source,
  Statistic,
  StatisticInput,
  Storage,
} from "../types";
import { AppError } from "./error";

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (e) {
    throw AppError.from(e);
  }
}

export const listPositions = () => call<Position[]>("list_positions");
export const getGrid = (positionId: number) => call<Grid>("get_grid", { positionId });

/** Renvoie le commentaire enregistré, `null` s'il a été vidé. */
export const savePositionComment = (positionId: number, comment: string) =>
  call<string | null>("save_position_comment", { positionId, comment });

export const listPlayers = () => call<PlayerSummary[]>("list_players");
export const getPlayer = (id: number) => call<Player>("get_player", { id });
export const savePlayer = (player: PlayerInput) => call<number>("save_player", { player });
export const deletePlayer = (id: number) => call<void>("delete_player", { id });

export const saveObservation = (observation: ObservationInput) =>
  call<number>("save_observation", { observation });
export const deleteObservation = (id: number) => call<void>("delete_observation", { id });

export const listSources = () => call<Source[]>("list_sources");
export const saveSource = (id: number | null, name: string) =>
  call<number>("save_source", { id, name });
export const deleteSource = (id: number) => call<void>("delete_source", { id });

export const getStorage = () => call<Storage>("get_storage");
/** Ouvre « Enregistrer sous ». Renvoie l'emplacement, ou `null` si l'utilisateur annule. */
export const exportBackup = () => call<string | null>("export_backup");
/** Ouvre « Choisir un fichier » et vérifie la sauvegarde, sans la restaurer. */
export const chooseBackup = () => call<ChosenBackup | null>("choose_backup");
export const restoreBackup = (path: string) => call<void>("restore_backup", { path });

/** Ouvre « Choisir un fichier », le lit et propose une association des colonnes. */
export const chooseImportFile = () => call<ImportFile | null>("choose_import_file");
export const readImportFile = (options: ReadOptions) =>
  call<ImportFile>("read_import_file", { options });
export const previewImport = (request: ImportRequest) =>
  call<ImportPreview>("preview_import", { request });
export const applyImport = (request: ImportRequest) =>
  call<ImportResult>("apply_import", { request });
export const listStatistics = () => call<Statistic[]>("list_statistics");
export const listImportProfiles = () => call<ImportProfile[]>("list_import_profiles");
export const deleteImportProfile = (id: number) => call<void>("delete_import_profile", { id });

/** `copyFrom` : poste dont la grille est dupliquée. */
export const createPosition = (name: string, copyFrom: number | null) =>
  call<number>("create_position", { name, copyFrom });
export const renamePosition = (id: number, name: string) =>
  call<void>("rename_position", { id, name });
export const deletePosition = (id: number) => call<void>("delete_position", { id });
/** Ajoute la statistique à la grille, ou change son importance et sa place au radar. */
export const setGridStatistic = (
  positionId: number,
  statisticId: number,
  importanceId: number,
  radarDefault: boolean,
) => call<void>("set_grid_statistic", { positionId, statisticId, importanceId, radarDefault });
export const removeGridStatistic = (positionId: number, statisticId: number) =>
  call<void>("remove_grid_statistic", { positionId, statisticId });

export const listCatalogue = () => call<CatalogueStatistic[]>("list_catalogue");
export const saveStatistic = (statistic: StatisticInput) =>
  call<number>("save_statistic", { statistic });
/** `true` si la statistique avait des valeurs et a donc été archivée. */
export const deleteStatistic = (id: number) => call<boolean>("delete_statistic", { id });
export const restoreStatistic = (id: number) => call<void>("restore_statistic", { id });

export const listCategories = () => call<Category[]>("list_categories");
export const saveCategory = (id: number | null, name: string) =>
  call<number>("save_category", { id, name });
export const orderCategories = (ids: number[]) => call<void>("order_categories", { ids });
export const deleteCategory = (id: number, replacement: number | null) =>
  call<void>("delete_category", { id, replacement });

export const listImportances = () => call<Importance[]>("list_importances");
export const saveImportance = (importance: ImportanceInput) =>
  call<number>("save_importance", { importance });
export const orderImportances = (ids: number[]) => call<void>("order_importances", { ids });
export const deleteImportance = (id: number, replacement: number | null) =>
  call<void>("delete_importance", { id, replacement });
