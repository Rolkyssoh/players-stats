import type { Category, Direction, Kind, StatisticInput } from "../../types";
import { Field } from "../Field";

export const KIND: Record<Kind, string> = { volume: "Volume", percent: "Pourcentage" };
export const BEST: Record<Direction, string> = { higher: "Haute", lower: "Basse", neutral: "Neutre" };

export const EMPTY_STATISTIC: StatisticInput = {
  id: null,
  name: "",
  categoryId: 0,
  kind: "volume",
  direction: "higher",
};
export const STATISTIC_FIELDS = ["name", "categoryId", "kind"];

interface Props {
  value: StatisticInput;
  categories: Category[];
  /** Le type est figé dès qu'une valeur existe (GG-08). */
  kindLocked?: boolean;
  errorOn: (field: string) => string | null;
  onChange: (value: StatisticInput) => void;
}

/** Champs d'une statistique du catalogue (GG-05, GG-08). */
export function StatisticFields({ value, categories, kindLocked, errorOn, onChange }: Props) {
  return (
    <>
      <Field label="Nom" error={errorOn("name")}>
        {(a) => (
          <input
            {...a}
            autoFocus
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        )}
      </Field>
      <Field label="Catégorie" error={errorOn("categoryId")}>
        {(a) => (
          <select
            {...a}
            value={value.categoryId}
            onChange={(e) => onChange({ ...value, categoryId: Number(e.target.value) })}
          >
            <option value={0} disabled>
              Choisir une catégorie
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field
        label="Type"
        error={errorOn("kind")}
        hint={kindLocked ? "Figé : des valeurs sont déjà enregistrées." : undefined}
      >
        {(a) => (
          <select
            {...a}
            disabled={kindLocked}
            value={value.kind}
            onChange={(e) => onChange({ ...value, kind: e.target.value as Kind })}
          >
            <option value="volume">Volume, par 90 minutes ou en total</option>
            <option value="percent">Pourcentage</option>
          </select>
        )}
      </Field>
      <Field label="Meilleure valeur">
        {(a) => (
          <select
            {...a}
            value={value.direction}
            onChange={(e) => onChange({ ...value, direction: e.target.value as Direction })}
          >
            <option value="higher">La plus haute</option>
            <option value="lower">La plus basse</option>
            <option value="neutral">Neutre : ne départage pas les joueurs</option>
          </select>
        )}
      </Field>
    </>
  );
}
