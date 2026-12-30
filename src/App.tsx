import { useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { UnsavedProvider, useLeave } from "./components/Unsaved";
import { GridPage } from "./pages/GridPage";
import { PlayerPage } from "./pages/PlayerPage";
import { PlayersPage } from "./pages/PlayersPage";
import { ReferencesPage } from "./pages/ReferencesPage";

type View =
  | { section: "grid" }
  | { section: "players"; playerId?: number }
  | { section: "references" };

export function App() {
  return (
    <UnsavedProvider>
      <Shell />
    </UnsavedProvider>
  );
}

function Shell() {
  const [view, setView] = useState<View>({ section: "grid" });
  const leave = useLeave();
  const openList = () => setView({ section: "players" });

  return (
    <div className="app">
      <Sidebar
        current={view.section}
        onNavigate={(section) => leave(() => setView({ section }))}
      />
      {view.section === "grid" && <GridPage />}
      {view.section === "references" && <ReferencesPage />}
      {view.section === "players" &&
        (view.playerId === undefined ? (
          <PlayersPage onOpen={(playerId) => setView({ section: "players", playerId })} />
        ) : (
          <PlayerPage key={view.playerId} id={view.playerId} onBack={openList} />
        ))}
    </div>
  );
}
