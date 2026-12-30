import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

vi.mock("./api/window", () => ({ interceptClose: vi.fn(() => () => {}), closeWindow: vi.fn() }));

// jsdom ne sait pas encore ouvrir une boîte de dialogue modale.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
};

afterEach(cleanup);
