import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import * as api from "../api";
import { AppError } from "../api/error";
import { UnsavedProvider } from "../components/Unsaved";
import type { Identity, ImportFile, ImportPreview, Replaced } from "../types";
import { ImportPage } from "./ImportPage";

vi.mock("../api");

const file: ImportFile = {
  fileName: "export.xlsx",
  sheets: ["Joueurs", "Notes"],
  sheet: "Joueurs",
  delimiter: null,
  encoding: null,
  decimal: "auto",
  headers: ["Player", "Goals per 90", "Shots, %", "Âge"],
  sample: [["Ana", "0,5", "0,45", "21"]],
  rowCount: 3,
  profile: null,
  columns: [
    { header: "Player", target: "name", statisticId: null, basis: null },
    { header: "Goals per 90", target: "statistic", statisticId: 1, basis: "per90" },
  ],
};
const identity = (name: string, status: Identity["status"], candidates: number[] = []): Identity => ({
  key: name,
  name,
  club: null,
  birthDate: null,
  lines: [2],
  status,
  candidates,
  decision: status === "matched" ? { action: "existing", playerId: candidates[0] } : null,
});
const replaced = (line: number, manual: boolean): Replaced => ({
  line,
  statisticId: 1,
  statistic: "Buts",
  player: "Ana",
  period: "2026",
  oldValue: 0.4,
  oldBasis: "per90",
  oldSource: manual ? "Saisie manuelle" : "Wyscout",
  newValue: 0.5,
  newBasis: "per90",
  manual,
});
const preview: ImportPreview = {
  identities: [identity("Ana", "matched", [1])],
  newPlayers: [],
  newPeriods: 1,
  addedValues: 2,
  unchangedValues: 0,
  replaced: [],
  minutesChanged: [],
  rejected: [],
  ignoredLines: 0,
  fractionColumns: [],
};
const player = { club: null, latestSeason: null, positionId: 1, position: "Buteur" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.listSources).mockResolvedValue([
    { id: 1, name: "Saisie manuelle", builtIn: true, valueCount: 0 },
    { id: 2, name: "Wyscout", builtIn: false, valueCount: 0 },
  ]);
  vi.mocked(api.listStatistics).mockResolvedValue([
    { id: 1, name: "Buts", kind: "volume" },
    { id: 2, name: "% Tirs cadrés", kind: "percent" },
  ]);
  vi.mocked(api.listPlayers).mockResolvedValue([
    { ...player, id: 1, name: "Ana" },
    { ...player, id: 2, name: "Bilal" },
  ]);
  vi.mocked(api.listPositions).mockResolvedValue([{ id: 7, name: "Ailier", comment: null }]);
  vi.mocked(api.chooseImportFile).mockResolvedValue(file);
  vi.mocked(api.previewImport).mockResolvedValue(preview);
  vi.mocked(api.applyImport).mockResolvedValue({
    newPlayers: 0,
    newPeriods: 1,
    addedValues: 2,
    replacedValues: 1,
  });
});

const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => userEvent.click(button(name));

async function chooseFile() {
  render(
    <UnsavedProvider>
      <ImportPage onClose={() => {}} />
    </UnsavedProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: "Choisir un fichier" }));
  await screen.findByText("export.xlsx");
}

async function toColumns() {
  await chooseFile();
  await userEvent.selectOptions(screen.getByLabelText("Source des valeurs"), "Wyscout");
  await click("Continuer");
}

async function toPlayers() {
  await toColumns();
  await userEvent.type(screen.getByLabelText("Saison de tout le fichier"), "2026");
  await click("Continuer");
  await screen.findByRole("status");
}

test("demande la source, puis propose les colonnes et laisse les corriger", async () => {
  await chooseFile();
  expect(button("Continuer")).toBeDisabled();
  await userEvent.selectOptions(screen.getByLabelText("Source des valeurs"), "Wyscout");
  await click("Continuer");
  expect(screen.getByText(/2 colonnes sur 4 reconnues/)).toBeVisible();
  const shots = screen.getByLabelText("Correspondance, Shots, %");
  expect(within(shots).getByRole("option", { name: "Buts" })).toBeDisabled(); // déjà prise
  await userEvent.selectOptions(shots, "% Tirs cadrés");
  await userEvent.selectOptions(screen.getByLabelText("Mode, Goals per 90"), "Total");
  await userEvent.type(screen.getByLabelText("Saison de tout le fichier"), "2026");
  await click("Continuer");
  const request = vi.mocked(api.previewImport).mock.calls[0][0];
  expect(request).toMatchObject({ sourceId: 2, season: "2026", rememberColumns: true });
  expect(request.columns).toContainEqual({
    header: "Shots, %",
    target: "statistic",
    statisticId: 2,
    basis: "percent",
  });
  expect(request.columns).toContainEqual({ ...file.columns[1], basis: "total" });
});

test("relit le fichier avec une autre feuille", async () => {
  vi.mocked(api.readImportFile).mockResolvedValue({ ...file, sheet: "Notes" });
  await chooseFile();
  await userEvent.selectOptions(screen.getByLabelText("Feuille"), "Notes");
  expect(api.readImportFile).toHaveBeenCalledWith(expect.objectContaining({ sheet: "Notes" }));
});

