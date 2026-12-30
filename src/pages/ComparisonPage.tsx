import { useEffect, useState } from "react";
import { getGrid, getPlayer, listPlayers, listPositions, listSources } from "../api";
import { AppError } from "../api/error";
import {
  best,
  comparable,
  mixesSources,
  RADAR_MAX,
  RADAR_MIN,
  radarAxes,
  valueOf,
  warnings,
  type Contender,
} from "../comparison";
import { DisplaySwitch } from "../components/DisplaySwitch";
import { LevelTable } from "../components/LevelTable";
import { PlayerKey, Radar } from "../components/Radar";
import { StatValueText } from "../components/StatValueText";
import { useCollapse } from "../components/useCollapse";
import type { Grid, Player, PlayerSummary, Position, Source } from "../types";
import { formatNumber, type Display } from "../values";

interface Slot {
  playerId: number;
  /** `null` : la période la plus récente (CO-01). */
  observationId: number | null;
}

/** Choix gardés pendant la session, même en passant par un autre écran. */
export interface ComparisonChoice {
  positionId: number | null;
  slots: (Slot | null)[];
  /** Statistiques du radar choisies à la main, par poste. */
  radar: Record<number, number[]>;
}

export const NO_COMPARISON: ComparisonChoice = {
  positionId: null,
  slots: [null, null, null],
  radar: {},
};

interface Props {
  choice: ComparisonChoice;
  onChange: (choice: ComparisonChoice) => void;
  onOpenPlayers: () => void;
}

interface Lists {
  players: PlayerSummary[];
  positions: Position[];
  sources: Source[];
}

export function ComparisonPage({ choice, onChange, onOpenPlayers }: Props) {
  const [lists, setLists] = useState<Lists | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [loaded, setLoaded] = useState<Record<number, Player>>({});
  const [display, setDisplay] = useState<Display>("per90");
  const [error, setError] = useState<string | null>(null);
  const collapse = useCollapse({ closeHiddenLevels: true });
  const fail = (e: unknown) => setError(AppError.from(e).message);

  useEffect(() => {
    Promise.all([listPlayers(), listPositions(), listSources()])
      .then(([players, positions, sources]) => setLists({ players, positions, sources }))
      .catch(fail);
  }, []);

  const countAt = (positionId: number) =>
    lists?.players.filter((p) => p.positionId === positionId).length ?? 0;
  // Un poste n'est proposé que s'il y a de quoi comparer (T-05).
  const positions = lists?.positions.filter((p) => countAt(p.id) >= 2) ?? [];
  const positionId =
    positions.find((p) => p.id === choice.positionId)?.id ?? positions[0]?.id ?? null;
  const candidates = lists?.players.filter((p) => p.positionId === positionId) ?? [];
  // Un joueur supprimé ou passé à un autre poste quitte la comparaison.
  const slots = choice.slots.map((s) =>
    s && candidates.some((p) => p.id === s.playerId) ? s : null,
  );

  useEffect(() => {
    if (positionId === null) return;
    let stale = false;
    getGrid(positionId)
      .then((g) => !stale && setGrid(g))
      .catch(fail);
    return () => {
      stale = true;
    };
  }, [positionId]);

  const wanted = slots.flatMap((s) => (s ? [s.playerId] : [])).join(",");
  useEffect(() => {
    if (!wanted) return;
    Promise.all(wanted.split(",").map((id) => getPlayer(Number(id))))
      .then((players) =>
        setLoaded((all) => ({ ...all, ...Object.fromEntries(players.map((p) => [p.id, p])) })),
      )
      .catch(fail);
  }, [wanted]);

  const setSlot = (index: number, slot: Slot | null) =>
    onChange({ ...choice, positionId, slots: slots.map((s, i) => (i === index ? slot : s)) });

  /** Joueur et période de chaque emplacement ; l'emplacement donne la couleur et la forme. */
  const entries = slots.map((slot) => {
    const player = slot && loaded[slot.playerId];
    if (!player) return null;
    const observation =
      player.observations.find((o) => o.id === slot.observationId) ?? player.observations[0];
    return { player, observation };
  });
  const contenders = entries.filter((e): e is Contender => Boolean(e?.observation));

  if (error || !lists) {
    return (
      <main className="page">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </main>
    );
  }
  if (positionId === null) {
    return (
      <main className="page">
        <div className="empty">
          <h1>Comparaison</h1>
          <p>
            Il faut au moins deux joueurs au même poste pour les comparer. Créez leurs fiches pour
            commencer.
          </p>
          <button type="button" className="button primary" onClick={onOpenPlayers}>
            Voir les joueurs
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <h1>Comparaison</h1>
          <p>Deux ou trois joueurs d’un même poste.</p>
        </div>
        <div className="filters">
          <label>
            Poste
            <select
              value={positionId}
              onChange={(e) =>
                onChange({
                  ...choice,
                  positionId: Number(e.target.value),
                  slots: NO_COMPARISON.slots,
                })
              }
            >
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="contenders">
        {slots.map((slot, index) => {
          const entry = entries[index];
          const label = `Joueur ${index + 1}`;
          return (
            <fieldset key={index} className="contender">
              <legend>
                <PlayerKey index={index} /> {label}
                {index === 2 && " (facultatif)"}
              </legend>
              <select
                aria-label={label}
                value={slot?.playerId ?? 0}
                onChange={(e) => {
                  const playerId = Number(e.target.value);
                  setSlot(index, playerId ? { playerId, observationId: null } : null);
                }}
              >
                <option value={0}>{index === 2 ? "Aucun" : "Choisir un joueur"}</option>
                {candidates
                  .filter((p) => p.id === slot?.playerId || !slots.some((s) => s?.playerId === p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.club ? `${p.name} (${p.club})` : p.name}
                    </option>
                  ))}
              </select>
              {entry?.observation && slot && (
                <select
                  aria-label={`Période, ${label}`}
                  value={entry.observation.id}
                  onChange={(e) =>
                    setSlot(index, { ...slot, observationId: Number(e.target.value) })
                  }
                >
                  {entry.player.observations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {[o.season, o.competition].filter(Boolean).join(" ")}
                      {o.minutes === null ? "" : `, ${formatNumber(o.minutes)} min`}
                    </option>
                  ))}
                </select>
              )}
              {entry && !entry.observation && (
                <p className="field-error">Aucune période : ajoutez-en une dans sa fiche.</p>
              )}
            </fieldset>
          );
        })}
      </div>

      {contenders.length < 2 || grid?.position.id !== positionId ? (
        <p className="empty">Choisissez au moins deux joueurs ayant une période.</p>
      ) : (
        <Result
          contenders={contenders}
          slotOf={(c) => entries.findIndex((e) => e?.player.id === c.player.id)}
          grid={grid}
          sources={lists.sources}
          display={display}
          onDisplay={setDisplay}
          collapse={collapse}
          radar={choice.radar[positionId]}
          onRadar={(ids) => {
            const { [positionId]: _, ...others } = choice.radar;
            onChange({ ...choice, radar: ids ? { ...others, [positionId]: ids } : others });
          }}
        />
      )}
    </main>
  );
}

