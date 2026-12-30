import { Fragment, type ReactNode } from "react";
import type { GridStatistic } from "../types";
import type { Collapse } from "./useCollapse";

/** Regroupe des lignes déjà triées par Rust, sans changer leur ordre. */
function groupBy<T>(rows: T[], key: (row: T) => number): T[][] {
  const groups = new Map<number, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return [...groups.values()];
}

interface FoldProps {
  open: boolean;
  /** Absent quand le repli est suspendu : le titre s'affiche alors sans bouton. */
  onToggle?: () => void;
  children: ReactNode;
}

function Fold({ open, onToggle, children }: FoldProps) {
  if (!onToggle) return <span className="fold">{children}</span>;
  return (
    <button type="button" className="fold" aria-expanded={open} onClick={onToggle}>
      <svg className="chevron" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
        <path d="M2 3.5l3 3 3-3" />
      </svg>
      {children}
    </button>
  );
}

interface Props {
  statistics: GridStatistic[];
  /** Colonnes placées après le nom de la statistique. Une largeur évite qu'elles bougent au repli. */
  columns: { title: ReactNode; width?: number }[];
  cells: (statistic: GridStatistic) => ReactNode;
  /** Sans cette option, tout est déplié. */
  collapse?: Collapse;
}

/** Statistiques groupées par importance, puis par catégorie (GR-02). Chaque groupe se replie. */
export function LevelTable({ statistics, columns, cells, collapse }: Props) {
  return (
    <table className="level-table">
      <thead>
        <tr>
          <th scope="col">Catégorie</th>
          <th scope="col">Statistique</th>
          {columns.map(({ title, width }, i) => (
            <th key={i} scope="col" style={{ width }}>
              {title}
            </th>
          ))}
        </tr>
      </thead>
      {groupBy(statistics, (s) => s.importanceId).map((level) => {
        const [first] = level;
        const levelOpen = !collapse || collapse.isLevelOpen(first);
        return (
          <tbody
            key={first.importanceId}
            style={{ "--level": first.importanceColor } as React.CSSProperties}
          >
            <tr className="level">
              <th scope="rowgroup" colSpan={columns.length + 2}>
                <Fold open={levelOpen} onToggle={collapse && (() => collapse.toggleLevel(first))}>
                  {first.importance} <span className="level-count">{level.length}</span>
                </Fold>
              </th>
            </tr>
            {levelOpen &&
              groupBy(level, (s) => s.categoryId).map((category) => {
                const [head] = category;
                const open = !collapse || collapse.isCategoryOpen(head);
                const title = (
                  <th scope="rowgroup" rowSpan={open ? category.length : 1} className="category">
                    <Fold open={open} onToggle={collapse && (() => collapse.toggleCategory(head))}>
                      {head.category}
                    </Fold>
                  </th>
                );
                if (!open) {
                  return (
                    <tr key={head.categoryId} className="category-start">
                      {title}
                      <td className="name muted" colSpan={columns.length + 1}>
                        {category.length} {category.length > 1 ? "statistiques" : "statistique"}
                      </td>
                    </tr>
                  );
                }
                return (
                  <Fragment key={head.categoryId}>
                    {category.map((s) => (
                      <tr key={s.id} className={s === head ? "category-start" : undefined}>
                        {s === head && title}
                        <td className="name" id={`stat-${s.id}`}>
                          {s.name}
                        </td>
                        {cells(s)}
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
          </tbody>
        );
      })}
    </table>
  );
}
