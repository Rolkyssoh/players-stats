import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { ThemeToggle } from "./components/ThemeToggle";
import css from "./styles.css?raw";
import { initialTheme } from "./theme";

test("bascule du clair au sombre et garde le choix", async () => {
  const { unmount } = render(<ThemeToggle />);
  await userEvent.click(screen.getByRole("button", { name: "Mode sombre" }));
  expect(document.documentElement.dataset.theme).toBe("dark");
  unmount();
  expect(initialTheme()).toBe("dark");
  render(<ThemeToggle />);
  await userEvent.click(screen.getByRole("button", { name: "Mode clair" }));
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(initialTheme()).toBe("light");
});

test("suit le système tant qu'aucun choix n'est fait", () => {
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  expect(initialTheme()).toBe("dark");
  localStorage.setItem("theme", "light");
  expect(initialTheme()).toBe("light");
  vi.restoreAllMocks();
});

const tokens = (selector: string) => {
  const block = css.slice(css.indexOf(`${selector} {`)).split("\n}")[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.each([
  ["clair", ":root"],
  ["sombre", '[data-theme="dark"]'],
])("contrastes suffisants en mode %s (WCAG AA)", (_, selector) => {
  const t = { ...tokens(":root"), ...tokens(selector) };
  // Texte : 4,5 au minimum.
  for (const [text, ground] of [
    ["ink", "paper"], ["ink", "ground"], ["ink", "hover"], ["ink", "best"], ["ink", "alert-ground"],
    ["ink-soft", "paper"], ["ink-soft", "ground"], ["ink-soft", "best"],
    ["alert", "paper"], ["alert", "ground"], ["paper", "alert"], ["paper", "ink"], ["on-bib", "bib"],
  ]) {
    expect(contrast(t[text], t[ground]), `${text} sur ${ground}`).toBeGreaterThanOrEqual(4.5);
  }
  // Repères du radar : 3 au minimum.
  for (const n of [1, 2, 3]) {
    expect(contrast(t[`player-${n}`], t.paper), `joueur ${n}`).toBeGreaterThanOrEqual(3);
  }
});
