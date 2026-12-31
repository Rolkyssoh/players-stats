import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import * as api from "../api";
import { AppError } from "../api/error";
import type { Storage } from "../types";
import { SettingsPage } from "./SettingsPage";

vi.mock("../api");

const storage: Storage = {
  version: "1.0.0",
  path: "/donnees/fiches-joueurs.db",
  summary: { players: 1, observations: 2 },
  copies: [],
};
const chosen = { path: "/usb/copie.db", summary: { players: 12, observations: 1 } };
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const onRestored = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.getStorage).mockResolvedValue(storage);
});

async function open() {
  render(<SettingsPage onRestored={onRestored} />);
  await screen.findByText("/donnees/fiches-joueurs.db");
  expect(screen.getByText("Fiches joueurs, version 1.0.0")).toBeVisible();
}

test("enregistre une sauvegarde et dit où elle est", async () => {
  vi.mocked(api.exportBackup).mockResolvedValue("/usb/copie.db");
  await open();
  expect(screen.getByText("Données actuelles : 1 joueur, 2 périodes.")).toBeVisible();
  await click("Enregistrer une sauvegarde");
  expect(await screen.findByRole("status")).toHaveTextContent("/usb/copie.db");
});

test("ne dit rien quand l'utilisateur annule le choix du fichier", async () => {
  vi.mocked(api.exportBackup).mockResolvedValue(null);
  vi.mocked(api.chooseBackup).mockResolvedValue(null);
  await open();
  await click("Enregistrer une sauvegarde");
  await click("Choisir une sauvegarde");
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("restaure seulement après confirmation", async () => {
  vi.mocked(api.chooseBackup).mockResolvedValue(chosen);
  vi.mocked(api.restoreBackup).mockResolvedValue();
  await open();
  await click("Choisir une sauvegarde");
  const dialog = await screen.findByRole("dialog", { name: "Remplacer toutes les données ?" });
  expect(dialog).toHaveTextContent("La sauvegarde contient 12 joueurs, 1 période.");
  expect(dialog).toHaveTextContent("Vos données actuelles (1 joueur, 2 périodes)");
  await click("Annuler");
  expect(api.restoreBackup).not.toHaveBeenCalled();
  await click("Choisir une sauvegarde");
  await click("Remplacer les données");
  expect(api.restoreBackup).toHaveBeenCalledWith("/usb/copie.db");
  expect(await screen.findByRole("status")).toHaveTextContent("Données restaurées");
  expect(onRestored).toHaveBeenCalledOnce();
});

test("montre pourquoi un fichier est refusé", async () => {
  vi.mocked(api.chooseBackup).mockRejectedValue(
    new AppError("Ce fichier n’est pas une sauvegarde de Fiches joueurs."),
  );
  await open();
  await click("Choisir une sauvegarde");
  expect(await screen.findByRole("alert")).toHaveTextContent("n’est pas une sauvegarde");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("propose les copies automatiques", async () => {
  vi.mocked(api.getStorage).mockResolvedValue({
    ...storage,
    copies: [{ path: "/donnees/c.db", date: "2026-12-30-234918", reason: "import", summary: { players: 3, observations: 4 } }],
  });
  vi.mocked(api.restoreBackup).mockResolvedValue();
  await open();
  const row = screen.getByRole("cell", { name: "30/12/2026 à 23:49" }).closest("tr")!;
  await userEvent.click(within(row).getByRole("button", { name: "Restaurer" }));
  await click("Remplacer les données");
  expect(api.restoreBackup).toHaveBeenCalledWith("/donnees/c.db");
});

test("reste utilisable quand la base est illisible", async () => {
  vi.mocked(api.getStorage).mockResolvedValue({ ...storage, summary: null });
  await open();
  expect(screen.getByRole("alert")).toHaveTextContent("Vos données actuelles sont illisibles");
  expect(screen.getByRole("button", { name: "Enregistrer une sauvegarde" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Choisir une sauvegarde" })).toBeEnabled();
});
