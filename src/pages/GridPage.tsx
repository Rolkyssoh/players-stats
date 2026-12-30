import { useEffect, useMemo, useState } from "react";
import { getGrid, listPositions } from "../api";
import { AppError } from "../api/error";
import { GridTable } from "../components/GridTable";
import { PitchPicker } from "../components/PitchPicker";
import { PositionComment } from "../components/PositionComment";
import { useLeave } from "../components/Unsaved";
import { useCollapse } from "../components/useCollapse";
import { nameKey } from "../text";
import type { Grid, GridStatistic, Position } from "../types";

const NO_FILTER = { search: "", categoryId: 0, importanceId: 0 };

function options(statistics: GridStatistic[], id: "categoryId" | "importanceId", name: "category" | "importance") {
  return [...new Map(statistics.map((s) => [s[id], s[name]]))];
}

export function GridPage() {
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [filter, setFilter] = useState(NO_FILTER);
  const [error, setError] = useState<string | null>(null);
  const collapse = useCollapse();
  const leave = useLeave();

  useEffect(() => {
    listPositions()
      .then((list) => {
        setPositions(list);
        setSelectedId(list[0]?.id ?? null);
      })
      .catch((e) => setError(AppError.from(e).message));
  }, []);

  useEffect(() => {
    if (selectedId === null) return;
    let stale = false; // une réponse tardive ne remplace pas le poste choisi depuis
    getGrid(selectedId)
      .then((g) => {
        if (stale) return;
        setGrid(g);
        setError(null);
      })
      .catch((e) => !stale && setError(AppError.from(e).message));
    return () => {
      stale = true;
    };
  }, [selectedId]);

  const all = useMemo(() => grid?.statistics ?? [], [grid]);
  const visible = useMemo(() => {
    const search = nameKey(filter.search);
    return all.filter(
      (s) =>
        (!filter.categoryId || s.categoryId === filter.categoryId) &&
        (!filter.importanceId || s.importanceId === filter.importanceId) &&
        nameKey(s.name).includes(search),
    );
  }, [all, filter]);

  return (
    <main className="split-page">
      <aside className="side-panel">
        {positions && positions.length > 0 && (
          <PitchPicker
            positions={positions}
            selectedId={selectedId}
            onSelect={(id) => leave(() => setSelectedId(id))}
          />
        )}
        {grid && (
          <PositionComment
            key={grid.position.id}
            position={grid.position}
            onSaved={(comment) => setGrid({ ...grid, position: { ...grid.position, comment } })}
          />
        )}
      </aside>

      <div className="content">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {positions?.length === 0 && <p className="empty">Aucun poste enregistré.</p>}
        {grid && (
          <>
            <header className="page-header">
              <div className="page-heading">
                <h1>{grid.position.name}</h1>
                <p role="status">
                  {visible.length === all.length
                    ? `${all.length} statistiques`
                    : `${visible.length} sur ${all.length} statistiques`}
                </p>
              </div>
              <div className="filters">
                <label>
                  Rechercher
                  <input
                    type="search"
                    value={filter.search}
                    onChange={(e) => setFilter({ ...filter, search: e.target.value })}
                  />
                </label>
                <label>
                  Catégorie
                  <select
                    value={filter.categoryId}
                    onChange={(e) => setFilter({ ...filter, categoryId: Number(e.target.value) })}
                  >
                    <option value={0}>Toutes</option>
                    {options(all, "categoryId", "category").map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Importance
                  <select
                    value={filter.importanceId}
                    onChange={(e) => setFilter({ ...filter, importanceId: Number(e.target.value) })}
                  >
                    <option value={0}>Toutes</option>
                    {options(all, "importanceId", "importance").map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </header>
            {visible.length > 0 ? (
              // Une recherche montre tous ses résultats, même dans un groupe replié.
              <GridTable
                statistics={visible}
                collapse={filter.search.trim() ? undefined : collapse}
              />
            ) : (
              <p className="empty">
                Aucune statistique ne correspond.{" "}
                <button type="button" className="button" onClick={() => setFilter(NO_FILTER)}>
                  Effacer les filtres
                </button>
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
