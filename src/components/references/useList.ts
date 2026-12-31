import { useCallback, useEffect, useState } from "react";
import { AppError } from "../../api/error";

/** Liste chargée depuis Rust, rechargée après chaque changement réussi ou refusé. */
export function useList<T>(fetch: () => Promise<T[]>) {
  const [items, setItems] = useState<T[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setItems(await fetch());
      setError(null);
    } catch (e) {
      setError(AppError.from(e).message);
    }
  }, [fetch]);
  useEffect(() => void reload(), [reload]);

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      try {
        await action();
        await reload();
      } catch (e) {
        const { message } = AppError.from(e);
        await reload();
        setError(message);
      }
    },
    [reload],
  );
  return { items, error, run, reload };
}
