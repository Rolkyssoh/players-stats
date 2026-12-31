import { useCallback, useEffect, useState } from "react";
import {
  listCatalogue,
  listCategories,
  listImportances,
  removeGridStatistic,
  setGridStatistic,
} from "../../api";
import { AppError } from "../../api/error";
import type { CatalogueStatistic, Category, Grid, GridStatistic, Importance } from "../../types";
import { LevelTable } from "../LevelTable";
import type { Collapse } from "../useCollapse";
import { AddStatistic } from "./AddStatistic";

const RADAR_MIN = 3;
const RADAR_MAX = 12;

interface Props {
  grid: Grid;
  /** Lignes affichées, après la recherche et les filtres. */
  visible: GridStatistic[];
  collapse?: Collapse;
  /** Recharge la grille après un changement. */
  onChanged: () => Promise<void>;
}

interface Lists {
  catalogue: CatalogueStatistic[];
  categories: Category[];
  importances: Importance[];
}

/** Grille en modification : chaque changement est enregistré aussitôt (GG-05 à GG-07, GG-10). */
export function GridEditor({ grid, visible, collapse, onChanged }: Props) {
  const [lists, setLists] = useState<Lists | null>(null);
  const [adding, setAdding] = useState(false);
  const [removed, setRemoved] = useState<GridStatistic | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const positionId = grid.position.id;
  const radarCount = grid.statistics.filter((s) => s.radarDefault).length;

  const load = useCallback(async () => {
    const [catalogue, categories, importances] = await Promise.all([
      listCatalogue(),
      listCategories(),
      listImportances(),
    ]);
    setLists({ catalogue, categories, importances });
  }, []);
  useEffect(() => {
    load().catch((e) => setError(AppError.from(e).message));
  }, [load]);

  async function run(action: () => Promise<void>, undo: GridStatistic | null = null) {
    setError(null);
    setNotice(null);
    setRemoved(null);
    try {
      await action();
      await onChanged();
      setRemoved(undo);
    } catch (e) {
      setError(AppError.from(e).message);
    }
  }

  const put = (s: GridStatistic, change: Partial<GridStatistic> = {}) => {
    const { importanceId, radarDefault } = { ...s, ...change };
    return run(() => setGridStatistic(positionId, s.id, importanceId, radarDefault));
  };

  if (!lists) return error && <p className="error">{error}</p>;
  return (
    <>
      <div className="grid-tools">
        <button type="button" className="button primary" onClick={() => setAdding(true)}>
          Ajouter une statistique
        </button>
        <p>
          Chaque changement est enregistré aussitôt. Radar par défaut : {radarCount} sur {RADAR_MAX}
          {radarCount < RADAR_MIN && `, il en faut au moins ${RADAR_MIN}`}.
        </p>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(removed || notice) && (
        <p className="success notice" role="status">
          {removed
            ? `« ${removed.name} » n’est plus dans cette grille. Les valeurs saisies sont gardées.`
            : notice}
          {removed && (
            <button type="button" className="button small" onClick={() => put(removed)}>
              La remettre
            </button>
          )}
        </p>
      )}
      <div className="editor">
      <LevelTable
        statistics={visible}
        collapse={collapse}
        columns={[
          { title: "Importance", width: 150 },
          { title: "Radar", width: 52 },
          { title: "Action", width: 84 },
        ]}
        cells={(s) => (
          <>
            <td>
              <select
                className="quiet"
                aria-label={`Importance, ${s.name}`}
                value={s.importanceId}
                onChange={(e) => put(s, { importanceId: Number(e.target.value) })}
              >
                {lists.importances.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </td>
            <td>
              <input
                type="checkbox"
                aria-label={`Radar, ${s.name}`}
                checked={s.radarDefault}
                disabled={!s.radarDefault && radarCount >= RADAR_MAX}
                onChange={() => put(s, { radarDefault: !s.radarDefault })}
              />
            </td>
            <td>
              <button
                type="button"
                className="button small"
                aria-label={`Retirer, ${s.name}`}
                onClick={() => run(() => removeGridStatistic(positionId, s.id), s)}
              >
                Retirer
              </button>
            </td>
          </>
        )}
      />
      </div>
      {adding && (
        <AddStatistic
          grid={grid}
          {...lists}
          onCancel={() => setAdding(false)}
          onAdded={async (name) => {
            setAdding(false);
            setRemoved(null);
            setError(null);
            await Promise.all([load(), onChanged()]);
            setNotice(`« ${name} » est ajoutée à la grille.`);
          }}
        />
      )}
    </>
  );
}