test("un format connu choisit sa source", async () => {
  vi.mocked(api.chooseImportFile).mockResolvedValue({
    ...file,
    profile: { id: 1, sourceId: 2, name: "Format 1", columnCount: 2 },
  });
  await chooseFile();
  expect(screen.getByLabelText("Source des valeurs")).toHaveDisplayValue("Wyscout");
  await click("Continuer");
  expect(screen.getByText(/Format reconnu/)).toBeVisible();
});

test("une saison refusée reste sur l'étape des colonnes, avec l'erreur sur le champ", async () => {
  vi.mocked(api.previewImport).mockRejectedValue(new AppError("Indiquez une saison.", "season"));
  await toColumns();
  await click("Continuer");
  expect(await screen.findByLabelText("Saison de tout le fichier")).toHaveAccessibleDescription(
    "Indiquez une saison.",
  );
});

test("IV-04 : chaque joueur doit être associé avant de continuer", async () => {
  vi.mocked(api.previewImport).mockResolvedValue({
    ...preview,
    identities: [
      identity("Ana", "matched", [1]),
      identity("B. Essai", "doubtful", [2]),
      identity("Chloé", "unknown"),
      identity("Dario", "unknown"),
    ],
  });
  await toPlayers();
  expect(screen.getByRole("status")).toHaveTextContent("1 joueur reconnu, 3 à associer.");
  expect(button("Continuer")).toBeDisabled();
  await userEvent.selectOptions(screen.getByLabelText("Joueur, B. Essai"), "Bilal (Buteur)");
  await userEvent.selectOptions(screen.getByLabelText("Joueur, Dario"), "Ignorer");
  await userEvent.selectOptions(screen.getByLabelText("Joueur, Chloé"), "Créer un joueur");
  expect(button("Continuer")).toBeDisabled(); // le poste manque
  await userEvent.selectOptions(screen.getByLabelText("Poste, Chloé"), "Ailier");
  await click("Continuer");
  expect(vi.mocked(api.previewImport).mock.lastCall![0].decisions).toEqual({
    "B. Essai": { action: "existing", playerId: 2 },
    Chloé: { action: "create", positionId: 7 },
    Dario: { action: "ignore" },
  });
});

test("la création en lot laisse de côté les joueurs ressemblants", async () => {
  vi.mocked(api.previewImport).mockResolvedValue({
    ...preview,
    identities: [identity("B. Essai", "doubtful", [2]), identity("Chloé", "unknown")],
  });
  await toPlayers();
  await userEvent.selectOptions(screen.getByLabelText(/Créer le joueur inconnu/), "Ailier");
  await click("Créer");
  expect(screen.getByRole("status")).toHaveTextContent("1 à associer");
  expect(screen.getByLabelText("Poste, Chloé")).toHaveDisplayValue("Ailier");
});

test("T-17 : une valeur manuelle n'est remplacée que si elle est cochée", async () => {
  vi.mocked(api.previewImport).mockResolvedValue({
    ...preview,
    replaced: [replaced(2, true), replaced(3, true), replaced(4, false)],
  });
  await toPlayers();
  await click("Continuer");
  expect(await screen.findByText("1 valeur remplacée")).toBeVisible();
  const boxes = screen.getAllByRole("checkbox", { name: "Remplacer, Ana, Buts" });
  await userEvent.click(boxes[0]);
  expect(screen.getByText("2 valeurs remplacées")).toBeVisible();
  await click("Importer");
  expect(vi.mocked(api.applyImport).mock.calls[0][0].accepted).toEqual([{ line: 2, statisticId: 1 }]);
  expect(await screen.findByRole("heading", { name: "Import terminé" })).toBeVisible();
});

test("RG-11 : l'échelle des pourcentages doit être précisée avant d'importer", async () => {
  vi.mocked(api.previewImport).mockResolvedValue({ ...preview, fractionColumns: ["Shots, %"] });
  await toPlayers();
  await click("Continuer");
  await screen.findByText(/entre 0 et 1 \?/);
  expect(button("Importer")).toBeDisabled();
  await userEvent.click(screen.getByRole("radio", { name: /Oui, les multiplier par 100/ }));
  expect(vi.mocked(api.previewImport).mock.lastCall![0].fractions).toEqual({ "Shots, %": true });
  expect(button("Importer")).toBeEnabled();
});

test("T-20 : montre la ligne et la colonne des cellules rejetées", async () => {
  vi.mocked(api.previewImport).mockResolvedValue({
    ...preview,
    rejected: [{ line: 12, column: "Shots, %", value: "120", reason: "Un pourcentage va de 0 à 100." }],
  });
  await toPlayers();
  await click("Continuer");
  const row = (await screen.findByRole("cell", { name: "120" })).closest("tr")!;
  expect(row).toHaveTextContent("12Shots, %120Un pourcentage va de 0 à 100.");
});

test("prévient avant d'abandonner un import commencé", async () => {
  await chooseFile();
  await click("Annuler");
  expect(screen.getByRole("dialog", { name: "Modifications non enregistrées" })).toBeVisible();
});