interface ResultProps {
  contenders: Contender[];
  slotOf: (contender: Contender) => number;
  grid: Grid;
  sources: Source[];
  display: Display;
  onDisplay: (display: Display) => void;
  collapse: ReturnType<typeof useCollapse>;
  /** Choix de l'utilisateur ; absent, le radar du poste s'applique (CO-03). */
  radar: number[] | undefined;
  onRadar: (ids: number[] | null) => void;
}

function Result(props: ResultProps) {
  const { contenders, slotOf, grid, sources, display, onDisplay, collapse, radar, onRadar } = props;
  const { statistics } = grid;
  const alerts = warnings(contenders, statistics);
  const sourceName = new Map(sources.map((s) => [s.id, s.name]));

  const defaults = statistics.filter((s) => s.radarDefault);
  const chosen = radar ? statistics.filter((s) => radar.includes(s.id)) : defaults;
  const chosenIds = new Set(chosen.map((s) => s.id));
  const { axes, removed } = radarAxes(contenders, chosen);

  function toggle(id: number) {
    const ids = new Set(chosenIds);
    if (!ids.delete(id)) ids.add(id);
    onRadar([...ids]);
  }

  return (
    <>
      {alerts.length > 0 && (
        <section className="warnings" aria-label="Points d’attention">
          <h2>À prendre en compte</h2>
          <ul>
            {alerts.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Radar">
        {axes.length >= RADAR_MIN ? (
          <Radar contenders={contenders} slotOf={slotOf} axes={axes} />
        ) : (
          <p className="empty">
            {chosen.length < RADAR_MIN
              ? `Cochez au moins ${RADAR_MIN} statistiques dans la colonne Radar du tableau.`
              : `Le radar demande au moins ${RADAR_MIN} statistiques renseignées pour tous les joueurs.`}
          </p>
        )}
        {removed.length > 0 && (
          <p className="removed">
            Hors du radar, faute de valeur :{" "}
            {removed.map((r) => `${r.statistic.name} (${r.players.join(", ")})`).join(" ; ")}.
          </p>
        )}
      </section>

      <div className="table-tools">
        <p>
          {chosen.length} {chosen.length > 1 ? "statistiques choisies" : "statistique choisie"} pour
          le radar, {RADAR_MAX} au maximum.{" "}
          {radar && (
            <button type="button" className="button small" onClick={() => onRadar(null)}>
              Revenir au radar du poste
            </button>
          )}
        </p>
        <DisplaySwitch display={display} onChange={onDisplay} />
      </div>
      <p className="legend-best">
        <span className="best">Surligné</span> : la meilleure valeur, toujours jugée par 90 minutes.
        Les statistiques neutres n’en ont pas.
      </p>
      <LevelTable
        statistics={statistics}
        collapse={collapse}
        columns={[
          ...contenders.map((c) => ({
            title: (
              <span className="player-title">
                <PlayerKey index={slotOf(c)} /> {c.player.name}
              </span>
            ),
            width: 132,
          })),
          { title: "Radar", width: 52 },
        ]}
        cells={(s) => {
          const winners = best(
            s.direction,
            contenders.map((c) => comparable(c, s.id)),
          );
          const mixed = mixesSources(contenders, s.id);
          return (
            <>
              {contenders.map((c, i) => {
                const entry = valueOf(c, s.id);
                return (
                  <td key={c.player.id} className="number">
                    <span className={winners[i] ? "best" : undefined}>
                      <StatValueText
                        entry={entry}
                        display={display}
                        minutes={c.observation.minutes}
                      />
                    </span>
                    {winners[i] && <span className="sr-only"> (meilleure valeur)</span>}
                    {mixed && entry && (
                      <small className="source-note">{sourceName.get(entry.sourceId)}</small>
                    )}
                  </td>
                );
              })}
              <td>
                <input
                  type="checkbox"
                  aria-label={`Radar, ${s.name}`}
                  checked={chosenIds.has(s.id)}
                  disabled={!chosenIds.has(s.id) && chosen.length >= RADAR_MAX}
                  onChange={() => toggle(s.id)}
                />
              </td>
            </>
          );
        }}
      />
    </>
  );
}
