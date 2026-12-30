import { expect, test } from "vitest";
import { age, convert, formatComputed, formatDate, parseDate, parseNumber, valueError } from "./values";

test("lit les nombres à la française comme à l'anglaise", () => {
  expect(parseNumber("0,5")).toBe(0.5);
  expect(parseNumber("0.5")).toBe(0.5);
  expect(parseNumber("1\u202f800")).toBe(1800);
  expect(parseNumber("45 %")).toBe(45);
  expect(parseNumber("  ")).toBeNull();
  expect(parseNumber("0")).toBe(0);
  for (const text of ["abc", "1,2,3", "-", ","]) expect(parseNumber(text)).toBeNaN();
});

test("T-03 : refuse les pourcentages hors limites et les valeurs négatives", () => {
  expect(valueError("120", "percent")).toBe("Un pourcentage va de 0 à 100.");
  expect(valueError("-1", "volume")).toBe("La valeur ne peut pas être négative.");
  expect(valueError("abc", "volume")).toBe("Entrez un nombre.");
  for (const text of ["", "0", "100"]) expect(valueError(text, "percent")).toBeNull();
  expect(valueError("120", "volume")).toBeNull();
});

test("T-14 : 10 buts en 1 800 minutes font 0,50 par 90, puis 1,00 en 900 minutes", () => {
  const shown = (minutes: number) =>
    formatComputed(convert(10, "total", "per90", minutes)!.value, "per90");
  expect(shown(1800)).toBe("0,50");
  expect(shown(900)).toBe("1,00");
});

test("RG-03 : convertit dans l'autre sens et laisse les autres valeurs intactes", () => {
  expect(convert(0.5, "per90", "total", 1800)).toEqual({ value: 10, computed: true });
  expect(convert(0.5, "per90", "per90", 1800)).toEqual({ value: 0.5, computed: false });
  expect(convert(45, "percent", "total", null)).toEqual({ value: 45, computed: false });
});

test("RG-08 : aucune conversion sans minutes jouées", () => {
  expect(convert(10, "total", "per90", null)).toBeNull();
  expect(convert(10, "total", "per90", 0)).toBeNull();
  expect(convert(10, "total", "total", null)).toEqual({ value: 10, computed: false });
});

test("calcule l'âge à une date donnée", () => {
  expect(age("2004-02-29", new Date(2026, 1, 28))).toBe(21);
  expect(age("2004-02-29", new Date(2026, 2, 1))).toBe(22);
});

test("lit une date française, quelle que soit la langue du système", () => {
  expect(parseDate("29/02/2004")).toBe("2004-02-29");
  expect(parseDate("5.2.2004")).toBe("2004-02-05");
  expect(parseDate(" ")).toBeNull();
  expect(parseDate("hier")).toBe("hier");
  expect(formatDate("2004-02-29")).toBe("29/02/2004");
});
