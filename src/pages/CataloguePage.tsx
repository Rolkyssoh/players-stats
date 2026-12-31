import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteStatistic,
  listCatalogue,
  listCategories,
  restoreStatistic,
  saveStatistic,
} from "../api";
import { AppError } from "../api/error";
import { ConfirmDialog } from "../components/Dialog";
import { FormDialog } from "../components/FormDialog";
import {
  BEST,
  EMPTY_STATISTIC,
  KIND,
  STATISTIC_FIELDS,
  StatisticFields,
} from "../components/grid/StatisticFields";
import { nameKey } from "../text";
import type { CatalogueStatistic, Category } from "../types";
import { formatNumber } from "../values";

/** Catalogue commun à toutes les grilles (GG-08, GG-09). */
export function CataloguePage({ onBack }: { onBack: () => void }) {
  const [statistics, setStatistics] = useState<CatalogueStatistic[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CatalogueStatistic | "new" | null>(null);
  const [deleting, setDeleting] = useState<CatalogueStatistic | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [statistics, categories] = await Promise.all([listCatalogue(), listCategories()]);
    setStatistics(statistics);
    setCategories(categories);
  }, []);
  useEffect(() => {
    load().catch((e) => setError(AppError.from(e).message));
  }, [load]);

  async function run(action: () => Promise<string>) {
    setNotice(null);
    setError(null);
    try {
      setNotice(await action());
      await load();
    } catch (e) {
      setError(AppError.from(e).message);
    }
  }

  const visible = useMemo(
    () => statistics.filter((s) => nameKey(s.name).includes(nameKey(search))),
    [statistics, search],
  );
  const active = visible.filter((s) => !s.archived);
  const archived = visible.filter((s) => s.archived);

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <button type="button" className="button small" onClick={onBack}>
            Retour à la grille
          </button>
          <h1>Catalogue des statistiques</h1>
          <p>Une modification s’applique à toutes les grilles.</p>
        </div>
        <div className="filters">
          <label>
            Rechercher
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button type="button" className="button primary" onClick={() => setEditing("new")}>
            Nouvelle statistique
          </button>
        </div>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
      <table className="list-table static">
        <thead>
          <tr>
            <th scope="col">Nom</th>
            <th scope="col">Catégorie</th>
            <th scope="col">Type</th>
            <th scope="col">Meilleure valeur</th>
            <th scope="col">Grilles</th>
            <th scope="col">Valeurs</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {active.map((s) => (
            <tr key={s.id}>
              <td className="name">{s.name}</td>
              <td>{s.category}</td>
              <td>{KIND[s.kind]}</td>
              <td>{BEST[s.direction]}</td>
              <td>{s.gridCount}</td>
              <td>{formatNumber(s.valueCount)}</td>
              <td>
                <div className="button-row tight">
                  <button
                    type="button"
                    className="button small"
                    aria-label={`Modifier, ${s.name}`}
                    onClick={() => setEditing(s)}
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    className="button small"
                    aria-label={`Supprimer, ${s.name}`}
                    onClick={() => setDeleting(s)}
                  >
                    Supprimer
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {archived.length > 0 && (
        <section className="profiles">
          <h2>Statistiques archivées</h2>
          <p className="field-hint">
            Elles n’apparaissent plus nulle part, mais leurs valeurs sont gardées. Restaurées, elles
            reviennent dans les mêmes grilles.
          </p>
          <table className="list-table static">
            <thead>
              <tr>
                <th scope="col">Nom</th>
                <th scope="col">Valeurs gardées</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {archived.map((s) => (
                <tr key={s.id}>
                  <td className="name">{s.name}</td>
                  <td>{formatNumber(s.valueCount)}</td>
                  <td>
                    <button
                      type="button"
                      className="button small"
                      aria-label={`Restaurer, ${s.name}`}
                      onClick={() =>
                        run(async () => {
                          await restoreStatistic(s.id);
                          return `« ${s.name} » est restaurée.`;
                        })
                      }
                    >
                      Restaurer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {editing && (
        <StatisticForm
          statistic={editing === "new" ? null : editing}
          categories={categories}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void run(async () => "Statistique enregistrée.");
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Supprimer « ${deleting.name} » ?`}
          message={
            deleting.valueCount > 0
              ? `${formatNumber(deleting.valueCount)} ${deleting.valueCount > 1 ? "valeurs existent" : "valeur existe"} : la statistique sera archivée. Elle disparaît des grilles, des fiches et des comparaisons, et vous pourrez la restaurer.`
              : `Aucune valeur n’est enregistrée : elle sera supprimée définitivement${deleting.gridCount > 0 ? `, y compris de ${deleting.gridCount} ${deleting.gridCount > 1 ? "grilles" : "grille"}` : ""}.`
          }
          confirmLabel={deleting.valueCount > 0 ? "Archiver" : "Supprimer"}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const { id, name } = deleting;
            setDeleting(null);
            return run(async () =>
              (await deleteStatistic(id))
                ? `« ${name} » est archivée, ses valeurs sont gardées.`
                : `« ${name} » est supprimée.`,
            );
          }}
        />
      )}
    </main>
  );
}

interface FormProps {
  statistic: CatalogueStatistic | null;
  categories: Category[];
  onSaved: () => void;
  onCancel: () => void;
}

function StatisticForm({ statistic, categories, onSaved, onCancel }: FormProps) {
  const [value, setValue] = useState(() => {
    if (!statistic) return EMPTY_STATISTIC;
    const { id, name, categoryId, kind, direction } = statistic;
    return { id, name, categoryId, kind, direction };
  });
  return (
    <FormDialog
      title={statistic ? "Modifier la statistique" : "Nouvelle statistique"}
      submitLabel={statistic ? "Enregistrer" : "Créer la statistique"}
      fields={STATISTIC_FIELDS}
      onCancel={onCancel}
      onSubmit={async () => {
        await saveStatistic(value);
        onSaved();
      }}
    >
      {(errorOn) => (
        <StatisticFields
          value={value}
          categories={categories}
          kindLocked={(statistic?.valueCount ?? 0) > 0}
          errorOn={errorOn}
          onChange={setValue}
        />
      )}
    </FormDialog>
  );
}
