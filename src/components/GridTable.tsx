import type { GridStatistic } from "../types";
import { LevelTable } from "./LevelTable";
import type { Collapse } from "./useCollapse";

const KIND = { volume: "Volume", percent: "Pourcentage" };
const BEST = { higher: "Haute", lower: "Basse", neutral: "Neutre" };

interface Props {
  statistics: GridStatistic[];
  collapse?: Collapse;
}

export function GridTable({ statistics, collapse }: Props) {
  return (
    <LevelTable
      statistics={statistics}
      collapse={collapse}
      columns={[
        { title: "Type", width: 95 },
        { title: "Meilleure valeur", width: 70 },
        { title: "Radar", width: 48 },
      ]}
      cells={(s) => (
        <>
          <td>{KIND[s.kind]}</td>
          <td className={s.direction === "neutral" ? "muted" : undefined}>{BEST[s.direction]}</td>
          <td>{s.radarDefault && "Oui"}</td>
        </>
      )}
    />
  );
}
