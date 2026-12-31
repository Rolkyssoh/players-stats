import { useCallback, useEffect, useState } from "react";
import { chooseBackup, exportBackup, getStorage, restoreBackup } from "../api";
import { AppError } from "../api/error";
import { ConfirmDialog } from "../components/Dialog";
import type { BackupSummary, ChosenBackup, Storage } from "../types";
import { formatNumber } from "../values";

function describe({ players, observations }: BackupSummary): string {
  const count = (n: number, one: string) => `${formatNumber(n)} ${n > 1 ? `${one}s` : one}`;
  return `${count(players, "joueur")}, ${count(observations, "période")}`;
}

/** `2026-12-30-234918` devient « 30/12/2026 à 23:49 ». */
function formatCopyDate(date: string): string {
  const [year, month, day, time] = date.split("-");
  return `${day}/${month}/${year} à ${time.slice(0, 2)}:${time.slice(2, 4)}`;
}

type Message = { kind: "success" | "error"; text: string };

/** Sauvegarde et restauration des données (DP-04). */
export function SettingsPage({ onRestored }: { onRestored: () => void }) {
  const [storage, setStorage] = useState<Storage | null>(null);
  const [candidate, setCandidate] = useState<ChosenBackup | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setStorage(await getStorage()), []);

  /** Une seule action à la fois ; toute erreur s'affiche au même endroit. */
  const run = useCallback(async (action: () => Promise<Message | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (e) {
      setMessage({ kind: "error", text: AppError.from(e).message });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run(async () => {
      await load();
      return null;
    });
  }, [run, load]);

  const save = () =>
    run(async () => {
      const path = await exportBackup();
      return path === null
        ? null
        : { kind: "success", text: `Sauvegarde enregistrée : ${path}` };
    });

  const choose = () =>
    run(async () => {
      setCandidate(await chooseBackup());
      return null;
    });

  const restore = ({ path, summary }: ChosenBackup) =>
    run(async () => {
      setCandidate(null);
      await restoreBackup(path);
      onRestored();
      await load();
      return { kind: "success", text: `Données restaurées : ${describe(summary)}.` };
    });

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <h1>Paramètres</h1>
          {storage?.summary && <p>Données actuelles : {describe(storage.summary)}.</p>}
        </div>
      </header>
      <div className="settings">
        {message && (
          <p className={message.kind} role={message.kind === "error" ? "alert" : "status"}>
            {message.text}
          </p>
        )}
        {storage && !storage.summary && (
          <p className="error" role="alert">
            Vos données actuelles sont illisibles. Restaurez une sauvegarde pour continuer ; le
            fichier abîmé sera mis de côté.
          </p>
        )}

        <section>
          <h2>Sauvegarder</h2>
          <p>
            Toutes vos données tiennent dans un seul fichier, sur cet ordinateur. Gardez-en une copie
            ailleurs, par exemple sur une clé USB.
          </p>
          <button
            type="button"
            className="button primary"
            disabled={busy || !storage?.summary}
            onClick={save}
          >
            Enregistrer une sauvegarde
          </button>
        </section>

        <section>
          <h2>Restaurer</h2>
          <p>
            Remplace toutes les données par celles d’une sauvegarde : joueurs, grilles, commentaires et
            sources. Une copie automatique est faite avant chaque restauration et chaque import ; les 10
            dernières de chaque sont gardées ici.
          </p>
          <button type="button" className="button" disabled={busy} onClick={choose}>
            Choisir une sauvegarde
          </button>
          {storage && storage.copies.length > 0 && (
            <table className="list-table static">
              <caption className="sr-only">Copies automatiques</caption>
              <thead>
                <tr>
                  <th scope="col">Copie automatique du</th>
                  <th scope="col">Faite avant</th>
                  <th scope="col">Contenu</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {storage.copies.map((copy) => (
                  <tr key={copy.path}>
                    <td className="name">{formatCopyDate(copy.date)}</td>
                    <td>{copy.reason === "import" ? "Un import" : "Une restauration"}</td>
                    <td>{describe(copy.summary)}</td>
                    <td>
                      <button
                        type="button"
                        className="button small"
                        disabled={busy}
                        onClick={() => setCandidate(copy)}
                      >
                        Restaurer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {storage && (
          <section>
            <h2>Emplacement des données</h2>
            <p className="path">{storage.path}</p>
            <p className="field-hint">Fiches joueurs, version {storage.version}</p>
          </section>
        )}
      </div>
      {candidate && (
        <ConfirmDialog
          title="Remplacer toutes les données ?"
          message={`La sauvegarde contient ${describe(candidate.summary)}. ${
            storage?.summary
              ? `Vos données actuelles (${describe(storage.summary)}) seront remplacées. Une copie restera disponible dans cet écran.`
              : "Le fichier actuel, illisible, sera mis de côté."
          }`}
          confirmLabel="Remplacer les données"
          onCancel={() => setCandidate(null)}
          onConfirm={() => restore(candidate)}
        />
      )}
    </main>
  );
}
