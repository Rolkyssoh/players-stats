import { useState } from "react";
import type { AppError } from "../../api/error";
import type { Basis, ColumnMapping, ImportFile, ImportTarget, Statistic } from "../../types";
import { Field } from "../Field";

const FIELDS: { target: ImportTarget; label: string }[] = [
  { target: "name", label: "Nom du joueur" },
  { target: "club", label: "Club" },
  { target: "birthDate", label: "Date de naissance" },
  { target: "season", label: "Saison" },
  { target: "competition", label: "Compétition" },
  { target: "minutes", label: "Minutes jouées" },
];

/** Valeur d'une liste : la donnée, ou `stat:12` pour une statistique. */
const choiceOf = (c: ColumnMapping | undefined) =>
  !c ? "" : c.target === "statistic" ? `stat:${c.statisticId}` : c.target;

interface Props {
  file: ImportFile;
  statistics: Statistic[];
  columns: ColumnMapping[];
  season: string;
  competition: string;
  remember: boolean;
  error: AppError | null;
  onColumns: (columns: ColumnMapping[]) => void;
  onSeason: (season: string) => void;
  onCompetition: (competition: string) => void;
  onRemember: (remember: boolean) => void;
}

/** Étape 2 : à quoi correspond chaque colonne (IV-02, IV-03). */
export function ColumnsStep(props: Props) {
  const { file, statistics, columns, season, competition, remember, error } = props;
  const [onlyMapped, setOnlyMapped] = useState(false);
  const byHeader = new Map(columns.map((c) => [c.header, c]));
  const used = new Set(columns.map(choiceOf));
  const has = (target: ImportTarget) => columns.some((c) => c.target === target);

  function change(header: string, choice: string) {
    const others = columns.filter((c) => c.header !== header);
    if (choice === "") return props.onColumns(others);
    if (!choice.startsWith("stat:")) {
      const target = choice as ImportTarget;
      return props.onColumns([...others, { header, target, statisticId: null, basis: null }]);
    }
    const statisticId = Number(choice.slice(5));
    const kind = statistics.find((s) => s.id === statisticId)?.kind;
    const basis: Basis =
      kind === "percent" ? "percent" : /90/.test(header) ? "per90" : "total";
    props.onColumns([...others, { header, target: "statistic", statisticId, basis }]);
  }

  const setBasis = (header: string, basis: Basis) =>
    props.onColumns(columns.map((c) => (c.header === header ? { ...c, basis } : c)));

  const rows = file.headers
    .map((header, index) => ({ header, index, mapping: byHeader.get(header) }))
    .filter((r) => !onlyMapped || r.mapping);

  return (
    <>
      <p>
        {file.profile
          ? "Format reconnu : les colonnes sont associées comme la dernière fois."
          : `${columns.length} colonnes sur ${file.headers.length} reconnues d’après leur nom. Vérifiez-les : c’est une proposition.`}
      </p>
      {(!has("season") || !has("competition")) && (
        <div className="import-options">
          {!has("season") && (
            <Field
              label="Saison de tout le fichier"
              hint="2026 ou 2025-2026"
              error={error?.field === "season" ? error.message : null}
            >
              {(a) => (
                <input {...a} value={season} onChange={(e) => props.onSeason(e.target.value)} />
              )}
            </Field>
          )}
          {!has("competition") && (
            <Field label="Compétition de tout le fichier" hint="Facultatif">
              {(a) => (
                <input
                  {...a}
                  value={competition}
                  onChange={(e) => props.onCompetition(e.target.value)}
                />
              )}
            </Field>
          )}
        </div>
      )}
      <div className="import-checks">
        <label>
          <input
            type="checkbox"
            checked={onlyMapped}
            onChange={(e) => setOnlyMapped(e.target.checked)}
          />
          Afficher seulement les colonnes associées
        </label>
        <label>
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => props.onRemember(e.target.checked)}
          />
          Retenir ces associations pour les prochains fichiers
        </label>
      </div>
      <table className="list-table static">
        <thead>
          <tr>
            <th scope="col">Colonne du fichier</th>
            <th scope="col">Exemples</th>
            <th scope="col">Correspond à</th>
            <th scope="col">Mode</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ header, index, mapping }) => {
            const choice = choiceOf(mapping);
            const examples = file.sample.map((row) => row[index]).filter(Boolean);
            const option = (value: string, label: string) => (
              <option key={value} value={value} disabled={value !== choice && used.has(value)}>
                {label}
              </option>
            );
            return (
              <tr key={header}>
                <td className="name">{header}</td>
                <td className="muted">{examples.slice(0, 3).join(" ; ")}</td>
                <td>
                  <select
                    className="column-choice"
                    aria-label={`Correspondance, ${header}`}
                    value={choice}
                    onChange={(e) => change(header, e.target.value)}
                  >
                    <option value="">Ignorer</option>
                    <optgroup label="Joueur et période">
                      {FIELDS.map((f) => option(f.target, f.label))}
                    </optgroup>
                    <optgroup label="Statistiques">
                      {statistics.map((s) => option(`stat:${s.id}`, s.name))}
                    </optgroup>
                  </select>
                </td>
                <td>
                  {mapping?.basis === "percent" && <span className="muted">%</span>}
                  {mapping?.basis && mapping.basis !== "percent" && (
                    <select
                      aria-label={`Mode, ${header}`}
                      value={mapping.basis}
                      onChange={(e) => setBasis(header, e.target.value as Basis)}
                    >
                      <option value="per90">Par 90</option>
                      <option value="total">Total</option>
                    </select>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
