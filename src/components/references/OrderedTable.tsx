import { useState, type ReactNode } from "react";
import { FormDialog } from "../FormDialog";
import { ConfirmDialog } from "../Dialog";
import { Field } from "../Field";

export interface OrderedItem {
  id: number;
  name: string;
  /** Nombre d'utilisations : au-dessus de zéro, un remplacement est exigé. */
  usage: number;
}

interface Props<T extends OrderedItem> {
  items: T[];
  columns: string[];
  cells: (item: T) => ReactNode;
  /** « la catégorie », « le niveau ». */
  noun: string;
  /** Phrase du choix de remplacement, selon le nombre d'utilisations. */
  usageText: (item: T) => string;
  onOrder: (ids: number[]) => void;
  onEdit: (item: T) => void;
  /** Rejette avec une `AppError` si la suppression est refusée. */
  onDelete: (item: T, replacement: number | null) => Promise<void>;
}

/** Liste ordonnée avec modification et suppression (CA-01 à CA-04, IM-01 à IM-04). */
export function OrderedTable<T extends OrderedItem>(props: Props<T>) {
  const { items, columns, cells, noun, usageText, onOrder, onEdit, onDelete } = props;
  const [deleting, setDeleting] = useState<T | null>(null);
  const [replacement, setReplacement] = useState(0);

  function move(index: number, step: -1 | 1) {
    const ids = items.map((i) => i.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    onOrder(ids);
  }

  return (
    <>
      <table className="list-table static">
        <thead>
          <tr>
            <th scope="col">Ordre</th>
            <th scope="col">Nom</th>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id}>
              <td>
                <div className="button-row tight">
                  <button
                    type="button"
                    className="button small icon"
                    aria-label={`Monter, ${item.name}`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">
                      <path d="M2 6.5l3-3 3 3" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="button small icon"
                    aria-label={`Descendre, ${item.name}`}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">
                      <path d="M2 3.5l3 3 3-3" />
                    </svg>
                  </button>
                </div>
              </td>
              <td className="name">{item.name}</td>
              {cells(item)}
              <td>
                <div className="button-row tight">
                  <button
                    type="button"
                    className="button small"
                    aria-label={`Modifier, ${item.name}`}
                    onClick={() => onEdit(item)}
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    className="button small"
                    aria-label={`Supprimer, ${item.name}`}
                    onClick={() => {
                      setReplacement(0);
                      setDeleting(item);
                    }}
                  >
                    Supprimer
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {deleting && deleting.usage === 0 && (
        <ConfirmDialog
          title={`Supprimer ${noun} ${deleting.name} ?`}
          message="Rien ne l’utilise."
          confirmLabel="Supprimer"
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            setDeleting(null);
            await onDelete(deleting, null);
          }}
        />
      )}
      {deleting && deleting.usage > 0 && (
        <FormDialog
          title={`Supprimer ${noun} ${deleting.name} ?`}
          submitLabel="Remplacer et supprimer"
          fields={["replacement"]}
          onCancel={() => setDeleting(null)}
          onSubmit={async () => {
            await onDelete(deleting, replacement || null);
            setDeleting(null);
          }}
        >
          {(errorOn) => (
            <>
              <p>{usageText(deleting)}</p>
              <Field label="Remplacer par" error={errorOn("replacement")}>
                {(a) => (
                  <select
                    {...a}
                    autoFocus
                    value={replacement}
                    onChange={(e) => setReplacement(Number(e.target.value))}
                  >
                    <option value={0} disabled>
                      Choisir
                    </option>
                    {items
                      .filter((i) => i.id !== deleting.id)
                      .map((i) => (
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
      )}
    </>
  );
}
