import { ThemeToggle } from "./ThemeToggle";

export type Section = "grid" | "players" | "comparison" | "references";

const ITEMS: { label: string; section?: Section }[] = [
  { label: "Grille", section: "grid" },
  { label: "Joueurs", section: "players" },
  { label: "Comparaison", section: "comparison" },
  { label: "Référentiels", section: "references" },
  { label: "Paramètres" },
];

interface Props {
  current: Section;
  onNavigate: (section: Section) => void;
}

export function Sidebar({ current, onNavigate }: Props) {
  return (
    <nav className="sidebar" aria-label="Navigation principale">
      <p className="sidebar-title">Fiches joueurs</p>
      <ul>
        {ITEMS.map(({ label, section }) => (
          <li key={label}>
            <button
              type="button"
              className="nav-item"
              disabled={!section}
              aria-current={section === current ? "page" : undefined}
              onClick={() => section && onNavigate(section)}
            >
              {label} {!section && <small>à venir</small>}
            </button>
          </li>
        ))}
      </ul>
      <ThemeToggle />
    </nav>
  );
}
