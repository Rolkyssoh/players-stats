import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import * as api from "../api";
import type { Grid, GridStatistic, Observation, Player } from "../types";

vi.mock("../api");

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
const grid: Grid = {
  position: { id: 1, name: "Buteur", comment: null },
  statistics: [
    stat(1, "Buts"),
    stat(2, "xG"),
    stat(3, "Fautes", { direction: "lower" }),
    stat(4, "Passes tentées", { direction: "neutral", radarDefault: false }),
  ],
};
const period = (id: number, season: string, minutes: number, goals: number, sourceId = 1): Observation => ({
  id,
  season,
  competition: "",
  minutes,
  values: [
    { statisticId: 1, value: goals, basis: "total", sourceId },
    { statisticId: 2, value: 0.4, basis: "per90", sourceId: 1 },
    { statisticId: 3, value: goals / 10, basis: "per90", sourceId: 1 },
    { statisticId: 4, value: 30, basis: "per90", sourceId: 1 },
  ],
});
const player = (id: number, name: string, observations: Observation[], positionId = 1): Player => ({
  id,
  name,
  positionId,
  position: positionId === 1 ? "Buteur" : "Ailier",
  club: null,
  birthDate: null,
  foot: null,
  observations,
});
const players = [
  player(1, "Ana", [period(11, "2025-2026", 1800, 10), period(12, "2024-2025", 900, 9)]),
  player(2, "Bilal", [period(21, "2025-2026", 1800, 20, 2)]),
  player(3, "Chloé", [period(31, "2025-2026", 1800, 5)]),
  player(4, "Dario", [period(41, "2025-2026", 1800, 5)], 7),
  player(5, "Emma", []),
];

beforeEach(() => {
  vi.mocked(api.listPositions).mockResolvedValue([
    grid.position,
    { id: 7, name: "Ailier", comment: null },
  ]);
  vi.mocked(api.getGrid).mockResolvedValue(grid);
  vi.mocked(api.listCategories).mockResolvedValue([]);
  vi.mocked(api.listSources).mockResolvedValue([
    { id: 1, name: "Saisie manuelle", builtIn: true, valueCount: 0 },
    { id: 2, name: "Wyscout", builtIn: false, valueCount: 0 },
  ]);
  vi.mocked(api.listPlayers).mockResolvedValue(
    players.map((p) => ({ ...p, latestSeason: p.observations[0]?.season ?? null })),
  );
  vi.mocked(api.getPlayer).mockImplementation(async (id) => players.find((p) => p.id === id)!);
});

async function open() {
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Comparaison" }));
  return screen.findByRole("combobox", { name: "Joueur 1" });
}

const choose = (slot: number, name: string) =>
  userEvent.selectOptions(screen.getByRole("combobox", { name: `Joueur ${slot}` }), name);
const rowOf = (name: string) => screen.getByRole("cell", { name }).closest("tr")!;

async function compareAnaAndBilal() {
  await open();
  await choose(1, "Ana");
  await choose(2, "Bilal");
  await screen.findByRole("group", { name: "Radar : Ana, Bilal" });
}

test("T-05 : ne propose que les joueurs du même poste, une seule fois chacun", async () => {
  const first = await open();
  expect(within(screen.getByLabelText("Poste")).getAllByRole("option")).toHaveLength(1);
  expect(within(first).queryByRole("option", { name: "Dario" })).toBeNull();
  await choose(1, "Ana");
  const second = screen.getByRole("combobox", { name: "Joueur 2" });
  expect(within(second).queryByRole("option", { name: "Ana" })).toBeNull();
  expect(within(second).getByRole("option", { name: "Bilal" })).toBeInTheDocument();
});

test("CO-02 : met en évidence la meilleure valeur, sauf pour une statistique neutre", async () => {
  await compareAnaAndBilal();
  const cells = (name: string) => within(rowOf(name)).getAllByRole("cell").slice(1, 3);
  expect(cells("Buts").map((c) => c.textContent)).toEqual([
    "0,50 calculéSaisie manuelle",
    "1,00 calculé (meilleure valeur)Wyscout",
  ]);
  expect(cells("Fautes")[0]).toHaveTextContent("meilleure valeur"); // le plus bas
  expect(cells("xG").every((c) => c.textContent!.includes("meilleure valeur"))).toBe(true);
  expect(rowOf("Passes tentées")).not.toHaveTextContent("meilleure valeur");
  await userEvent.click(screen.getByRole("radio", { name: "En total" }));
  expect(cells("Buts")[1]).toHaveTextContent("20 (meilleure valeur)Wyscout");
});

test("CO-01 : la période la plus récente par défaut, une autre au choix", async () => {
  await compareAnaAndBilal();
  const select = screen.getByRole("combobox", { name: "Période, Joueur 1" });
  expect(select).toHaveDisplayValue(/2025-2026/);
  await userEvent.selectOptions(select, within(select).getByRole("option", { name: /2024-2025/ }));
  expect(rowOf("Buts")).toHaveTextContent("0,90 calculé");
  expect(screen.getByText(/Temps de jeu très différents/)).toBeVisible();
});

test("RG-05 : les valeurs réelles se lisent sur l'axe survolé ou atteint au clavier", async () => {
  await compareAnaAndBilal();
  await userEvent.hover(screen.getByRole("img", { name: "Buts" }));
  const readout = screen.getByRole("heading", { name: "Buts" }).parentElement!;
  expect(readout).toHaveTextContent("Ana0,50 calculé");
  expect(readout).toHaveTextContent("Bilal1,00 calculé");
});

test("CO-03 : radar au choix, refusé sous 3 axes, puis retour au radar du poste", async () => {
  await compareAnaAndBilal();
  expect(screen.getAllByRole("img")).toHaveLength(3);
  await userEvent.click(screen.getByRole("checkbox", { name: "Radar, Passes tentées" }));
  expect(screen.getAllByRole("img")).toHaveLength(4);
  await userEvent.click(screen.getByRole("checkbox", { name: "Radar, xG" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Radar, Buts" }));
  expect(screen.getByText(/Cochez au moins 3 statistiques/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Revenir au radar du poste" }));
  expect(screen.getAllByRole("img")).toHaveLength(3);
});

test("troisième joueur, joueur sans période, et choix gardés en changeant d'écran", async () => {
  await compareAnaAndBilal();
  await choose(3, "Emma");
  expect(await screen.findByText(/Aucune période/)).toBeVisible();
  expect(screen.getByRole("group", { name: "Radar : Ana, Bilal" })).toBeVisible();
  await choose(3, "Chloé");
  await screen.findByRole("group", { name: "Radar : Ana, Bilal, Chloé" });
  await userEvent.click(screen.getByRole("button", { name: "Référentiels" }));
  await userEvent.click(screen.getByRole("button", { name: "Comparaison" }));
  expect(await screen.findByRole("group", { name: "Radar : Ana, Bilal, Chloé" })).toBeVisible();
});

test("explique quoi faire quand aucun poste n'a deux joueurs", async () => {
  vi.mocked(api.listPlayers).mockResolvedValue([{ ...players[0], latestSeason: null }]);
  render(<App />);
  await userEvent.click(screen.getByRole("button", { name: "Comparaison" }));
  expect(await screen.findByText(/Il faut au moins deux joueurs au même poste/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Voir les joueurs" }));
  expect(await screen.findByRole("heading", { name: "Joueurs" })).toBeVisible();
});
