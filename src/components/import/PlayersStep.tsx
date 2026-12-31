import { useState } from "react";
import type { Decision, Identity, PlayerSummary, Position } from "../../types";
import { formatDate } from "../../values";

/** Une création sans poste n'est pas encore une décision. */
export const isDecided = (decision: Decision | null | undefined): decision is Decision =>
  Boolean(decision) && !(decision!.action === "create" && decision!.positionId === 0);

interface Props {
  identities: Identity[];
  decisions: Record<string, Decision>;
  players: PlayerSummary[];
  positions: Position[];
  onDecisions: (decisions: Record<string, Decision>) => void;
}

/** Étape 3 : à qui correspond chaque joueur du fichier (IV-04). */
export function PlayersStep({ identities, decisions, players, positions, onDecisions }: Props) {
  const [bulkPosition, setBulkPosition] = useState(0);
  const decisionOf = (i: Identity) => decisions[i.key] ?? i.decision;
  const matched = identities.filter((i) => i.status === "matched");
  const uncertain = identities.filter((i) => i.status !== "matched");
  const pending = uncertain.filter((i) => !isDecided(decisionOf(i)));
  // Un joueur ressemblant existe peut-être déjà : il ne se crée pas en lot.
  const unknown = pending.filter((i) => i.status === "unknown");

  const decideAll = (list: Identity[], decision: Decision) =>
    onDecisions({ ...decisions, ...Object.fromEntries(list.map((i) => [i.key, decision])) });

  const row = (identity: Identity) => (
    <PlayerRow
      key={identity.key}
      identity={identity}
      decision={decisionOf(identity)}
      players={players}
      positions={positions}
      onDecide={(decision) => onDecisions({ ...decisions, [identity.key]: decision })}
    />
  );
  const head = (
    <thead>
      <tr>
        <th scope="col">Dans le fichier</th>
        <th scope="col">Dans l’application</th>
        <th scope="col">Poste</th>
      </tr>
    </thead>
  );

  return (
    <>
      <p role="status">
        {matched.length} {matched.length > 1 ? "joueurs reconnus" : "joueur reconnu"}
        {pending.length > 0
          ? `, ${pending.length} à associer.`
          : ". Tous les joueurs sont associés."}
      </p>
      {unknown.length > 0 && (
        <div className="import-bulk">
          <label>
            Créer {unknown.length > 1 ? `les ${unknown.length} joueurs inconnus` : "le joueur inconnu"} au poste
            <select value={bulkPosition} onChange={(e) => setBulkPosition(Number(e.target.value))}>
              <option value={0} disabled>
                Choisir un poste
              </option>
              {positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button"
            disabled={!bulkPosition}
            onClick={() => decideAll(unknown, { action: "create", positionId: bulkPosition })}
          >
            Créer
          </button>
        </div>
      )}
      {pending.length > 0 && (
        <button
          type="button"
          className="button small"
          onClick={() => decideAll(pending, { action: "ignore" })}
        >
          Ignorer les {pending.length} restants
        </button>
      )}
      {uncertain.length > 0 && (
        <table className="list-table static">
          {head}
          <tbody>{uncertain.map(row)}</tbody>
        </table>
      )}
      {matched.length > 0 && (
        <details className="matched">
          <summary>Joueurs reconnus ({matched.length})</summary>
          <table className="list-table static">
            {head}
            <tbody>{matched.map(row)}</tbody>
          </table>
        </details>
      )}
    </>
  );
}

interface RowProps {
  identity: Identity;
  decision: Decision | null;
  players: PlayerSummary[];
  positions: Position[];
  onDecide: (decision: Decision) => void;
}

function PlayerRow({ identity, decision, players, positions, onDecide }: RowProps) {
  // La liste complète n'est affichée qu'à la demande : elle peut être très longue.
  const [showAll, setShowAll] = useState(false);
  const chosenId = decision?.action === "existing" ? decision.playerId : null;
  const proposed = players.filter((p) => identity.candidates.includes(p.id) || p.id === chosenId);
  const others = showAll ? players.filter((p) => !proposed.includes(p)) : [];
  const label = (p: PlayerSummary) =>
    `${p.name} (${[p.position, p.club].filter(Boolean).join(", ")})`;

  function choose(value: string) {
    if (value === "all") return setShowAll(true);
    if (value === "create") return onDecide({ action: "create", positionId: 0 });
    if (value === "ignore") return onDecide({ action: "ignore" });
    onDecide({ action: "existing", playerId: Number(value) });
  }

  return (
    <tr>
      <td>
        <span className="name">{identity.name}</span>
        <small className="source-note">
          {[
            identity.club,
            identity.birthDate && formatDate(identity.birthDate),
            `${identity.lines.length > 1 ? "lignes" : "ligne"} ${identity.lines.slice(0, 4).join(", ")}`,
          ]
            .filter(Boolean)
            .join(", ")}
        </small>
      </td>
      <td>
        <select
          className="column-choice"
          aria-label={`Joueur, ${identity.name}`}
          value={chosenId ?? decision?.action ?? ""}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="" disabled>
            {proposed.length > 0 ? "À confirmer" : "À choisir"}
          </option>
          <option value="create">Créer un joueur</option>
          <option value="ignore">Ignorer</option>
          {proposed.length > 0 && (
            <optgroup label="Joueurs ressemblants">
              {proposed.map((p) => (
                <option key={p.id} value={p.id}>
                  {label(p)}
                </option>
              ))}
            </optgroup>
          )}
          {showAll ? (
            <optgroup label="Autres joueurs">
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {label(p)}
                </option>
              ))}
            </optgroup>
          ) : (
            players.length > proposed.length && <option value="all">Voir tous les joueurs…</option>
          )}
        </select>
      </td>
      <td>
        {decision?.action === "create" && (
          <select
            aria-label={`Poste, ${identity.name}`}
            value={decision.positionId}
            onChange={(e) =>
              onDecide({ action: "create", positionId: Number(e.target.value) })
            }
          >
            <option value={0} disabled>
              Choisir un poste
            </option>
            {positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </td>
    </tr>
  );
}
