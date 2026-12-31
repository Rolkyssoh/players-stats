import { useCallback, useEffect, useState } from "react";
import {
  deleteImportProfile,
  deleteSource,
  listImportProfiles,
  listSources,
  saveSource,
} from "../../api";
import { AppError } from "../../api/error";
import { ConfirmDialog } from "../Dialog";
import { NameDialog } from "../FormDialog";
import { TabHeader } from "./TabHeader";
import type { ImportProfile, Source } from "../../types";
import { formatNumber } from "../../values";

/** Sources des valeurs (SO-01) et formats d'import retenus (IV-03). */
export function SourcesTab() {
  const [sources, setSources] = useState<Source[]>([]);
  const [profiles, setProfiles] = useState<ImportProfile[]>([]);
  const [editing, setEditing] = useState<Source | "new" | null>(null);
  const [deleting, setDeleting] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      Promise.all([listSources(), listImportProfiles()])
        .then(([sources, profiles]) => {
          setSources(sources);
          setProfiles(profiles);
        })
        .catch((e) => setError(AppError.from(e).message)),
    [],
  );
  useEffect(() => void load(), [load]);

  async function remove(action: () => Promise<void>) {
    setDeleting(null);
    try {
      await action();
      setError(null);
    } catch (e) {
      setError(AppError.from(e).message);
    }
    await load();
  }

  return (
    <>
      <TabHeader
        description="D’où viennent les valeurs des joueurs."
        actionLabel="Nouvelle source"
        onAction={() => setEditing("new")}
      />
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
                  {!s.builtIn && s.valueCount === 0 && !profiles.some((p) => p.sourceId === s.id) && (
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
      {profiles.length > 0 && (
        <section className="profiles">
          <h2>Formats d’import retenus</h2>
          <p className="field-hint">
            Un fichier ayant les mêmes colonnes est associé tout seul. Oublier un format ne change pas
            les valeurs déjà importées.
          </p>
          <table className="list-table static">
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Format</th>
                <th scope="col">Colonnes associées</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id}>
                  <td className="name">{sources.find((s) => s.id === p.sourceId)?.name}</td>
                  <td>{p.name}</td>
                  <td>{p.columnCount}</td>
                  <td>
                    <button
                      type="button"
                      className="button small"
                      onClick={() => remove(() => deleteImportProfile(p.id))}
                    >
                      Oublier
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {editing && (
        <NameDialog
          title={editing === "new" ? "Nouvelle source" : "Renommer la source"}
          submitLabel={editing === "new" ? "Créer la source" : "Renommer"}
          initial={editing === "new" ? "" : editing.name}
          onCancel={() => setEditing(null)}
          onSubmit={async (name) => {
            await saveSource(editing === "new" ? null : editing.id, name);
            setEditing(null);
            await load();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Supprimer la source ${deleting.name} ?`}
          message="Aucune valeur ne l’utilise."
          confirmLabel="Supprimer la source"
          onCancel={() => setDeleting(null)}
          onConfirm={() => remove(() => deleteSource(deleting.id))}
        />
      )}
    </>
  );
}
