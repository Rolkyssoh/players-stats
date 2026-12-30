import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { saveObservation } from "../api";
import { AppError } from "../api/error";
import type { Basis, Grid, GridStatistic, Observation, Source, StatValue } from "../types";
import { parseNumber, toInputText, valueError } from "../values";
import { Field } from "./Field";
import { LevelTable } from "./LevelTable";
import { useUnsaved } from "./Unsaved";
import type { Collapse } from "./useCollapse";

interface Props {
  playerId: number;
  grid: Grid;
  /** Absente pour créer une période. */
  observation?: Observation;
  sources: Source[];
  collapse: Collapse;
  onSaved: (id: number) => void;
  onCancel: () => void;
}

/** Ce que l'utilisateur a changé sur une ligne ; le reste vient de la valeur enregistrée. */
interface Edit {
  text?: string;
  basis?: Basis;
  sourceId?: number;
}

function mainBasis(values: StatValue[]): "per90" | "total" {
  const count = (basis: Basis) => values.filter((v) => v.basis === basis).length;
  return count("total") > count("per90") ? "total" : "per90";
}

/** Entrée et les flèches passent d'une valeur à l'autre, sans traverser les listes. */
function moveBetweenValues(e: KeyboardEvent<HTMLFormElement>) {
  const input = e.target as HTMLElement;
  if (!input.matches(".value-input")) return;
  const step = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (step === 0) return;
  e.preventDefault();
  const inputs = [...e.currentTarget.querySelectorAll<HTMLInputElement>(".value-input")];
  const next = inputs[inputs.indexOf(input as HTMLInputElement) + step];
  next?.focus();
  next?.select();
}

