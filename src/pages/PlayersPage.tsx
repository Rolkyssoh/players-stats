import { useEffect, useMemo, useState } from "react";
import { listPlayers, listPositions } from "../api";
import { AppError } from "../api/error";
import { PlayerForm } from "../components/PlayerForm";
import { nameKey } from "../text";
import type { PlayerSummary, Position } from "../types";

interface Props {
  onOpen: (id: number) => void;
  onImport: () => void;
}

export function PlayersPage({ onOpen, onImport }: Props) {
  const [players, setPlayers] = useState<PlayerSummary[] | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [search, setSearch] = useState("");
  const [positionId, setPositionId] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listPlayers(), listPositions()])
      .then(([players, positions]) => {
        setPlayers(players);
        setPositions(positions);
      })
      .catch((e) => setError(AppError.from(e).message));
  }, []);

  const visible = useMemo(() => {
    const key = nameKey(search);
    return (players ?? []).filter(
      (p) =>
        (!positionId || p.positionId === positionId) &&
        (nameKey(p.name).includes(key) || nameKey(p.club ?? "").includes(key)),
    );
  }, [players, search, positionId]);

  const actions = (
    <div className="button-row">
      <button type="button" className="button" onClick={onImport}>
        Importer des valeurs
      </button>
      <button type="button" className="button primary" onClick={() => setCreating(true)}>
        Nouveau joueur
      </button>
    </div>
  );

  return (
    <main className="page">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {players?.length === 0 && (
        <div className="empty">
          <h1>Joueurs</h1>
          <p>
            Aucun joueur pour l’instant. Créez une première fiche, ou importez un fichier Excel ou CSV.
          </p>
          {actions}
        </div>
      )}
      {players && players.length > 0 && (
        <>
          <header className="page-header">
            <div className="page-heading">
              <h1>Joueurs</h1>
              <p role="status">
                {visible.length === players.length
                  ? `${players.length} ${players.length > 1 ? "joueurs" : "joueur"}`
                  : `${visible.length} sur ${players.length} joueurs`}
              </p>
            </div>
            <div className="filters">
              <label>
                Nom ou club
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <label>
                Poste
                <select value={positionId} onChange={(e) => setPositionId(Number(e.target.value))}>
                  <option value={0}>Tous</option>
                  {positions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {actions}
            </div>
          </header>
          {visible.length > 0 ? (
            <table className="list-table">
              <thead>
                <tr>
                  <th scope="col">Nom</th>
                  <th scope="col">Poste</th>
                  <th scope="col">Club</th>
                  <th scope="col">Dernière saison</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id} onClick={() => onOpen(p.id)}>
                    <td>
                      <button type="button" className="row-link">
                        {p.name}
                      </button>
                    </td>
                    <td>{p.position}</td>
                    <td>{p.club}</td>
                    <td>{p.latestSeason ?? <span className="muted">Aucune</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">Aucun joueur ne correspond à cette recherche.</p>
          )}
        </>
      )}
      {creating && (
        <PlayerForm positions={positions} onSaved={onOpen} onCancel={() => setCreating(false)} />
      )}
    </main>
  );
}
