import { useEffect, useState } from "react";
import {
  applyImport,
  chooseImportFile,
  listPlayers,
  listPositions,
  listSources,
  listStatistics,
  previewImport,
  readImportFile,
} from "../api";
import { AppError } from "../api/error";
import { ColumnsStep } from "../components/import/ColumnsStep";
import { FileStep } from "../components/import/FileStep";
import { isDecided, PlayersStep } from "../components/import/PlayersStep";
import { PreviewStep, valueKey } from "../components/import/PreviewStep";
import { useLeave, useUnsaved } from "../components/Unsaved";
import type {
  ColumnMapping,
  Decision,
  ImportFile,
  ImportPreview,
  ImportRequest,
  ImportResult,
  PlayerSummary,
  Position,
  Source,
  Statistic,
} from "../types";
import { formatNumber } from "../values";

const STEPS = ["Fichier", "Colonnes", "Joueurs", "Aperçu"];

interface Lists {
  sources: Source[];
  statistics: Statistic[];
  players: PlayerSummary[];
  positions: Position[];
}

/** Assistant d'import en quatre étapes. Rien n'est écrit avant « Importer ». */
export function ImportPage({ onClose }: { onClose: () => void }) {
  const [lists, setLists] = useState<Lists | null>(null);
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<ImportFile | null>(null);
  const [sourceId, setSourceId] = useState(0);
  const [season, setSeason] = useState("");
  const [competition, setCompetition] = useState("");
  const [columns, setColumns] = useState<ColumnMapping[]>([]);
  const [remember, setRemember] = useState(true);
  const [hundredfold, setHundredfold] = useState<boolean | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const leave = useLeave();
  useUnsaved(file !== null && result === null);

  useEffect(() => {
    Promise.all([listSources(), listStatistics(), listPlayers(), listPositions()])
      .then(([sources, statistics, players, positions]) =>
        setLists({ sources, statistics, players, positions }),
      )
      .catch((e) => setError(AppError.from(e)));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(AppError.from(e));
    } finally {
      setBusy(false);
    }
  }

  function open(next: ImportFile) {
    setFile(next);
    setColumns(next.columns);
    // Un format reconnu vient d'une source connue ; une autre reste possible.
    if (next.profile) setSourceId(next.profile.sourceId);
    forgetPlayers();
  }

  /** Les décisions dépendent du fichier, de la source et des colonnes. */
  function forgetPlayers() {
    setDecisions({});
    setAccepted(new Set());
    setHundredfold(null);
    setPreview(null);
  }

  function request(answer = hundredfold): ImportRequest {
    const fractions = preview?.fractionColumns ?? [];
    return {
      sourceId,
      season,
      competition,
      columns,
      fractions: answer === null ? {} : Object.fromEntries(fractions.map((h) => [h, answer])),
      decisions,
      accepted: (preview?.replaced ?? [])
        .filter((r) => accepted.has(valueKey(r)))
        .map(({ line, statisticId }) => ({ line, statisticId })),
      rememberColumns: remember,
    };
  }

  const pending =
    preview?.identities.filter((i) => !isDecided(decisions[i.key] ?? i.decision)).length ?? 0;
  const ready = [
    file !== null && sourceId !== 0,
    true,
    pending === 0,
    preview !== null && (preview.fractionColumns.length === 0 || hundredfold !== null),
  ][step];

  const next = () =>
    run(async () => {
      if (step > 0) setPreview(await previewImport(request()));
      setStep(step + 1);
    });

  const answerFractions = (answer: boolean) =>
    run(async () => {
      setHundredfold(answer);
      setPreview(await previewImport(request(answer)));
    });

  if (result) {
    return (
      <main className="page">
        <div className="empty">
          <h1>Import terminé</h1>
          <p role="status">
            Joueurs créés : {formatNumber(result.newPlayers)}. Périodes créées :{" "}
            {formatNumber(result.newPeriods)}. Valeurs ajoutées : {formatNumber(result.addedValues)}.
            Valeurs remplacées : {formatNumber(result.replacedValues)}.
          </p>
          <p>Pour revenir en arrière, une copie d’avant l’import est gardée dans Paramètres.</p>
          <button type="button" className="button primary" onClick={onClose}>
            Voir les joueurs
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <h1>Importer des valeurs</h1>
          <ol className="steps">
            {STEPS.map((name, i) => (
              <li key={name} aria-current={i === step ? "step" : undefined}>
                {i + 1}. {name}
              </li>
            ))}
          </ol>
        </div>
        <div className="button-row">
          <button type="button" className="button" onClick={() => leave(onClose)}>
            Annuler
          </button>
          {step > 0 && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setStep(step - 1);
              }}
            >
              Retour
            </button>
          )}
          {file && step < 3 && (
            <button
              type="button"
              className="button primary"
              disabled={busy || !ready}
              onClick={next}
            >
              Continuer
            </button>
          )}
          {step === 3 && (
            <button
              type="button"
              className="button primary"
              disabled={busy || !ready}
              onClick={() => run(async () => setResult(await applyImport(request())))}
            >
              Importer
            </button>
          )}
        </div>
      </header>
      {error && error.field !== "season" && (
        <p className="error" role="alert">
          {error.message}
        </p>
      )}
      {lists && (
        <div className="import-step">
          {step === 0 && (
            <FileStep
              file={file}
              sources={lists.sources}
              sourceId={sourceId}
              busy={busy}
              onChoose={() =>
                run(async () => {
                  const chosen = await chooseImportFile();
                  if (chosen) open(chosen);
                })
              }
              onReread={(options) => run(async () => open(await readImportFile(options)))}
              onSource={(id) => {
                setSourceId(id);
                forgetPlayers();
              }}
            />
          )}
          {step === 1 && file && (
            <ColumnsStep
              file={file}
              statistics={lists.statistics}
              columns={columns}
              season={season}
              competition={competition}
              remember={remember}
              error={error}
              onColumns={(c) => {
                setColumns(c);
                forgetPlayers();
              }}
              onSeason={(value) => {
                setSeason(value);
                setAccepted(new Set()); // d'autres périodes, donc d'autres valeurs
              }}
              onCompetition={(value) => {
                setCompetition(value);
                setAccepted(new Set());
              }}
              onRemember={setRemember}
            />
          )}
          {step === 2 && preview && (
            <PlayersStep
              identities={preview.identities}
              decisions={decisions}
              players={lists.players}
              positions={lists.positions}
              onDecisions={setDecisions}
            />
          )}
          {step === 3 && preview && (
            <PreviewStep
              preview={preview}
              hundredfold={hundredfold}
              accepted={accepted}
              busy={busy}
              onHundredfold={answerFractions}
              onAccepted={setAccepted}
            />
          )}
        </div>
      )}
    </main>
  );
}
