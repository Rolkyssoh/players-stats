import { useCallback, useEffect, useState } from "react";
import {
  deleteObservation,
  deletePlayer,
  getGrid,
  getPlayer,
  listPositions,
  listSources,
} from "../api";
import { AppError } from "../api/error";
import { ConfirmDialog } from "../components/Dialog";
import { ObservationEditor } from "../components/ObservationEditor";
import { ObservationView } from "../components/ObservationView";
import { PlayerForm } from "../components/PlayerForm";
import { useLeave } from "../components/Unsaved";
import { useCollapse } from "../components/useCollapse";
import type { Grid, Observation, Player, Position, Source } from "../types";
import { age, formatDate, formatNumber } from "../values";

const FOOT = { right: "Pied droit", left: "Pied gauche", both: "Deux pieds" };

interface Data {
  player: Player;
  grid: Grid;
  sources: Source[];
  positions: Position[];
}

type Mode = "view" | "edit" | "create";
type Prompt = "identity" | "delete-player" | "delete-observation";

const periodName = (o: Observation) => [o.season, o.competition].filter(Boolean).join(" ");

export function PlayerPage({ id, onBack }: { id: number; onBack: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const collapse = useCollapse({ closeHiddenLevels: true });
  const leave = useLeave();

  const fail = (e: unknown) => setError(AppError.from(e).message);

  const load = useCallback(async () => {
    try {
      const player = await getPlayer(id);
      const [grid, sources, positions] = await Promise.all([
        getGrid(player.positionId),
        listSources(),
        listPositions(),
      ]);
      setData({ player, grid, sources, positions });
      setError(null);
    } catch (e) {
      fail(e);
    }
  }, [id]);

  useEffect(() => void load(), [load]);

  const back = (
    <button type="button" className="button small" onClick={() => leave(onBack)}>
      Tous les joueurs
    </button>
  );
  if (!data) {
    return (
      <main className="page">
        {error && (
          <>
            <p className="error" role="alert">
              {error}
            </p>
            {back}
          </>
        )}
      </main>
    );
  }

  const { player, grid, sources, positions } = data;
  // Sans choix, ou si la période a disparu, la plus récente (RG-12).
  const selected = player.observations.find((o) => o.id === selectedId) ?? player.observations[0];

  function open(mode: Mode, observationId: number | null = selected?.id ?? null) {
    leave(() => {
      setSelectedId(observationId);
      setMode(mode);
    });
  }

  async function remove(action: () => Promise<void>, then: () => void | Promise<void>) {
    setPrompt(null);
    try {
      await action();
      await then();
    } catch (e) {
      fail(e);
    }
  }

  return (
    <main className="split-page">
      <aside className="side-panel player-panel">
        {back}
        <h1>{player.name}</h1>
        <ul className="identity">
          <li>{player.position}</li>
          {player.club && <li>{player.club}</li>}
          {player.birthDate && (
            <li>
              {age(player.birthDate)} ans ({formatDate(player.birthDate)})
            </li>
          )}
          {player.foot && <li>{FOOT[player.foot]}</li>}
        </ul>
        <div className="button-row">
          <button
            type="button"
            className="button small"
            onClick={() => leave(() => { setMode("view"); setPrompt("identity"); })}
          >
            Modifier l’identité
          </button>
          <button
            type="button"
            className="button small"
            onClick={() => setPrompt("delete-player")}
          >
            Supprimer
          </button>
        </div>
        <h2>Périodes</h2>
        <ul className="periods">
          {player.observations.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="period"
                aria-current={mode !== "create" && o.id === selected?.id ? "true" : undefined}
                onClick={() => open("view", o.id)}
              >
                <strong>{o.season}</strong>
                {o.competition && <span>{o.competition}</span>}
                <span>
                  {o.minutes === null ? "Minutes non renseignées" : `${formatNumber(o.minutes)} min`}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {mode !== "create" && (
          <button type="button" className="button" onClick={() => open("create")}>
            Nouvelle période
          </button>
        )}
      </aside>

      <div className="content">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {mode === "view" && !selected && (
          <div className="empty">
            <p>Aucune période pour ce joueur. Ajoutez une saison pour saisir ses statistiques.</p>
          </div>
        )}
        {mode === "view" && selected && (
          <ObservationView
            key={selected.id}
            grid={grid}
            observation={selected}
            sources={sources}
            collapse={collapse}
            onEdit={() => open("edit")}
            onDelete={() => setPrompt("delete-observation")}
          />
        )}
        {mode !== "view" && (
          <ObservationEditor
            key={mode === "create" ? "create" : selected?.id}
            playerId={player.id}
            grid={grid}
            observation={mode === "edit" ? selected : undefined}
            sources={sources}
            collapse={collapse}
            onCancel={() => open("view")}
            onSaved={async (observationId) => {
              setSelectedId(observationId);
              await load();
              setMode("view");
            }}
          />
        )}
      </div>

      {prompt === "identity" && (
        <PlayerForm
          player={player}
          positions={positions}
          onCancel={() => setPrompt(null)}
          onSaved={() => {
            setPrompt(null);
            void load();
          }}
        />
      )}
      {prompt === "delete-player" && (
        <ConfirmDialog
          title={`Supprimer ${player.name} ?`}
          message="La fiche, ses périodes et toutes ses valeurs seront effacées définitivement."
          confirmLabel="Supprimer la fiche"
          onCancel={() => setPrompt(null)}
          onConfirm={() => remove(() => deletePlayer(player.id), onBack)}
        />
      )}
      {prompt === "delete-observation" && selected && (
        <ConfirmDialog
          title={`Supprimer la période ${periodName(selected)} ?`}
          message="Ses valeurs seront effacées définitivement. Les autres périodes ne changent pas."
          confirmLabel="Supprimer la période"
          onCancel={() => setPrompt(null)}
          onConfirm={() => remove(() => deleteObservation(selected.id), load)}
        />
      )}
    </main>
  );
}
