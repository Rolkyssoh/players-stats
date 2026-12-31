import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import * as api from "./api";
import { AppError } from "./api/error";
import { interceptClose } from "./api/window";
import type { Grid, GridStatistic, Player } from "./types";

vi.mock("./api");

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
  radarDefault: false,
  ...more,
});

const hidden = { importanceId: 3, importance: "Inutile", importanceHidden: true };
const striker = { id: 1, name: "Buteur", comment: null };
const winger = { id: 7, name: "Ailier", comment: null };
const grid: Grid = {
  position: striker,
  statistics: [
    stat(1, "Buts"),
    stat(2, "xG"),
    stat(24, "% Tirs cadrés", { kind: "percent" }),
    stat(9, "Tacles glissés", hidden),
  ],
};
const MANUAL = 1;
const WYSCOUT = 2;
let player: Player;

beforeEach(() => {
  vi.clearAllMocks();
  player = {
    id: 5,
    name: "Élie Test",
    positionId: 1,
    position: "Buteur",
    club: "Stade Test",
    birthDate: null,
    foot: "left",
    observations: [
      {
        id: 11,
        season: "2025-2026",
        competition: "Ligue 1",
        minutes: 1800,
        values: [
          { statisticId: 1, value: 10, basis: "total", sourceId: WYSCOUT },
          { statisticId: 24, value: 45, basis: "percent", sourceId: WYSCOUT },
        ],
      },
      { id: 12, season: "2024-2025", competition: "", minutes: null, values: [] },
    ],
  };
  vi.mocked(api.listPositions).mockResolvedValue([striker, winger]);
  vi.mocked(api.getGrid).mockResolvedValue(grid);
  vi.mocked(api.listImportProfiles).mockResolvedValue([]);
  vi.mocked(api.listCategories).mockResolvedValue([]);
  vi.mocked(api.listSources).mockResolvedValue([
    { id: MANUAL, name: "Saisie manuelle", builtIn: true, valueCount: 0 },
    { id: WYSCOUT, name: "Wyscout", builtIn: false, valueCount: 2 },
  ]);
  vi.mocked(api.getPlayer).mockImplementation(async () => structuredClone(player));
  vi.mocked(api.listPlayers).mockResolvedValue([
    { id: 5, name: "Élie Test", positionId: 1, position: "Buteur", club: "Stade Test", latestSeason: "2025-2026" },
    { id: 6, name: "Bruno Essai", positionId: 7, position: "Ailier", club: null, latestSeason: null },
  ]);
});

const click = (role: string, name: string | RegExp) =>
  userEvent.click(screen.getByRole(role, { name }));

async function openPlayers() {
  render(<App />);
  await click("button", "Joueurs");
  await screen.findByRole("heading", { name: "Joueurs" });
}

async function openPlayer() {
  await openPlayers();
  await click("button", "Élie Test");
  await screen.findByRole("heading", { name: "Élie Test" });
}

const rowOf = (name: string) => screen.getByRole("cell", { name }).closest("tr")!;

test("FJ-07 : cherche par nom ou club et filtre par poste", async () => {
  await openPlayers();
  const search = screen.getByLabelText("Nom ou club");
  await userEvent.type(search, "elie");
  expect(screen.getByRole("status")).toHaveTextContent("1 sur 2 joueurs");
  await userEvent.clear(search);
  await userEvent.type(search, "STADE");
  expect(screen.queryByRole("button", { name: "Bruno Essai" })).toBeNull();
  await userEvent.clear(search);
  await userEvent.selectOptions(screen.getByLabelText("Poste"), "Ailier");
  expect(screen.queryByRole("button", { name: "Élie Test" })).toBeNull();
  expect(screen.getByRole("button", { name: "Bruno Essai" })).toBeVisible();
});

