import type { Basis } from "./types";

export type Display = "per90" | "total";

/** Nombre saisi à la française ou à l'anglaise. `null` si vide, `NaN` si illisible. */
export function parseNumber(text: string): number | null {
  const compact = text.replace(/\s/g, "").replace(/%$/, "").replace(",", ".");
  if (compact === "") return null;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(compact) ? Number(compact) : NaN;
}

export const toInputText = (value: number) => String(value).replace(".", ",");

/** Message d'erreur d'une valeur saisie, ou `null` si elle est valide (FJ-05). */
export function valueError(text: string, kind: "volume" | "percent"): string | null {
  const value = parseNumber(text);
  if (value === null) return null;
  if (Number.isNaN(value)) return "Entrez un nombre.";
  if (kind === "percent" && (value < 0 || value > 100)) return "Un pourcentage va de 0 à 100.";
  if (value < 0) return "La valeur ne peut pas être négative.";
  return null;
}

/**
 * Convertit une valeur vers l'affichage demandé (RG-03).
 * `null` si la conversion est impossible, faute de minutes jouées (RG-08).
 */
export function convert(
  value: number,
  basis: Basis,
  display: Display,
  minutes: number | null,
): { value: number; computed: boolean } | null {
  if (basis === "percent" || basis === display) return { value, computed: false };
  if (!minutes) return null;
  return {
    value: display === "per90" ? (value * 90) / minutes : (value * minutes) / 90,
    computed: true,
  };
}

const typed = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 });
const per90 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const total = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const formatNumber = (value: number) => typed.format(value);
export const formatComputed = (value: number, display: Display) =>
  (display === "per90" ? per90 : total).format(value);

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/** `JJ/MM/AAAA` vers `AAAA-MM-JJ`. Un texte illisible est rendu tel quel : Rust le refuse. */
export function parseDate(text: string): string | null {
  const trimmed = text.trim();
  const parts = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(trimmed);
  if (!parts) return trimmed || null;
  const [, day, month, year] = parts;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

export function age(iso: string, today = new Date()): number {
  const [year, month, day] = iso.split("-").map(Number);
  const passed =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (passed ? 0 : 1);
}
