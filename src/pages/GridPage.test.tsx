import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import * as api from "../api";
import type { Grid, GridStatistic } from "../types";
import { UnsavedProvider } from "../components/Unsaved";
import { GridPage as Page } from "./GridPage";

vi.mock("../api");

const GridPage = () => (
  <UnsavedProvider>
    <Page onOpenCatalogue={() => {}} />
  </UnsavedProvider>
);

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

const duels = { categoryId: 5, category: "Duels" };
const useless = { importanceId: 3, importance: "Inutile", importanceColor: "#6F7A76" };
const striker: Grid = {
  position: { id: 1, name: "Buteur", comment: null },
  statistics: [
    stat(1, "Buts", { radarDefault: true }),
    stat(2, "Passes précédant un tir", { categoryId: 3, category: "Création" }),
    stat(3, "Duels aériens joués", { ...duels, direction: "neutral" }),
    stat(4, "Duels défensifs joués", { ...duels, ...useless, direction: "neutral" }),
  ],
};
const back: Grid = {
  position: { id: 2, name: "Latéral", comment: "Premier paragraphe.\n\nSecond paragraphe." },
  statistics: [stat(5, "Fautes", { direction: "lower" })],
};

beforeEach(() => {
  vi.mocked(api.listPositions).mockResolvedValue([striker.position, back.position]);
  vi.mocked(api.getGrid).mockImplementation(async (id) => (id === 1 ? striker : back));
});

test("affiche le premier poste, groupé par importance puis catégorie", async () => {
  render(<GridPage />);
  expect(await screen.findByRole("heading", { name: "Buteur" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("4 statistiques");
  expect(screen.getAllByRole("rowheader").map((h) => h.textContent)).toEqual([
    "Primordiale 3",
    "Finition",
    "Création",
    "Duels",
    "Inutile 1",
    "Duels",
  ]);
  const goals = screen.getByRole("cell", { name: "Buts" }).closest("tr")!;
  expect(within(goals).getByRole("cell", { name: "Oui" })).toBeVisible();
});

test("change de poste et affiche son commentaire", async () => {
  render(<GridPage />);
  await screen.findByRole("heading", { name: "Buteur" });
  expect(screen.getByText("Aucun commentaire pour ce poste.")).toBeVisible();
  await userEvent.click(screen.getByRole("radio", { name: "Latéral" }));
  expect(await screen.findByRole("heading", { name: "Latéral" })).toBeVisible();
  expect(screen.getByText("Second paragraphe.")).toBeVisible();
  expect(screen.getByRole("cell", { name: "Basse" })).toBeVisible();
});

test("recherche sans tenir compte des accents ni de la casse", async () => {
  render(<GridPage />);
  await userEvent.type(await screen.findByLabelText("Rechercher"), "PRECEDANT");
  expect(screen.getByRole("cell", { name: "Passes précédant un tir" })).toBeVisible();
  expect(screen.queryByRole("cell", { name: "Buts" })).toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("1 sur 4 statistiques");
});

test("combine les filtres, puis les efface", async () => {
  render(<GridPage />);
  await userEvent.selectOptions(await screen.findByLabelText("Catégorie"), "Duels");
  await userEvent.selectOptions(screen.getByLabelText("Importance"), "Inutile");
  expect(screen.getByRole("cell", { name: "Duels défensifs joués" })).toBeVisible();
  expect(screen.queryByRole("cell", { name: "Duels aériens joués" })).toBeNull();
  await userEvent.selectOptions(screen.getByLabelText("Catégorie"), "Finition");
  await userEvent.click(screen.getByRole("button", { name: "Effacer les filtres" }));
  expect(screen.getByRole("status")).toHaveTextContent("4 statistiques");
});

test("liste sous le terrain un poste créé par l'utilisateur", async () => {
  vi.mocked(api.listPositions).mockResolvedValue([
    striker.position,
    { id: 8, name: "Gardien", comment: null },
  ]);
  render(<GridPage />);
  expect(await screen.findByRole("radio", { name: "Gardien" })).toBeInTheDocument();
});

test("montre l'erreur renvoyée par Rust", async () => {
  vi.mocked(api.listPositions).mockRejectedValue("Erreur de base de données : essai");
  render(<GridPage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Erreur de base de données : essai");
});

const fold = (name: RegExp | string, index = 0) =>
  screen.getAllByRole("button", { name })[index];

test("replie et déplie un niveau d'importance", async () => {
  render(<GridPage />);
  await screen.findByRole("cell", { name: "Buts" });
  await userEvent.click(fold("Primordiale 3"));
  expect(fold("Primordiale 3")).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("cell", { name: "Buts" })).toBeNull();
  expect(screen.getByRole("cell", { name: "Duels défensifs joués" })).toBeVisible();
  await userEvent.click(fold("Primordiale 3"));
  expect(screen.getByRole("cell", { name: "Buts" })).toBeVisible();
});

test("replie une catégorie dans un seul niveau et indique ce qu'elle contient", async () => {
  render(<GridPage />);
  await screen.findByRole("cell", { name: "Buts" });
  await userEvent.click(fold("Duels", 0));
  expect(screen.queryByRole("cell", { name: "Duels aériens joués" })).toBeNull();
  expect(screen.getByRole("cell", { name: "1 statistique" })).toBeVisible();
  expect(screen.getByRole("cell", { name: "Duels défensifs joués" })).toBeVisible();
});

test("garde le repli en changeant de poste", async () => {
  render(<GridPage />);
  await screen.findByRole("cell", { name: "Buts" });
  await userEvent.click(fold("Finition"));
  await userEvent.click(screen.getByRole("radio", { name: "Latéral" }));
  await screen.findByRole("heading", { name: "Latéral" });
  expect(screen.queryByRole("cell", { name: "Fautes" })).toBeNull();
});

test("une recherche trouve aussi dans un groupe replié, sans perdre le repli", async () => {
  render(<GridPage />);
  await screen.findByRole("cell", { name: "Buts" });
  await userEvent.click(fold("Primordiale 3"));
  const search = screen.getByLabelText("Rechercher");
  await userEvent.type(search, "buts");
  expect(screen.getByRole("cell", { name: "Buts" })).toBeVisible();
  await userEvent.clear(search);
  expect(screen.queryByRole("cell", { name: "Buts" })).toBeNull();
});

async function editBackComment() {
  render(<GridPage />);
  await userEvent.click(await screen.findByRole("radio", { name: "Latéral" }));
  await screen.findByText("Second paragraphe.");
  await userEvent.click(screen.getByRole("button", { name: "Modifier" }));
  return screen.getByRole("textbox", { name: "Commentaire" });
}

test("GG-03 : modifie le commentaire d'un poste", async () => {
  vi.mocked(api.savePositionComment).mockResolvedValue("Nouveau texte.");
  const box = await editBackComment();
  expect(box).toHaveValue("Premier paragraphe.\n\nSecond paragraphe.");
  await userEvent.clear(box);
  await userEvent.type(box, " Nouveau texte. ");
  await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  expect(api.savePositionComment).toHaveBeenCalledWith(2, " Nouveau texte. ");
  expect(await screen.findByText("Nouveau texte.")).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "Commentaire" })).toBeNull();
});