export function ObservationEditor(props: Props) {
  const { playerId, grid, observation, sources, collapse, onSaved, onCancel } = props;
  const saved = useMemo(
    () => new Map(observation?.values.map((v) => [v.statisticId, v])),
    [observation],
  );
  const initialMinutes = observation?.minutes?.toString() ?? "";

  const [season, setSeason] = useState(observation?.season ?? "");
  const [competition, setCompetition] = useState(observation?.competition ?? "");
  const [minutes, setMinutes] = useState(initialMinutes);
  const [basis, setBasis] = useState(() => mainBasis(observation?.values ?? []));
  const [sourceId, setSourceId] = useState(() => sources.find((s) => s.builtIn)?.id ?? 0);
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** État affiché d'une ligne : modification, sinon valeur enregistrée, sinon choix de la période. */
  function row(s: GridStatistic) {
    const edit = edits[s.id] ?? {};
    const before = saved.get(s.id);
    const text = edit.text ?? (before ? toInputText(before.value) : "");
    const value = parseNumber(text);
    const rowBasis: Basis =
      s.kind === "percent" ? "percent" : (edit.basis ?? before?.basis ?? basis);
    // Un chiffre retapé n'est plus celui de la source d'origine (RG-09).
    const kept = before && before.value === value ? before.sourceId : sourceId;
    const rowSource = edit.sourceId ?? kept;
    const changed = before
      ? value !== before.value || rowBasis !== before.basis || rowSource !== before.sourceId
      : value !== null;
    return { text, value, basis: rowBasis, sourceId: rowSource, changed };
  }

  const dirty =
    season !== (observation?.season ?? "") ||
    competition !== (observation?.competition ?? "") ||
    minutes !== initialMinutes ||
    grid.statistics.some((s) => row(s).changed);
  useUnsaved(dirty && !saving);

  function edit(id: number, change: Edit) {
    setEdits((all) => ({ ...all, [id]: { ...all[id], ...change } }));
    clearError(`value:${id}`);
  }

  function clearError(field: string) {
    setErrors(({ [field]: _, ...others }) => others);
  }

  function check(s: GridStatistic) {
    const error = valueError(row(s).text, s.kind);
    if (error) setErrors((all) => ({ ...all, [`value:${s.id}`]: error }));
  }

  function showErrors(found: Record<string, string>) {
    setErrors(found);
    // Un champ refusé ne doit pas rester dans un groupe replié.
    collapse.reveal(grid.statistics.filter((s) => found[`value:${s.id}`]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found: Record<string, string> = {};
    const parsedMinutes = parseNumber(minutes);
    if (parsedMinutes !== null && !(Number.isInteger(parsedMinutes) && parsedMinutes >= 0)) {
      found.minutes = "Indiquez un nombre entier de minutes.";
    }
    for (const s of grid.statistics) {
      const error = valueError(row(s).text, s.kind);
      if (error) found[`value:${s.id}`] = error;
    }
    if (Object.keys(found).length > 0) return showErrors(found);

    setSaving(true);
    setFailure(null);
    try {
      onSaved(
        await saveObservation({
          id: observation?.id ?? null,
          playerId,
          season,
          competition,
          minutes: parsedMinutes,
          values: grid.statistics
            .map((s) => ({ statisticId: s.id, ...row(s) }))
            .filter((r) => r.changed)
            .map(({ statisticId, value, basis, sourceId }) => ({
              statisticId,
              value,
              basis,
              sourceId,
            })),
        }),
      );
    } catch (e) {
      const error = AppError.from(e);
      if (error.field) showErrors({ [error.field]: error.message });
      else setFailure(error.message);
      setSaving(false);
    }
  }

  const sourceOptions = sources.map((s) => (
    <option key={s.id} value={s.id}>
      {s.name}
    </option>
  ));
  const errorCount = Object.keys(errors).length;

  return (
    <form className="editor" onSubmit={submit} onKeyDown={moveBetweenValues} noValidate>
      <header className="page-header">
        <div className="page-heading">
          <h2>{observation ? "Modifier la période" : "Nouvelle période"}</h2>
        </div>
        <div className="filters">
          {errorCount > 0 && (
            <p className="field-error" role="alert">
              {errorCount > 1 ? `${errorCount} champs à corriger` : "1 champ à corriger"}
            </p>
          )}
          <button type="button" className="button" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            Enregistrer
          </button>
        </div>
      </header>
      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}
      <div className="period-fields">
        <Field label="Saison" error={errors.season} hint="2026 ou 2025-2026">
          {(a) => (
            <input
              {...a}
              autoFocus={!observation}
              value={season}
              onChange={(e) => {
                setSeason(e.target.value);
                clearError("season");
              }}
            />
          )}
        </Field>
        <Field label="Compétition">
          {(a) => (
            <input
              {...a}
              value={competition}
              onChange={(e) => {
                setCompetition(e.target.value);
                clearError("season");
              }}
            />
          )}
        </Field>
        <Field
          label="Minutes jouées"
          error={errors.minutes}
          hint="Pour convertir les totaux"
        >
          {(a) => (
            <input
              {...a}
              inputMode="numeric"
              value={minutes}
              onChange={(e) => {
                setMinutes(e.target.value);
                clearError("minutes");
              }}
            />
          )}
        </Field>
      </div>
      <div className="entry-defaults">
        <fieldset className="switch">
          <legend>Je saisis les volumes</legend>
          {(["per90", "total"] as const).map((b) => (
            <label key={b}>
              <input type="radio" name="basis" checked={basis === b} onChange={() => setBasis(b)} />
              <span>{b === "per90" ? "Par 90 min" : "En total"}</span>
            </label>
          ))}
        </fieldset>
        <Field label="Source des valeurs saisies">
          {(a) => (
            <select {...a} value={sourceId} onChange={(e) => setSourceId(Number(e.target.value))}>
              {sourceOptions}
            </select>
          )}
        </Field>
        <p className="field-hint">
          Ces choix s’appliquent aux nouvelles valeurs et se changent ligne par ligne. La touche
          Entrée passe à la valeur suivante.
        </p>
      </div>
      <LevelTable
        statistics={grid.statistics}
        columns={[{ title: "Valeur" }, { title: "Mode" }, { title: "Source" }]}
        collapse={collapse}
        cells={(s) => {
          const { text, basis, sourceId } = row(s);
          const error = errors[`value:${s.id}`];
          return (
            <>
              <td className="value-cell">
                <input
                  className="value-input"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-labelledby={`stat-${s.id}`}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `error-${s.id}` : undefined}
                  value={text}
                  onChange={(e) => edit(s.id, { text: e.target.value })}
                  onBlur={() => check(s)}
                />
                {error && (
                  <p id={`error-${s.id}`} className="field-error">
                    {error}
                  </p>
                )}
              </td>
              <td>
                {s.kind === "percent" ? (
                  <span className="muted">%</span>
                ) : (
                  <select
                    className="quiet"
                    aria-label={`Mode, ${s.name}`}
                    value={basis}
                    onChange={(e) => edit(s.id, { basis: e.target.value as Basis })}
                  >
                    <option value="per90">Par 90</option>
                    <option value="total">Total</option>
                  </select>
                )}
              </td>
              <td>
                <select
                  className="quiet"
                  aria-label={`Source, ${s.name}`}
                  value={sourceId}
                  onChange={(e) => edit(s.id, { sourceId: Number(e.target.value) })}
                >
                  {sourceOptions}
                </select>
              </td>
            </>
          );
        }}
      />
    </form>
  );
}
