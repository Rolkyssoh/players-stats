import { useState } from "react";
import type { Grid, Observation, Source } from "../types";
import { convert, formatComputed, formatNumber, type Display } from "../values";
import { LevelTable } from "./LevelTable";
import type { Collapse } from "./useCollapse";

interface Props {
  grid: Grid;
  observation: Observation;
  sources: Source[];
  collapse: Collapse;
  onEdit: () => void;
  onDelete: () => void;
}

/** Lecture d'une période, par 90 minutes ou en total (FJ-11). */
export function ObservationView({ grid, observation, sources, collapse, onEdit, onDelete }: Props) {
  const [display, setDisplay] = useState<Display>("per90");
  const { minutes } = observation;
  const values = new Map(observation.values.map((v) => [v.statisticId, v]));
  const sourceName = new Map(sources.map((s) => [s.id, s.name]));

  // FJ-08 : avancement sur le premier niveau d'importance.
  const first = grid.statistics.filter((s) => s.importanceId === grid.statistics[0].importanceId);
  const filled = first.filter((s) => values.has(s.id)).length;

  const valueCell = (id: number) => {
    const entry = values.get(id);
    if (!entry) return <span className="muted">Non renseigné</span>;
    if (entry.basis === "percent") return `${formatNumber(entry.value)}\u00a0%`;
    const shown = convert(entry.value, entry.basis, display, minutes);
    if (!shown) {
      return (
        <>
          {formatNumber(entry.value)}{" "}
          <small>{entry.basis === "total" ? "en total" : "par 90"}, minutes manquantes</small>
        </>
      );
    }
    if (!shown.computed) return formatNumber(shown.value);
    return (
      <span className="computed">
        {formatComputed(shown.value, display)} <small>calculé</small>
      </span>
    );
  };

  return (
    <>
      <header className="page-header">
        <div className="page-heading">
          <h2>
            {observation.season} {observation.competition}
          </h2>
          <p>
            {minutes === null ? "Minutes non renseignées" : `${formatNumber(minutes)} minutes jouées`}
          </p>
          {first.length > 0 && (
            <p>
              {first[0].importance} : {filled} sur {first.length} renseignées
            </p>
          )}
        </div>
        <div className="filters">
          <fieldset className="switch">
            <legend>Afficher les volumes</legend>
            {(["per90", "total"] as const).map((d) => (
              <label key={d}>
                <input
                  type="radio"
                  name="display"
                  checked={display === d}
                  onChange={() => setDisplay(d)}
                />
                <span>{d === "per90" ? "Par 90 min" : "En total"}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="button" onClick={onDelete}>
            Supprimer
          </button>
          <button type="button" className="button primary" onClick={onEdit}>
            Modifier
          </button>
        </div>
      </header>
      <LevelTable
        statistics={grid.statistics}
        columns={[
          { title: "Valeur", width: 130 },
          { title: "Source", width: 130 },
        ]}
        collapse={collapse}
        cells={(s) => (
          <>
            <td className="number">{valueCell(s.id)}</td>
            <td className="muted">{sourceName.get(values.get(s.id)?.sourceId ?? 0)}</td>
          </>
        )}
      />
    </>
  );
}
