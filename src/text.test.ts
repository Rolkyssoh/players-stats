import { expect, test } from "vitest";
import { nameKey } from "./text";

test("ignore la casse, les accents, les espaces et la forme de l'apostrophe", () => {
  expect(nameKey("DÉFENSE")).toBe("defense");
  expect(nameKey("  Milieu \u00a0 défensif ")).toBe("milieu defensif");
  expect(nameKey("Passes vers l’avant")).toBe(nameKey("passes vers l'avant"));
});
