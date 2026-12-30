import { useState, type FormEvent } from "react";
import { savePlayer } from "../api";
import { AppError } from "../api/error";
import type { Foot, Player, Position } from "../types";
import { formatDate, parseDate } from "../values";
import { Dialog } from "./Dialog";
import { Field } from "./Field";

interface Props {
  /** Absent pour créer un joueur. */
  player?: Player;
  positions: Position[];
  onSaved: (id: number) => void;
  onCancel: () => void;
}

export function PlayerForm({ player, positions, onSaved, onCancel }: Props) {
  const [name, setName] = useState(player?.name ?? "");
  const [positionId, setPositionId] = useState(player?.positionId ?? 0);
  const [club, setClub] = useState(player?.club ?? "");
  const [birthDate, setBirthDate] = useState(player?.birthDate ? formatDate(player.birthDate) : "");
  const [foot, setFoot] = useState<Foot | "">(player?.foot ?? "");
  const [error, setError] = useState<AppError | null>(null);
  const errorOn = (field: string) => (error?.field === field ? error.message : null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      onSaved(
        await savePlayer({
          id: player?.id ?? null,
          name,
          positionId,
          club: club || null,
          birthDate: parseDate(birthDate),
          foot: foot || null,
        }),
      );
    } catch (e) {
      setError(AppError.from(e));
    }
  }

  return (
    <Dialog title={player ? "Modifier l’identité" : "Nouveau joueur"} onClose={onCancel}>
      <form onSubmit={submit} className="stack" noValidate>
        <Field label="Nom" error={errorOn("name")}>
          {(a) => <input {...a} autoFocus value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Poste" error={errorOn("positionId")}>
          {(a) => (
            <select
              {...a}
              value={positionId}
              onChange={(e) => setPositionId(Number(e.target.value))}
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
        </Field>
        <Field label="Club (facultatif)">
          {(a) => <input {...a} value={club} onChange={(e) => setClub(e.target.value)} />}
        </Field>
        <Field
          label="Date de naissance (facultatif)"
          error={errorOn("birthDate")}
          hint="JJ/MM/AAAA"
        >
          {(a) => (
            <input
              {...a}
              inputMode="numeric"
              autoComplete="off"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          )}
        </Field>
        <Field label="Pied fort (facultatif)">
          {(a) => (
            <select {...a} value={foot} onChange={(e) => setFoot(e.target.value as Foot | "")}>
              <option value="">Non renseigné</option>
              <option value="right">Droit</option>
              <option value="left">Gauche</option>
              <option value="both">Les deux</option>
            </select>
          )}
        </Field>
        {error && !error.field && (
          <p className="error" role="alert">
            {error.message}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="button primary">
            {player ? "Enregistrer" : "Créer la fiche"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
