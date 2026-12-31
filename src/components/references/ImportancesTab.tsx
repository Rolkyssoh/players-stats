import { useState } from "react";
import { deleteImportance, listImportances, orderImportances, saveImportance } from "../../api";
import type { Importance, ImportanceInput } from "../../types";
import { Field } from "../Field";
import { FormDialog } from "../FormDialog";
import { OrderedTable } from "./OrderedTable";
import { TabHeader } from "./TabHeader";
import { useList } from "./useList";

/** Couleurs lisibles sur les deux thèmes. Le nom évite de dépendre de la couleur seule. */
const COLORS = [
  { value: "#1F7A4D", name: "Vert" },
  { value: "#B87A00", name: "Ocre" },
  { value: "#6F7A76", name: "Gris" },
  { value: "#2A5CAA", name: "Bleu" },
  { value: "#B23A48", name: "Rouge" },
  { value: "#7A4FA3", name: "Violet" },
  { value: "#0F8389", name: "Sarcelle" },
  { value: "#B5487E", name: "Rose" },
];

/** Niveaux d'importance (IM-01 à IM-04). */
export function ImportancesTab() {
  const { items, error, run, reload } = useList(listImportances);
  const [editing, setEditing] = useState<Importance | "new" | null>(null);

  return (
    <>
      <TabHeader
        description="Du plus important au moins important. Un niveau masqué reste replié sur les fiches."
        actionLabel="Nouveau niveau"
        onAction={() => setEditing("new")}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <OrderedTable
        items={items.map((i) => ({ ...i, usage: i.usageCount }))}
        columns={["Couleur", "Sur les fiches", "Utilisations"]}
        cells={(i) => (
          <>
            <td>
              <span className="swatch" style={{ "--level": i.color } as React.CSSProperties} />
              {COLORS.find((c) => c.value === i.color.toUpperCase())?.name ?? i.color}
            </td>
            <td>{i.hidden ? "Masqué au départ" : "Visible"}</td>
            <td>{i.usageCount}</td>
          </>
        )}
        noun="le niveau"
        usageText={(i) =>
          i.usage > 1
            ? `Il est utilisé ${i.usage} fois dans les grilles. Ces statistiques prendront un autre niveau.`
            : "Une statistique l’utilise dans une grille. Elle prendra un autre niveau."
        }
        onOrder={(ids) => run(() => orderImportances(ids))}
        onEdit={setEditing}
        onDelete={async (i, replacement) => {
          if (i.usage === 0) return run(() => deleteImportance(i.id, null));
          await deleteImportance(i.id, replacement);
          await reload();
        }}
      />
      {editing && (
        <ImportanceForm
          importance={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      )}
    </>
  );
}

interface FormProps {
  importance: Importance | null;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}

function ImportanceForm({ importance, onSaved, onCancel }: FormProps) {
  const [value, setValue] = useState<ImportanceInput>({
    id: importance?.id ?? null,
    name: importance?.name ?? "",
    color: importance?.color ?? COLORS[3].value,
    hidden: importance?.hidden ?? false,
  });
  const known = COLORS.some((c) => c.value === value.color.toUpperCase());

  return (
    <FormDialog
      title={importance ? "Modifier le niveau" : "Nouveau niveau"}
      submitLabel={importance ? "Enregistrer" : "Créer le niveau"}
      fields={["name", "color"]}
      onCancel={onCancel}
      onSubmit={async () => {
        await saveImportance(value);
        await onSaved();
      }}
    >
      {(errorOn) => (
        <>
          <Field label="Nom" error={errorOn("name")}>
            {(a) => (
              <input
                {...a}
                autoFocus
                value={value.name}
                onChange={(e) => setValue({ ...value, name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Couleur" error={errorOn("color")}>
            {(a) => (
              <div className="color-field">
                <span
                  className="swatch"
                  style={{ "--level": value.color } as React.CSSProperties}
                />
                <select
                  {...a}
                  value={known ? value.color.toUpperCase() : value.color}
                  onChange={(e) => setValue({ ...value, color: e.target.value })}
                >
                  {!known && <option value={value.color}>{value.color}</option>}
                  {COLORS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={value.hidden}
              onChange={(e) => setValue({ ...value, hidden: e.target.checked })}
            />
            Masqué au départ sur les fiches et les comparaisons
          </label>
        </>
      )}
    </FormDialog>
  );
}
