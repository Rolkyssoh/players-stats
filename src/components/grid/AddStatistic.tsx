import { useState } from "react";
import { saveStatistic, setGridStatistic } from "../../api";
import type { CatalogueStatistic, Category, Grid, Importance } from "../../types";
import { Field } from "../Field";
import { FormDialog } from "../FormDialog";
import { EMPTY_STATISTIC, STATISTIC_FIELDS, StatisticFields } from "./StatisticFields";

interface Props {
  grid: Grid;
  catalogue: CatalogueStatistic[];
  categories: Category[];
  importances: Importance[];
  onAdded: (name: string) => Promise<void>;
  onCancel: () => void;
}

/** Ajoute à la grille une statistique du catalogue, ou une nouvelle (GG-05). */
export function AddStatistic(props: Props) {
  const { grid, catalogue, categories, importances, onAdded, onCancel } = props;
  const present = new Set(grid.statistics.map((s) => s.id));
  const available = catalogue.filter((s) => !s.archived && !present.has(s.id));
  // 0 : créer une nouvelle statistique.
  const [chosenId, setChosenId] = useState(available[0]?.id ?? 0);
  const [importanceId, setImportanceId] = useState(importances[0]?.id ?? 0);
  const [created, setCreated] = useState(EMPTY_STATISTIC);

  async function submit() {
    let id = chosenId;
    if (id === 0) {
      id = await saveStatistic(created);
      // Si l'ajout échoue ensuite, un nouvel essai modifie celle-ci au lieu d'en créer une autre.
      setCreated({ ...created, id });
    }
    await setGridStatistic(grid.position.id, id, importanceId, false);
    await onAdded(catalogue.find((s) => s.id === chosenId)?.name ?? created.name);
  }

  return (
    <FormDialog
      title={`Ajouter à la grille ${grid.position.name}`}
      submitLabel="Ajouter"
      fields={chosenId === 0 ? STATISTIC_FIELDS : []}
      onSubmit={submit}
      onCancel={onCancel}
    >
      {(errorOn) => (
        <>
          <Field
            label="Statistique"
            hint={
              available.length === 0
                ? "Toutes les statistiques du catalogue sont déjà dans cette grille."
                : undefined
            }
          >
            {(a) => (
              <select {...a} value={chosenId} onChange={(e) => setChosenId(Number(e.target.value))}>
                <option value={0}>Nouvelle statistique</option>
                {available.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {chosenId === 0 && (
            <StatisticFields
              value={created}
              categories={categories}
              errorOn={errorOn}
              onChange={setCreated}
            />
          )}
          <Field label="Importance pour ce poste">
            {(a) => (
              <select
                {...a}
                value={importanceId}
                onChange={(e) => setImportanceId(Number(e.target.value))}
              >
                {importances.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </>
      )}
    </FormDialog>
  );
}
