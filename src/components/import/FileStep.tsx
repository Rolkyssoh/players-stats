import type { ImportFile, ReadOptions, Source } from "../../types";
import { formatNumber } from "../../values";
import { Field } from "../Field";

const DELIMITERS = [
  { value: ";", label: "Point-virgule" },
  { value: ",", label: "Virgule" },
  { value: "\t", label: "Tabulation" },
  { value: "|", label: "Barre verticale" },
];

interface Props {
  file: ImportFile | null;
  sources: Source[];
  sourceId: number;
  busy: boolean;
  onChoose: () => void;
  onReread: (options: ReadOptions) => void;
  onSource: (id: number) => void;
}

/** Étape 1 : le fichier, la façon de le lire et sa source (IV-01). */
export function FileStep({ file, sources, sourceId, busy, onChoose, onReread, onSource }: Props) {
  if (!file) {
    return (
      <div className="empty">
        <p>
          Choisissez un classeur Excel (.xlsx) ou un fichier CSV, avec une ligne d’en-têtes et une
          ligne par joueur. Rien n’est enregistré avant la dernière étape.
        </p>
        <button type="button" className="button primary" disabled={busy} onClick={onChoose}>
          Choisir un fichier
        </button>
      </div>
    );
  }

  const { sheet, delimiter, encoding, decimal } = file;
  const reread = (change: Partial<ReadOptions>) =>
    onReread({ sheet, delimiter, encoding, decimal, ...change });

  return (
    <>
      <div className="import-file">
        <p>
          <strong>{file.fileName}</strong>
          <br />
          {formatNumber(file.rowCount)} {file.rowCount > 1 ? "lignes" : "ligne"},{" "}
          {file.headers.length} colonnes
        </p>
        <button type="button" className="button small" disabled={busy} onClick={onChoose}>
          Changer de fichier
        </button>
      </div>
      <div className="import-options">
        <Field label="Source des valeurs">
          {(a) => (
            <select {...a} value={sourceId} onChange={(e) => onSource(Number(e.target.value))}>
              <option value={0} disabled>
                Choisir une source
              </option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {file.sheets.length > 1 && (
          <Field label="Feuille">
            {(a) => (
              <select
                {...a}
                disabled={busy}
                value={sheet ?? ""}
                onChange={(e) => reread({ sheet: e.target.value })}
              >
                {file.sheets.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
          </Field>
        )}
        {delimiter !== null && (
          <Field label="Séparateur">
            {(a) => (
              <select
                {...a}
                disabled={busy}
                value={delimiter}
                onChange={(e) => reread({ delimiter: e.target.value })}
              >
                {DELIMITERS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        {encoding !== null && (
          <Field label="Encodage">
            {(a) => (
              <select
                {...a}
                disabled={busy}
                value={encoding}
                onChange={(e) => reread({ encoding: e.target.value as ReadOptions["encoding"] })}
              >
                <option value="utf8">UTF-8</option>
                <option value="windows1252">Windows (Europe de l’Ouest)</option>
                <option value="utf16">UTF-16</option>
              </select>
            )}
          </Field>
        )}
        <Field label="Décimales">
          {(a) => (
            <select
              {...a}
              disabled={busy}
              value={decimal}
              onChange={(e) => reread({ decimal: e.target.value as ReadOptions["decimal"] })}
            >
              <option value="auto">Virgule ou point</option>
              <option value="comma">Virgule seulement</option>
              <option value="point">Point seulement</option>
            </select>
          )}
        </Field>
      </div>
      <h2>Premières lignes</h2>
      <p className="field-hint">
        Si les accents ou les colonnes sont mal lus, changez la façon de lire le fichier ci-dessus.
      </p>
      <div className="sample" tabIndex={0} role="region" aria-label="Premières lignes du fichier">
        <table className="list-table static">
          <thead>
            <tr>
              {file.headers.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {file.sample.map((row, i) => (
              <tr key={i}>
                {row.map((cell, n) => (
                  <td key={n}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
