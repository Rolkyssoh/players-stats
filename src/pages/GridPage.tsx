import { useCallback, useEffect, useMemo, useState } from "react";
import { getGrid, listPositions } from "../api";
import { AppError } from "../api/error";
import { GridEditor } from "../components/grid/GridEditor";
import { PositionActions } from "../components/grid/PositionActions";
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

export function GridPage({ onOpenCatalogue }: { onOpenCatalogue: () => void }) {
  const [positions, setPositions] = useState<Position[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [filter, setFilter] = useState(NO_FILTER);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const collapse = useCollapse();
  const leave = useLeave();

  const loadPositions = useCallback(async (selectId: number | null) => {
    try {
      const list = await listPositions();
      setPositions(list);
      setSelectedId((list.find((p) => p.id === selectId) ?? list[0])?.id ?? null);
      setError(null);
    } catch (e) {
      setError(AppError.from(e).message);
    }
  }, []);
  useEffect(() => void loadPositions(null), [loadPositions]);

  useEffect(() => {
    if (selectedId === null) return setGrid(null);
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
    // `positions` : un poste renommé garde son identifiant.
  }, [selectedId, positions]);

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

  // Une recherche montre tous ses résultats, même dans un groupe replié.
  const shownCollapse = filter.search.trim() ? undefined : collapse;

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
        {positions && (
          <PositionActions
            positions={positions}
            current={positions.find((p) => p.id === selectedId)}
            onChanged={loadPositions}
            onError={setError}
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
        {positions?.length === 0 && (
          <p className="empty">Aucun poste. Créez-en un pour composer sa grille.</p>
        )}
        {grid && (
          <>
            <header className="page-header">
              <div className="page-heading">
                <h1>{grid.position.name}</h1>
                <p role="status">
                  {visible.length === all.length
                    ? `${all.length} ${all.length > 1 ? "statistiques" : "statistique"}`
                    : `${visible.length} sur ${all.length} statistiques`}
                </p>
                <div className="button-row">
                  <button
                    type="button"
                    className="button small"
                    aria-pressed={editing}
                    onClick={() => setEditing(!editing)}
                  >
                    {editing ? "Terminer" : "Modifier la grille"}
                  </button>
                  <button
                    type="button"
                    className="button small"
                    onClick={() => leave(onOpenCatalogue)}
                  >
                    Catalogue
                  </button>
                </div>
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
            {editing ? (
              <GridEditor
                key={grid.position.id}
                grid={grid}
                visible={visible}
                collapse={shownCollapse}
                onChanged={async () => setGrid(await getGrid(grid.position.id))}
              />
            ) : (
              visible.length > 0 && <GridTable statistics={visible} collapse={shownCollapse} />
            )}
            {all.length === 0 && !editing && (
              <p className="empty">
                Cette grille est vide. Utilisez « Modifier la grille » pour y ajouter des
                statistiques.
              </p>
            )}
            {all.length > 0 && visible.length === 0 && (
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
