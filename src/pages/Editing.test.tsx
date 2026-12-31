import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import * as api from "../api";
import { AppError } from "../api/error";
import type { CatalogueStatistic, Grid, GridStatistic } from "../types";

vi.mock("../api");

const stat = (id: number, name: string, radarDefault: boolean): GridStatistic => ({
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
  radarDefault,
});
const entry = (id: number, name: string, more: Partial<CatalogueStatistic> = {}): CatalogueStatistic => ({
  id,
  name,
  kind: "volume",
  direction: "higher",
  categoryId: 1,
  category: "Finition",
  archived: false,
  gridCount: 1,
  valueCount: 0,
  ...more,
});
const striker = { id: 1, name: "Buteur", comment: null };
let grid: Grid;

beforeEach(() => {
  vi.clearAllMocks();
  grid = { position: striker, statistics: [stat(1, "Buts", true), stat(2, "xG", false)] };
  vi.mocked(api.listPositions).mockResolvedValue([striker, { id: 7, name: "Ailier", comment: null }]);
  vi.mocked(api.getGrid).mockImplementation(async (id) => ({
    ...grid,
    position: id === 1 ? striker : { id, name: id === 7 ? "Ailier" : "Gardien", comment: null },
  }));
  vi.mocked(api.listCatalogue).mockResolvedValue([
    entry(1, "Buts", { valueCount: 3 }),
    entry(2, "xG"),
    entry(3, "xA"),
    entry(4, "Vieille", { archived: true, valueCount: 5 }),
  ]);
  vi.mocked(api.listCategories).mockResolvedValue([
    { id: 1, name: "Finition", statisticCount: 4 },
    { id: 2, name: "Création", statisticCount: 0 },
  ]);
  vi.mocked(api.listImportances).mockResolvedValue([
    { id: 1, name: "Primordiale", color: "#1F7A4D", hidden: false, usageCount: 2 },
    { id: 2, name: "Secondaire", color: "#B87A00", hidden: false, usageCount: 0 },
  ]);
});

const click = (name: string, role = "button") => userEvent.click(screen.getByRole(role, { name }));

async function editGrid() {
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "Modifier la grille" }));
  await screen.findByRole("button", { name: "Ajouter une statistique" });
}

test("GG-06 et GG-10 : change l'importance et le radar, aussitôt enregistrés", async () => {
  await editGrid();
  await userEvent.selectOptions(screen.getByLabelText("Importance, Buts"), "Secondaire");
  expect(api.setGridStatistic).toHaveBeenLastCalledWith(1, 1, 2, true);
  await click("Radar, xG", "checkbox");
  expect(api.setGridStatistic).toHaveBeenLastCalledWith(1, 2, 1, true);
  expect(screen.getByText(/1 sur 12, il en faut au moins 3/)).toBeVisible();
});

test("GG-07 : retire une statistique et permet de la remettre", async () => {
  await editGrid();
  await click("Retirer, Buts");
  expect(api.removeGridStatistic).toHaveBeenCalledWith(1, 1);
  expect(await screen.findByText(/n’est plus dans cette grille/)).toBeVisible();
  await click("La remettre");
  expect(api.setGridStatistic).toHaveBeenLastCalledWith(1, 1, 1, true);
});

test("GG-05 : ajoute une statistique du catalogue, ou une nouvelle", async () => {
  vi.mocked(api.saveStatistic).mockResolvedValue(9);
  await editGrid();
  await click("Ajouter une statistique");
  const choice = screen.getByLabelText("Statistique");
  // Ni celles déjà présentes, ni les archivées.
  expect(within(choice).getAllByRole("option").map((o) => o.textContent)).toEqual([
    "Nouvelle statistique",
    "xA",
  ]);
  await userEvent.selectOptions(screen.getByLabelText("Importance pour ce poste"), "Secondaire");
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Ajouter" }));
  expect(api.setGridStatistic).toHaveBeenLastCalledWith(1, 3, 2, false);

  await userEvent.click(await screen.findByRole("button", { name: "Ajouter une statistique" }));
  await userEvent.selectOptions(screen.getByLabelText("Statistique"), "Nouvelle statistique");
  await userEvent.type(screen.getByLabelText("Nom"), "Arrêts");
  const dialog = screen.getByRole("dialog");
  await userEvent.selectOptions(within(dialog).getByLabelText("Catégorie"), "Création");
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Ajouter" }));
  expect(api.saveStatistic).toHaveBeenCalledWith({
    id: null,
    name: "Arrêts",
    categoryId: 2,
    kind: "volume",
    direction: "higher",
  });
  expect(api.setGridStatistic).toHaveBeenLastCalledWith(1, 9, 1, false);
});

