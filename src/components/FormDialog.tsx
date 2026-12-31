import { useState, type FormEvent, type ReactNode } from "react";
import { AppError } from "../api/error";
import { Dialog } from "./Dialog";
import { Field } from "./Field";

interface Props {
  title: string;
  submitLabel: string;
  /** Rejette avec une `AppError` si la saisie est refusée. */
  onSubmit: () => Promise<void>;
  onCancel: () => void;
  /** `errorOn` donne le message d'erreur du champ demandé. */
  children: (errorOn: (field: string) => string | null) => ReactNode;
  /** Champs affichés : une erreur sur un autre champ apparaît en bas. */
  fields: string[];
}

/** Boîte de dialogue contenant un formulaire court, avec les erreurs de Rust sur les champs. */
export function FormDialog({ title, submitLabel, onSubmit, onCancel, children, fields }: Props) {
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit();
    } catch (e) {
      setError(AppError.from(e));
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onCancel}>
      <form onSubmit={submit} className="stack" noValidate>
        {children((field) => (error?.field === field ? error.message : null))}
        {error && !fields.includes(error.field ?? "") && (
          <p className="error" role="alert">
            {error.message}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="button primary" disabled={busy}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface NameProps {
  title: string;
  submitLabel: string;
  initial?: string;
  onSubmit: (name: string) => Promise<void>;
  onCancel: () => void;
}

/** Cas le plus simple : donner ou changer un nom. */
export function NameDialog({ title, submitLabel, initial = "", onSubmit, onCancel }: NameProps) {
  const [name, setName] = useState(initial);
  return (
    <FormDialog
      title={title}
      submitLabel={submitLabel}
      fields={["name"]}
      onSubmit={() => onSubmit(name)}
      onCancel={onCancel}
    >
      {(errorOn) => (
        <Field label="Nom" error={errorOn("name")}>
          {(a) => <input {...a} autoFocus value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
      )}
    </FormDialog>
  );
}
