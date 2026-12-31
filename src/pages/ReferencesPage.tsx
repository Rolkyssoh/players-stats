import { useState } from "react";
import { CategoriesTab } from "../components/references/CategoriesTab";
import { ImportancesTab } from "../components/references/ImportancesTab";
import { SourcesTab } from "../components/references/SourcesTab";

const TABS = [
  { id: "categories", label: "Catégories", Content: CategoriesTab },
  { id: "importances", label: "Importances", Content: ImportancesTab },
  { id: "sources", label: "Sources", Content: SourcesTab },
];

export function ReferencesPage() {
  const [current, setCurrent] = useState(TABS[0]);
  return (
    <main className="page">
      <header className="page-header">
        <div className="page-heading">
          <h1>Référentiels</h1>
          <div className="tabs" role="tablist" aria-label="Référentiels">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-controls="references-panel"
                aria-selected={tab === current}
                onClick={() => setCurrent(tab)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div id="references-panel" role="tabpanel" aria-labelledby={`tab-${current.id}`}>
        <current.Content />
      </div>
    </main>
  );
}