test("GG-01 : crée un poste par copie et l'affiche", async () => {
  vi.mocked(api.createPosition).mockResolvedValue(8);
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "Nouveau poste" }));
  await userEvent.type(screen.getByLabelText("Nom"), "Gardien");
  await userEvent.selectOptions(screen.getByLabelText("Grille de départ"), "Copie de Buteur");
  vi.mocked(api.listPositions).mockResolvedValue([striker, { id: 8, name: "Gardien", comment: null }]);
  await click("Créer le poste");
  expect(api.createPosition).toHaveBeenCalledWith("Gardien", 1);
  expect(await screen.findByRole("heading", { name: "Gardien" })).toBeVisible();
});

test("T-10 : explique pourquoi un poste ne peut pas être supprimé", async () => {
  vi.mocked(api.deletePosition).mockRejectedValue(new AppError("2 joueurs sont à ce poste."));
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "Supprimer" }));
  await click("Supprimer le poste");
  expect(await screen.findByRole("alert")).toHaveTextContent("2 joueurs sont à ce poste.");
  expect(screen.getByRole("heading", { name: "Buteur" })).toBeVisible();
});

test("un nom de poste déjà pris est signalé sur le champ", async () => {
  vi.mocked(api.renamePosition).mockRejectedValue(new AppError("Ce nom est déjà utilisé.", "name"));
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "Renommer" }));
  const name = screen.getByLabelText("Nom");
  expect(name).toHaveValue("Buteur");
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Renommer" }));
  await waitFor(() => expect(name).toHaveAccessibleDescription("Ce nom est déjà utilisé."));
});

async function openCatalogue() {
  render(<App />);
  await userEvent.click(await screen.findByRole("button", { name: "Catalogue" }));
  await screen.findByRole("button", { name: "Modifier, Buts" });
}

test("GG-08 : le type est figé quand des valeurs existent", async () => {
  await openCatalogue();
  await click("Modifier, Buts");
  expect(screen.getByLabelText("Type")).toBeDisabled();
  await click("Annuler");
  await click("Modifier, xG");
  expect(screen.getByLabelText("Type")).toBeEnabled();
  await userEvent.selectOptions(screen.getByLabelText("Meilleure valeur"), "neutral");
  await click("Enregistrer");
  expect(api.saveStatistic).toHaveBeenCalledWith(
    expect.objectContaining({ id: 2, direction: "neutral" }),
  );
});

test("GG-09 : archive une statistique ayant des valeurs, et la restaure", async () => {
  vi.mocked(api.deleteStatistic).mockResolvedValue(true);
  await openCatalogue();
  await click("Supprimer, Buts");
  expect(screen.getByRole("dialog")).toHaveTextContent("3 valeurs existent");
  await click("Archiver");
  expect(await screen.findByRole("status")).toHaveTextContent("« Buts » est archivée");
  await click("Supprimer, xG");
  expect(screen.getByRole("dialog")).toHaveTextContent("supprimée définitivement, y compris de 1 grille");
  await click("Annuler");
  await click("Restaurer, Vieille");
  expect(api.restoreStatistic).toHaveBeenCalledWith(4);
});

async function openReferences(tab: string) {
  render(<App />);
  await click("Référentiels");
  await click(tab, "tab");
}

test("CA-03 et CA-04 : réordonne, puis exige un remplacement", async () => {
  vi.mocked(api.deleteCategory).mockRejectedValueOnce(
    new AppError("Choisissez un remplacement.", "replacement"),
  );
  await openReferences("Catégories");
  await userEvent.click(await screen.findByRole("button", { name: "Descendre, Finition" }));
  expect(api.orderCategories).toHaveBeenCalledWith([2, 1]);
  expect(screen.getByRole("button", { name: "Monter, Finition" })).toBeDisabled();

  await click("Supprimer, Finition");
  await click("Remplacer et supprimer");
  const select = screen.getByLabelText("Remplacer par");
  await waitFor(() => expect(select).toHaveAccessibleDescription("Choisissez un remplacement."));
  await userEvent.selectOptions(select, "Création");
  await click("Remplacer et supprimer");
  expect(api.deleteCategory).toHaveBeenLastCalledWith(1, 2);

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await click("Supprimer, Création");
  await click("Supprimer");
  expect(api.deleteCategory).toHaveBeenLastCalledWith(2, null);
});

test("IM-01 et IM-04 : crée un niveau et montre le refus sur le dernier visible", async () => {
  await openReferences("Importances");
  await userEvent.click(await screen.findByRole("button", { name: "Nouveau niveau" }));
  await userEvent.type(screen.getByLabelText("Nom"), "Bonus");
  await userEvent.selectOptions(screen.getByLabelText("Couleur"), "Violet");
  await click("Masqué au départ sur les fiches et les comparaisons", "checkbox");
  await click("Créer le niveau");
  expect(api.saveImportance).toHaveBeenCalledWith({
    id: null,
    name: "Bonus",
    color: "#7A4FA3",
    hidden: true,
  });
  vi.mocked(api.deleteImportance).mockRejectedValue(new AppError("C’est le dernier niveau visible."));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await click("Supprimer, Secondaire");
  await click("Supprimer");
  expect(await screen.findByRole("alert")).toHaveTextContent("dernier niveau visible");
});
