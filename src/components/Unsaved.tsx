import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { closeWindow, interceptClose } from "../api/window";
import { ConfirmDialog } from "./Dialog";

interface Unsaved {
  setDirty: (dirty: boolean) => void;
  /** Exécute l'action, après confirmation si une saisie serait perdue. */
  leave: (action: () => void) => void;
}

const UnsavedContext = createContext<Unsaved | null>(null);

export function UnsavedProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (dirty) return interceptClose(() => setPending(() => closeWindow));
  }, [dirty]);

  const leave = useCallback(
    (action: () => void) => (dirty ? setPending(() => action) : action()),
    [dirty],
  );
  const value = useMemo(() => ({ setDirty, leave }), [leave]);

  return (
    <UnsavedContext.Provider value={value}>
      {children}
      {pending && (
        <ConfirmDialog
          title="Modifications non enregistrées"
          message="Si vous quittez maintenant, vos modifications seront perdues."
          confirmLabel="Quitter sans enregistrer"
          cancelLabel="Continuer la saisie"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            setPending(null);
            setDirty(false);
            pending();
          }}
        />
      )}
    </UnsavedContext.Provider>
  );
}

export function useLeave() {
  return useContext(UnsavedContext)!.leave;
}

/** Signale une saisie en cours tant que le composant est affiché. */
export function useUnsaved(dirty: boolean) {
  const { setDirty } = useContext(UnsavedContext)!;
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
}
