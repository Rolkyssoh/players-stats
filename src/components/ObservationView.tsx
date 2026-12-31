import { useState } from "react";
import type { Grid, Observation, Source } from "../types";
import { formatNumber, type Display } from "../values";
import { DisplaySwitch } from "./DisplaySwitch";
import { LevelTable } from "./LevelTable";
import { StatValueText } from "./StatValueText";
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
          <DisplaySwitch display={display} onChange={setDisplay} />
          <button type="button" className="button" onClick={onDelete}>
            Supprimer
          </button>
          <button type="button" className="button primary" onClick={onEdit}>
            Modifier
          </button>
        </div>
      </header>
      {grid.statistics.length === 0 && (
        <p className="empty">
          La grille du poste {grid.position.name} est vide. Ajoutez-y des statistiques dans Grille.
        </p>
      )}
      <LevelTable
        statistics={grid.statistics}
        columns={[
          { title: "Valeur", width: 130 },
          { title: "Source", width: 130 },
        ]}
        collapse={collapse}
        cells={(s) => (
          <>
            <td className="number">
              <StatValueText entry={values.get(s.id)} display={display} minutes={minutes} />
            </td>
            <td className="muted">{sourceName.get(values.get(s.id)?.sourceId ?? 0)}</td>
          </>
        )}
      />
    </>
  );
}