test("FJ-01 : crée un joueur, montre l'erreur sur le champ puis ouvre la fiche", async () => {
  vi.mocked(api.savePlayer).mockRejectedValueOnce(
    new AppError("Indiquez le nom du joueur.", "name"),
  );
  await openPlayers();
  await click("button", "Nouveau joueur");
  await click("button", "Créer la fiche");
  expect(await screen.findByLabelText("Nom")).toHaveAccessibleDescription(
    "Indiquez le nom du joueur.",
  );
  vi.mocked(api.savePlayer).mockResolvedValueOnce(5);
  await userEvent.type(screen.getByLabelText("Nom"), "Élie Test");
  const dialog = screen.getByRole("dialog", { name: "Nouveau joueur" });
  await userEvent.selectOptions(within(dialog).getByLabelText("Poste"), "Buteur");
  await click("button", "Créer la fiche");
  expect(await screen.findByRole("heading", { name: "Élie Test" })).toBeVisible();
  expect(api.savePlayer).toHaveBeenLastCalledWith({
    id: null,
    name: "Élie Test",
    positionId: 1,
    club: null,
    birthDate: null,
    foot: null,
  });
});

test("FJ-11 : affiche par 90 minutes puis en total, et distingue les valeurs calculées", async () => {
  await openPlayer();
  expect(rowOf("Buts")).toHaveTextContent("0,50 calculé");
  expect(rowOf("Buts")).toHaveTextContent("Wyscout");
  expect(rowOf("% Tirs cadrés")).toHaveTextContent("45 %");
  expect(rowOf("xG")).toHaveTextContent("Non renseigné"); // T-04
  expect(screen.getByText("Primordiale : 2 sur 3 renseignées")).toBeVisible();
  await click("radio", "En total");
  expect(rowOf("Buts")).toHaveTextContent("Buts10Wyscout");
});

test("FJ-04 : les niveaux masqués s'affichent à la demande", async () => {
  await openPlayer();
  expect(screen.queryByRole("cell", { name: "Tacles glissés" })).toBeNull();
  await click("button", "Inutile 1");
  expect(screen.getByRole("cell", { name: "Tacles glissés" })).toBeVisible();
});

test("T-15 : un total sans minutes reste visible et signalé", async () => {
  player.observations[0].minutes = null;
  await openPlayer();
  expect(rowOf("Buts")).toHaveTextContent("10 en total, minutes manquantes");
});

test("n'envoie que les lignes modifiées, avec leur mode et leur source", async () => {
  vi.mocked(api.saveObservation).mockResolvedValue(11);
  await openPlayer();
  await click("button", "Modifier");
  expect(screen.getByRole("radio", { name: "En total" })).toBeChecked(); // mode dominant
  const goals = screen.getByRole("textbox", { name: "Buts" });
  await userEvent.clear(goals);
  await userEvent.type(goals, "12{Enter}7,5"); // Entrée passe à xG
  await userEvent.selectOptions(screen.getByLabelText("Mode, xG"), "Par 90");
  await userEvent.clear(screen.getByRole("textbox", { name: "% Tirs cadrés" }));
  await click("button", "Enregistrer");
  await waitFor(() => expect(api.saveObservation).toHaveBeenCalledOnce());
  expect(api.saveObservation).toHaveBeenCalledWith({
    id: 11,
    playerId: 5,
    season: "2025-2026",
    competition: "Ligue 1",
    minutes: 1800,
    values: [
      { statisticId: 1, value: 12, basis: "total", sourceId: MANUAL },
      { statisticId: 2, value: 7.5, basis: "per90", sourceId: MANUAL },
      { statisticId: 24, value: null, basis: "percent", sourceId: MANUAL },
    ],
  });
  expect(await screen.findByRole("button", { name: "Modifier" })).toBeVisible();
});

test("FJ-05 : une valeur refusée est signalée sur son champ et rien n'est envoyé", async () => {
  await openPlayer();
  await click("button", "Modifier");
  const onTarget = screen.getByRole("textbox", { name: "% Tirs cadrés" });
  await userEvent.clear(onTarget);
  await userEvent.type(onTarget, "120");
  await click("button", "Enregistrer");
  expect(onTarget).toHaveAccessibleDescription("Un pourcentage va de 0 à 100.");
  expect(screen.getByRole("alert")).toHaveTextContent("1 champ à corriger");
  expect(api.saveObservation).not.toHaveBeenCalled();
});