test("ajoute un commentaire à un poste qui n'en a pas", async () => {
  vi.mocked(api.savePositionComment).mockResolvedValue("Finir les actions.");
  render(<GridPage />);
  await userEvent.click(await screen.findByRole("button", { name: "Ajouter" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Commentaire" }), "Finir les actions.");
  await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  expect(api.savePositionComment).toHaveBeenCalledWith(1, "Finir les actions.");
  expect(await screen.findByText("Finir les actions.")).toBeVisible();
});

test("prévient avant de changer de poste avec un commentaire non enregistré", async () => {
  const box = await editBackComment();
  await userEvent.type(box, " Ajout");
  await userEvent.click(screen.getByRole("radio", { name: "Buteur" }));
  expect(screen.getByRole("dialog", { name: "Modifications non enregistrées" })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Continuer la saisie" }));
  expect(box).toHaveValue("Premier paragraphe.\n\nSecond paragraphe. Ajout");
  expect(screen.getByRole("radio", { name: "Latéral" })).toBeChecked();
  await userEvent.click(screen.getByRole("radio", { name: "Buteur" }));
  await userEvent.click(screen.getByRole("button", { name: "Quitter sans enregistrer" }));
  expect(await screen.findByRole("heading", { name: "Buteur" })).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "Commentaire" })).toBeNull();
});

test("un échec d'enregistrement garde le texte tapé", async () => {
  vi.mocked(api.savePositionComment).mockRejectedValue("Erreur de base de données : essai");
  const box = await editBackComment();
  await userEvent.type(box, " Ajout");
  await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Erreur de base de données : essai");
  expect(box).toHaveValue("Premier paragraphe.\n\nSecond paragraphe. Ajout");
});
