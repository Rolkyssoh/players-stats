import { invoke } from "@tauri-apps/api/core";
import type {
  Grid,
  ObservationInput,
  Player,
  PlayerInput,
  PlayerSummary,
  Position,
  Source,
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