test("une erreur de Rust sur la saison s'affiche sur le champ, sans perdre la saisie", async () => {
  vi.mocked(api.saveObservation).mockRejectedValue(new AppError("Période déjà créée.", "season"));
  await openPlayer();
  await click("button", "Nouvelle période");
  await userEvent.type(screen.getByLabelText("Saison"), "2025-2026");
  await userEvent.type(screen.getByRole("textbox", { name: "Buts" }), "3");
  await click("button", "Enregistrer");
  await waitFor(() =>
    expect(screen.getByLabelText("Saison")).toHaveAccessibleDescription("Période déjà créée."),
  );
  expect(screen.getByRole("textbox", { name: "Buts" })).toHaveValue("3");
});

test("prévient avant de perdre une saisie, y compris à la fermeture de la fenêtre", async () => {
  await openPlayer();
  await click("button", "Modifier");
  expect(interceptClose).not.toHaveBeenCalled();
  await userEvent.type(screen.getByRole("textbox", { name: "xG" }), "4");
  expect(interceptClose).toHaveBeenCalled();
  await click("button", "Grille");
  expect(screen.getByRole("dialog", { name: "Modifications non enregistrées" })).toBeVisible();
  await click("button", "Continuer la saisie");
  expect(screen.getByRole("textbox", { name: "xG" })).toHaveValue("4");
  await click("button", "Grille");
  await click("button", "Quitter sans enregistrer");
  expect(await screen.findByRole("heading", { name: "Buteur" })).toBeVisible();
});

test("quitte sans question quand rien n'a changé", async () => {
  await openPlayer();
  await click("button", "Modifier");
  await click("button", "Annuler");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: "Modifier" })).toBeVisible();
});

test("supprime une période ou une fiche après confirmation", async () => {
  vi.mocked(api.deleteObservation).mockResolvedValue();
  vi.mocked(api.deletePlayer).mockResolvedValue();
  await openPlayer();
  const [playerButton, periodButton] = screen.getAllByRole("button", { name: "Supprimer" });
  await userEvent.click(periodButton);
  await click("button", "Annuler");
  expect(api.deleteObservation).not.toHaveBeenCalled();
  await userEvent.click(periodButton);
  await click("button", "Supprimer la période");
  expect(api.deleteObservation).toHaveBeenCalledWith(11);
  await userEvent.click(playerButton);
  await click("button", "Supprimer la fiche");
  expect(api.deletePlayer).toHaveBeenCalledWith(5);
  expect(await screen.findByRole("heading", { name: "Joueurs" })).toBeVisible();
});

test("SO-01 : crée une source et n'offre pas de supprimer une source utilisée", async () => {
  vi.mocked(api.saveSource).mockResolvedValue(3);
  render(<App />);
  await click("button", "Référentiels");
  await click("tab", "Sources");
  await screen.findByRole("cell", { name: "Wyscout" });
  expect(screen.queryByRole("button", { name: "Supprimer" })).toBeNull();
  await click("button", "Nouvelle source");
  await userEvent.type(screen.getByLabelText("Nom"), "Relevé vidéo");
  await click("button", "Créer la source");
  expect(api.saveSource).toHaveBeenCalledWith(null, "Relevé vidéo");
});

test("replier une catégorie garde la saisie, et une erreur la déplie", async () => {
  await openPlayer();
  await click("button", "Modifier");
  await userEvent.type(screen.getByRole("textbox", { name: "xG" }), "abc");
  await click("button", "Finition");
  expect(screen.queryByRole("textbox", { name: "xG" })).toBeNull();
  await click("button", "Primordiale 3");
  await click("button", "Enregistrer");
  const xg = screen.getByRole("textbox", { name: "xG" });
  expect(xg).toHaveValue("abc");
  expect(xg).toHaveAccessibleDescription("Entrez un nombre.");
  expect(api.saveObservation).not.toHaveBeenCalled();
});
