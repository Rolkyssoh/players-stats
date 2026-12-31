import { useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { UnsavedProvider, useLeave } from "./components/Unsaved";
import { CataloguePage } from "./pages/CataloguePage";
import { ComparisonPage, NO_COMPARISON } from "./pages/ComparisonPage";
import { GridPage } from "./pages/GridPage";
import { ImportPage } from "./pages/ImportPage";
import { PlayerPage } from "./pages/PlayerPage";
import { PlayersPage } from "./pages/PlayersPage";
import { ReferencesPage } from "./pages/ReferencesPage";
import { SettingsPage } from "./pages/SettingsPage";

type View =
  | { section: "grid"; catalogue?: boolean }
  | { section: "players"; playerId?: number; importing?: boolean }
  | { section: "comparison" }
  | { section: "references" }
  | { section: "settings" };

export function App() {
  return (
    <UnsavedProvider>
      <Shell />
    </UnsavedProvider>
  );
}

function Shell() {
  const [view, setView] = useState<View>({ section: "grid" });
  const [comparison, setComparison] = useState(NO_COMPARISON);
  const leave = useLeave();
  const openList = () => setView({ section: "players" });

  return (
    <div className="app">
      <Sidebar
        current={view.section}
        onNavigate={(section) => leave(() => setView({ section }))}
      />
      {view.section === "grid" &&
        (view.catalogue ? (
          <CataloguePage onBack={() => setView({ section: "grid" })} />
        ) : (
          <GridPage onOpenCatalogue={() => setView({ section: "grid", catalogue: true })} />
        ))}
      {view.section === "comparison" && (
        <ComparisonPage choice={comparison} onChange={setComparison} onOpenPlayers={openList} />
      )}
      {view.section === "references" && <ReferencesPage />}
      {view.section === "settings" && (
        // Après une restauration, les joueurs choisis avant n'existent peut-être plus.
        <SettingsPage onRestored={() => setComparison(NO_COMPARISON)} />
      )}
      {view.section === "players" &&
        (view.importing ? (
          <ImportPage onClose={openList} />
        ) : view.playerId === undefined ? (
          <PlayersPage
            onOpen={(playerId) => setView({ section: "players", playerId })}
            onImport={() => setView({ section: "players", importing: true })}
          />
        ) : (
          <PlayerPage key={view.playerId} id={view.playerId} onBack={openList} />
        ))}
    </div>
  );
}
