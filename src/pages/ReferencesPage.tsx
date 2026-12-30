import { useCallback, useEffect, useState, type FormEvent } from "react";
import { deleteSource, listSources, saveSource } from "../api";
import { AppError } from "../api/error";
import { ConfirmDialog, Dialog } from "../components/Dialog";
import { Field } from "../components/Field";
import type { Source } from "../types";
import { formatNumber } from "../values";

/** Sources des valeurs (SO-01). Les catégories et les importances viendront s'y ajouter. */
export function ReferencesPage() {
  const [sources, setSources] = useState<Source[]>([]);
  const [editing, setEditing] = useState<Source | "new" | null>(null);
  const [deleting, setDeleting] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listSources()
        .then(setSources)
        .catch((e) => setError(AppError.from(e).message)),
    [],
  );
  useEffect(() => void load(), [load]);

  async function remove(source: Source) {
    setDeleting(null);
    try {
      await deleteSource(source.id);
      setError(null);
    } catch (e) {
      setError(AppError.from(e).message);
    }
    await load();
  }

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <h1>Sources</h1>
          <p>D’où viennent les valeurs des joueurs.</p>
        </div>
        <button type="button" className="button primary" onClick={() => setEditing("new")}>
          Nouvelle source
        </button>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <table className="list-table static">
        <thead>
          <tr>
            <th scope="col">Nom</th>
            <th scope="col">Valeurs enregistrées</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((s) => (
            <tr key={s.id}>
              <td className="name">{s.name}</td>
              <td>{formatNumber(s.valueCount)}</td>
              <td>
                <div className="button-row">
                  <button type="button" className="button small" onClick={() => setEditing(s)}>
                    Renommer
                  </button>
                  {!s.builtIn && s.valueCount === 0 && (
                    <button type="button" className="button small" onClick={() => setDeleting(s)}>
                      Supprimer
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && (
        <SourceForm
          source={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Supprimer la source ${deleting.name} ?`}
          message="Aucune valeur ne l’utilise."
          confirmLabel="Supprimer la source"
          onCancel={() => setDeleting(null)}
          onConfirm={() => remove(deleting)}
        />
      )}
    </main>
  );
}

interface SourceFormProps {
  source: Source | null;
  onSaved: () => void;
  onCancel: () => void;
}

function SourceForm({ source, onSaved, onCancel }: SourceFormProps) {
  const [name, setName] = useState(source?.name ?? "");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await saveSource(source?.id ?? null, name);
      onSaved();
    } catch (e) {
      setError(AppError.from(e).message);
    }
  }

  return (
    <Dialog title={source ? "Renommer la source" : "Nouvelle source"} onClose={onCancel}>
      <form onSubmit={submit} className="stack" noValidate>
        <Field label="Nom" error={error}>
          {(a) => <input {...a} autoFocus value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="button primary">
            {source ? "Renommer" : "Créer la source"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
