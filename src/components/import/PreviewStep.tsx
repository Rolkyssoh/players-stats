import { useState, type ReactNode } from "react";
import type { Basis, ImportPreview, Replaced, ValueKey } from "../../types";
import { formatNumber } from "../../values";

const BASIS: Record<Basis, string> = { per90: "par 90", total: "en total", percent: "%" };
const FIRST = 20;

export const valueKey = ({ line, statisticId }: ValueKey) => `${line}:${statisticId}`;

const count = (n: number, one: string, many: string) => `${formatNumber(n)} ${n > 1 ? many : one}`;

interface Props {
  preview: ImportPreview;
  /** Réponse à la question sur les pourcentages ; `null` tant qu'elle n'est pas donnée. */
  hundredfold: boolean | null;
  accepted: Set<string>;
  busy: boolean;
  onHundredfold: (answer: boolean) => void;
  onAccepted: (accepted: Set<string>) => void;
}

/** Étape 4 : ce que l'import va changer, avant toute écriture (IV-05, IV-06). */
export function PreviewStep(props: Props) {
  const { preview, hundredfold, accepted, busy, onHundredfold, onAccepted } = props;
  const manual = preview.replaced.filter((r) => r.manual);
  const automatic = preview.replaced.filter((r) => !r.manual);
  const replacedCount = automatic.length + manual.filter((r) => accepted.has(valueKey(r))).length;

  function toggle(key: string) {
    const next = new Set(accepted);
    if (!next.delete(key)) next.add(key);
    onAccepted(next);
  }

  return (
    <>
      {preview.fractionColumns.length > 0 && (
        <div className="question" role="radiogroup" aria-labelledby="fractions-title">
          <h2 id="fractions-title">Ces pourcentages sont-ils écrits entre 0 et 1 ?</h2>
          <p>
            {preview.fractionColumns.join(" ; ")} : toutes les valeurs sont comprises entre 0 et 1.
          </p>
          <label>
            <input
              type="radio"
              name="fractions"
              disabled={busy}
              checked={hundredfold === true}
              onChange={() => onHundredfold(true)}
            />
            Oui, les multiplier par 100 : 0,45 devient 45 %
          </label>
          <label>
            <input
              type="radio"
              name="fractions"
              disabled={busy}
              checked={hundredfold === false}
              onChange={() => onHundredfold(false)}
            />
            Non, les garder : 0,45 reste 0,45 %
          </label>
        </div>
      )}

      <ul className="import-summary">
        <li>{count(preview.newPlayers.length, "joueur créé", "joueurs créés")}</li>
        <li>{count(preview.newPeriods, "période créée", "périodes créées")}</li>
        <li>{count(preview.addedValues, "valeur ajoutée", "valeurs ajoutées")}</li>
        <li>{count(replacedCount, "valeur remplacée", "valeurs remplacées")}</li>
        <li>{count(preview.unchangedValues, "valeur identique", "valeurs identiques")}</li>
        {preview.ignoredLines > 0 && (
          <li>{count(preview.ignoredLines, "ligne ignorée", "lignes ignorées")}</li>
        )}
      </ul>

      {preview.rejected.length > 0 && (
        <Section
          title={count(preview.rejected.length, "élément rejeté", "éléments rejetés")}
          hint="Ils ne seront pas importés. Le reste du fichier peut l’être."
          columns={["Ligne", "Colonne", "Contenu", "Raison"]}
          rows={preview.rejected.map((r, i) => (
            <tr key={i}>
              <td>{r.line}</td>
              <td>{r.column ?? "Toute la ligne"}</td>
              <td>{r.value}</td>
              <td>{r.reason}</td>
            </tr>
          ))}
        />
      )}

      {manual.length > 0 && (
        <Section
          title={count(manual.length, "valeur saisie à la main", "valeurs saisies à la main")}
          hint="Elles sont gardées, sauf si vous cochez celles à remplacer."
          action={
            <button
              type="button"
              className="button small"
              onClick={() =>
                onAccepted(
                  accepted.size === manual.length ? new Set() : new Set(manual.map(valueKey)),
                )
              }
            >
              {accepted.size === manual.length ? "Tout décocher" : "Tout cocher"}
            </button>
          }
          columns={["Remplacer", "Joueur", "Statistique", "Valeur gardée", "Valeur du fichier"]}
          rows={manual.map((r) => (
            <tr key={valueKey(r)}>
              <td>
                <input
                  type="checkbox"
                  aria-label={`Remplacer, ${r.player}, ${r.statistic}`}
                  checked={accepted.has(valueKey(r))}
                  onChange={() => toggle(valueKey(r))}
                />
              </td>
              <ReplacedCells r={r} />
            </tr>
          ))}
        />
      )}

      {automatic.length > 0 && (
        <Section
          title={count(automatic.length, "valeur importée remplacée", "valeurs importées remplacées")}
          columns={["Joueur", "Statistique", "Ancienne valeur", "Nouvelle valeur"]}
          rows={automatic.map((r) => (
            <tr key={valueKey(r)}>
              <ReplacedCells r={r} />
            </tr>
          ))}
        />
      )}

      {preview.minutesChanged.length > 0 && (
        <Section
          title={count(preview.minutesChanged.length, "temps de jeu modifié", "temps de jeu modifiés")}
          hint="Les valeurs calculées de ces périodes changeront aussi."
          columns={["Joueur", "Période", "Anciennes minutes", "Nouvelles minutes"]}
          rows={preview.minutesChanged.map((m, i) => (
            <tr key={i}>
              <td className="name">{m.player}</td>
              <td>{m.period}</td>
              <td>{formatNumber(m.old)}</td>
              <td>{formatNumber(m.new)}</td>
            </tr>
          ))}
        />
      )}

      {preview.newPlayers.length > 0 && (
        <Section
          title={count(preview.newPlayers.length, "nouveau joueur", "nouveaux joueurs")}
          columns={["Nom"]}
          rows={preview.newPlayers.map((name, i) => (
            <tr key={i}>
              <td className="name">{name}</td>
            </tr>
          ))}
        />
      )}
    </>
  );
}

function ReplacedCells({ r }: { r: Replaced }) {
  return (
    <>
      <td>
        <span className="name">{r.player}</span>
        <small className="source-note">{r.period}</small>
      </td>
      <td>{r.statistic}</td>
      <td>
        {formatNumber(r.oldValue)} {BASIS[r.oldBasis]}
        <small className="source-note">{r.oldSource}</small>
      </td>
      <td>
        {formatNumber(r.newValue)} {BASIS[r.newBasis]}
      </td>
    </>
  );
}

interface SectionProps {
  title: string;
  hint?: string;
  action?: ReactNode;
  columns: string[];
  rows: ReactNode[];
}

function Section({ title, hint, action, columns, rows }: SectionProps) {
  const [all, setAll] = useState(false);
  return (
    <section className="import-section">
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {hint && <p className="field-hint">{hint}</p>}
      <table className="list-table static">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{all ? rows : rows.slice(0, FIRST)}</tbody>
      </table>
      {!all && rows.length > FIRST && (
        <button type="button" className="button small" onClick={() => setAll(true)}>
          Tout afficher ({rows.length})
        </button>
      )}
    </section>
  );
}
