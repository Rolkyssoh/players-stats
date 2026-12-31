import { useState } from "react";
import { createPosition, deletePosition, renamePosition } from "../../api";
import { AppError } from "../../api/error";
import type { Position } from "../../types";
import { ConfirmDialog } from "../Dialog";
import { Field } from "../Field";
import { FormDialog, NameDialog } from "../FormDialog";
import { useLeave } from "../Unsaved";

interface Props {
  positions: Position[];
  /** Poste affiché ; absent s'il n'y en a aucun. */
  current: Position | undefined;
  /** Recharge les postes et affiche celui demandé, ou le premier. */
  onChanged: (selectId: number | null) => Promise<void>;
  onError: (message: string) => void;
}

/** Créer, renommer ou supprimer un poste (GG-01, GG-03, GG-04). */
export function PositionActions({ positions, current, onChanged, onError }: Props) {
  const [prompt, setPrompt] = useState<"create" | "rename" | "delete" | null>(null);
  const leave = useLeave();
  const open = (next: typeof prompt) => leave(() => setPrompt(next));
  const close = () => setPrompt(null);

  async function remove(position: Position) {
    close();
    try {
      await deletePosition(position.id);
      await onChanged(null);
    } catch (e) {
      onError(AppError.from(e).message);
    }
  }

  return (
    <div className="button-row position-actions">
      <button type="button" className="button small" onClick={() => open("create")}>
        Nouveau poste
      </button>
      {current && (
        <>
          <button type="button" className="button small" onClick={() => open("rename")}>
            Renommer
          </button>
          <button type="button" className="button small" onClick={() => open("delete")}>
            Supprimer
          </button>
        </>
      )}
      {prompt === "create" && (
        <CreateForm
          positions={positions}
          onCancel={close}
          onCreated={async (id) => {
            close();
            await onChanged(id);
          }}
        />
      )}
      {prompt === "rename" && current && (
        <NameDialog
          title="Renommer le poste"
          submitLabel="Renommer"
          initial={current.name}
          onCancel={close}
          onSubmit={async (name) => {
            await renamePosition(current.id, name);
            close();
            await onChanged(current.id);
          }}
        />
      )}
      {prompt === "delete" && current && (
        <ConfirmDialog
          title={`Supprimer le poste ${current.name} ?`}
          message="Sa grille et son commentaire seront effacés définitivement. Les statistiques restent dans le catalogue."
          confirmLabel="Supprimer le poste"
          onCancel={close}
          onConfirm={() => remove(current)}
        />
      )}
    </div>
  );
}

interface CreateProps {
  positions: Position[];
  onCreated: (id: number) => Promise<void>;
  onCancel: () => void;
}

function CreateForm({ positions, onCreated, onCancel }: CreateProps) {
  const [name, setName] = useState("");
  const [copyFrom, setCopyFrom] = useState(0);
  return (
    <FormDialog
      title="Nouveau poste"
      submitLabel="Créer le poste"
      fields={["name"]}
      onCancel={onCancel}
      onSubmit={async () => onCreated(await createPosition(name, copyFrom || null))}
    >
      {(errorOn) => (
        <>
          <Field label="Nom" error={errorOn("name")}>
            {(a) => (
              <input {...a} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            )}
          </Field>
          <Field label="Grille de départ">
            {(a) => (
              <select {...a} value={copyFrom} onChange={(e) => setCopyFrom(Number(e.target.value))}>
                <option value={0}>Vide</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    Copie de {p.name}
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
