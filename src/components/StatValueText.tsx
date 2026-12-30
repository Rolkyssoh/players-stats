import type { StatValue } from "../types";
import { convert, formatComputed, formatNumber, type Display } from "../values";

interface Props {
  entry: StatValue | undefined;
  display: Display;
  minutes: number | null;
}

/** Valeur par 90 minutes ou en total ; une valeur convertie est signalée (FJ-11). */
export function StatValueText({ entry, display, minutes }: Props) {
  if (!entry) return <span className="muted">Non renseigné</span>;
  if (entry.basis === "percent") return `${formatNumber(entry.value)}\u00a0%`;
  const shown = convert(entry.value, entry.basis, display, minutes);
  if (!shown) {
    return (
      <>
        {formatNumber(entry.value)}{" "}
        <small>{entry.basis === "total" ? "en total" : "par 90"}, minutes manquantes</small>
      </>
    );
  }
  if (!shown.computed) return formatNumber(shown.value);
  return (
    <span className="computed">
      {formatComputed(shown.value, display)} <small>calculé</small>
    </span>
  );
}
