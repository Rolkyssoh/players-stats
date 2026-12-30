import { useState, type FormEvent } from "react";
import { savePositionComment } from "../api";
import { AppError } from "../api/error";
import type { Position } from "../types";
import { useLeave, useUnsaved } from "./Unsaved";

interface Props {
  position: Position;
  onSaved: (comment: string | null) => void;
}

/** Commentaire du poste, modifiable sur place (GR-04, GG-03). */
export function PositionComment({ position, onSaved }: Props) {
  const saved = position.comment ?? "";
  const [text, setText] = useState<string | null>(null); // null : lecture
  const [error, setError] = useState<string | null>(null);
  const leave = useLeave();
  useUnsaved(text !== null && text.trim() !== saved);

  function close() {
    setText(null);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      onSaved(await savePositionComment(position.id, text ?? ""));
      close();
    } catch (e) {
      setError(AppError.from(e).message);
    }
  }

  if (text !== null) {
    return (
      <form className="comment" onSubmit={submit}>
        <h2 id="comment-title">Commentaire</h2>
        <textarea
          autoFocus
          rows={16}
          aria-labelledby="comment-title"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <button type="button" className="button small" onClick={() => leave(close)}>
            Annuler
          </button>
          <button type="submit" className="button small primary">
            Enregistrer
          </button>
        </div>
      </form>
    );
  }

  return (
    <section className="comment" aria-label="Commentaire du poste">
      <header>
        <h2>Commentaire</h2>
        <button type="button" className="button small" onClick={() => setText(saved)}>
          {saved ? "Modifier" : "Ajouter"}
        </button>
      </header>
      {saved ? (
        saved.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)
      ) : (
        <p>Aucun commentaire pour ce poste.</p>
      )}
    </section>
  );
}
