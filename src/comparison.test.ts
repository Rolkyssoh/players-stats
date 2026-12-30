import { expect, test } from "vitest";
import { best, comparable, mixesSources, radarAxes, radarScores, warnings, type Contender } from "./comparison";
import type { GridStatistic, StatValue } from "./types";

const stat = (id: number, name: string, more: Partial<GridStatistic> = {}): GridStatistic => ({
  id,
  name,
  kind: "volume",
  direction: "higher",
  categoryId: 1,
  category: "Finition",
  importanceId: 1,
  importance: "Primordiale",
  importanceColor: "#1F7A4D",
  importanceHidden: false,
  radarDefault: true,
  ...more,
});
const goals = stat(1, "Buts");
const fouls = stat(2, "Fautes", { direction: "lower" });
const passes = stat(3, "Passes tentées", { direction: "neutral" });

const contender = (name: string, minutes: number | null, values: [number, number, StatValue["basis"], number?][]): Contender => ({
  player: { id: name.length, name, positionId: 1, position: "Buteur", club: null, birthDate: null, foot: null, observations: [] },
  observation: {
    id: 1,
    season: "2026",
    competition: "",
    minutes,
    values: values.map(([statisticId, value, basis, sourceId = 1]) => ({ statisticId, value, basis, sourceId })),
  },
});

test("T-06 : 0,9 et 1,0 faute donnent 100 et 90", () => {
  expect(radarScores("lower", [0.9, 1.0]).map(Math.round)).toEqual([100, 90]);
});

test("RG-05 : autres cas du radar", () => {
  expect(radarScores("higher", [0.45, 0.9])).toEqual([50, 100]);
  expect(radarScores("neutral", [20, 40, 10])).toEqual([50, 100, 25]);
  expect(radarScores("higher", [0, 0])).toEqual([0, 0]);
  expect(radarScores("lower", [0, 0])).toEqual([100, 100]);
  expect(radarScores("lower", [0, 0.2])).toEqual([100, 0]);
});

test("CO-02 : meilleure valeur, égalités et T-22 (statistique neutre)", () => {
  expect(best("higher", [0.5, 0.7, null])).toEqual([false, true, false]);
  expect(best("lower", [0.5, 0.7])).toEqual([true, false]);
  expect(best("higher", [0.7, 0.7, 0.1])).toEqual([true, true, false]);
  expect(best("neutral", [10, 40])).toEqual([false, false]);
  expect(best("higher", [null, 0.7])).toEqual([false, false]);
});

test("compare un total et une moyenne sur la même base, égalité comprise", () => {
  const a = contender("A", 2700, [[1, 0.1, "per90"]]);
  const b = contender("BB", 2700, [[1, 3, "total"]]);
  const values = [comparable(a, 1), comparable(b, 1)];
  expect(best("higher", values)).toEqual([true, true]);
});

test("T-15 : un total sans minutes compte comme manquant", () => {
  const c = contender("A", null, [[1, 10, "total"], [2, 1.2, "per90"]]);
  expect(comparable(c, 1)).toBeNull();
  expect(comparable(c, 2)).toBe(1.2);
});

test("T-21 : une statistique manquante quitte le radar et est citée", () => {
  const a = contender("A", 900, [[1, 1, "per90"], [2, 1, "per90"]]);
  const b = contender("BB", 900, [[1, 2, "per90"]]);
  const { axes, removed } = radarAxes([a, b], [goals, fouls]);
  expect(axes.map((x) => [x.statistic.name, x.scores])).toEqual([["Buts", [50, 100]]]);
  expect(removed).toEqual([{ statistic: fouls, players: ["BB"] }]);
});

test("CO-04 et CO-05 : points d'attention", () => {
  const a = contender("Ana", 2700, [[1, 1, "per90", 1], [2, 1, "per90", 1], [3, 1, "per90", 1]]);
  const b = contender("Bilal", 400, [[1, 2, "per90", 2], [2, 1, "per90", 1]]);
  expect(mixesSources([a, b], 1)).toBe(true);
  expect(mixesSources([a, b], 2)).toBe(false);
  expect(mixesSources([a, b], 3)).toBe(false);
  const list = warnings([a, b], [goals, fouls, passes]).map((w) => w.replace(/\s/g, " "));
  expect(list).toEqual([
    "Bilal n’a joué que 400 minutes (moins de 450) : ses moyennes sont peu fiables.",
    "Temps de jeu très différents : 2 700 minutes pour Ana, 400 pour Bilal.",
    "Valeurs manquantes sur 3 statistiques : 1 pour Bilal.",
    "Une statistique compare des sources différentes, dont les définitions peuvent varier. La source est indiquée sous ces valeurs.",
  ]);
});

test("aucune alerte quand tout est comparable, à la limite des seuils", () => {
  const a = contender("Ana", 899, [[1, 1, "per90"]]);
  const b = contender("Bilal", 450, [[1, 2, "per90"]]);
  expect(warnings([a, b], [goals])).toEqual([]);
  expect(warnings([contender("Ana", 900, [[1, 1, "per90"]]), b], [goals])).toHaveLength(1);
});
