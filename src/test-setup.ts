import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

vi.mock("./api/window", () => ({ interceptClose: vi.fn(() => () => {}), closeWindow: vi.fn() }));

// jsdom ne connaît pas les préférences du système : thème clair par défaut.
window.matchMedia ??= vi.fn().mockReturnValue({ matches: false });

// jsdom ne sait pas encore ouvrir une boîte de dialogue modale.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});
