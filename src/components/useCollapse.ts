import { useMemo, useState } from "react";
import type { GridStatistic } from "../types";

export interface Collapse {
  isLevelOpen: (s: GridStatistic) => boolean;
  isCategoryOpen: (s: GridStatistic) => boolean;
  toggleLevel: (s: GridStatistic) => void;
  toggleCategory: (s: GridStatistic) => void;
  /** Déplie tout ce qui cache ces statistiques. */
  reveal: (statistics: GridStatistic[]) => void;
}

const levelKey = (s: GridStatistic) => `${s.importanceId}`;
const categoryKey = (s: GridStatistic) => `${s.importanceId}/${s.categoryId}`;

/**
 * Niveaux d'importance et catégories repliés par l'utilisateur.
 * Avec `closeHiddenLevels`, les niveaux « masqués par défaut » sont repliés au départ (FJ-04).
 */
export function useCollapse({ closeHiddenLevels = false } = {}): Collapse {
  // Seuls les écarts à l'état de départ sont gardés : ils restent valables d'un poste à l'autre.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());

  return useMemo(() => {
    const isLevelOpen = (s: GridStatistic) =>
      toggled.has(levelKey(s)) === (closeHiddenLevels && s.importanceHidden);
    const isCategoryOpen = (s: GridStatistic) => !toggled.has(categoryKey(s));
    const flip = (keys: Iterable<string>) =>
      setToggled((current) => {
        const next = new Set(current);
        for (const key of new Set(keys)) if (!next.delete(key)) next.add(key);
        return next;
      });
    return {
      isLevelOpen,
      isCategoryOpen,
      toggleLevel: (s) => flip([levelKey(s)]),
      toggleCategory: (s) => flip([categoryKey(s)]),
      reveal: (statistics) =>
        flip([
          ...statistics.filter((s) => !isLevelOpen(s)).map(levelKey),
          ...statistics.filter((s) => !isCategoryOpen(s)).map(categoryKey),
        ]),
    };
  }, [toggled, closeHiddenLevels]);
}
