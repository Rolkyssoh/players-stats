import { useState } from "react";
import { deleteCategory, listCategories, orderCategories, saveCategory } from "../../api";
import type { Category } from "../../types";
import { NameDialog } from "../FormDialog";
import { OrderedTable } from "./OrderedTable";
import { TabHeader } from "./TabHeader";
import { useList } from "./useList";

/** Catégories des statistiques (CA-01 à CA-04). */
export function CategoriesTab() {
  const { items, error, run, reload } = useList(listCategories);
  const [editing, setEditing] = useState<Category | "new" | null>(null);

  return (
    <>
      <TabHeader
        description="Elles regroupent les statistiques dans les grilles, dans cet ordre."
        actionLabel="Nouvelle catégorie"
        onAction={() => setEditing("new")}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <OrderedTable
        items={items.map((c) => ({ ...c, usage: c.statisticCount }))}
        columns={["Statistiques"]}
        cells={(c) => <td>{c.statisticCount}</td>}
        noun="la catégorie"
        usageText={(c) =>
          c.usage > 1
            ? `Ses ${c.usage} statistiques, archivées comprises, changeront de catégorie.`
            : "Sa statistique changera de catégorie."
        }
        onOrder={(ids) => run(() => orderCategories(ids))}
        onEdit={setEditing}
        onDelete={async (c, replacement) => {
          if (c.usage === 0) return run(() => deleteCategory(c.id, null));
          await deleteCategory(c.id, replacement);
          await reload();
        }}
      />
      {editing && (
        <NameDialog
          title={editing === "new" ? "Nouvelle catégorie" : "Renommer la catégorie"}
          submitLabel={editing === "new" ? "Créer la catégorie" : "Renommer"}
          initial={editing === "new" ? "" : editing.name}
          onCancel={() => setEditing(null)}
          onSubmit={async (name) => {
            await saveCategory(editing === "new" ? null : editing.id, name);
            setEditing(null);
            await reload();
          }}
        />
      )}
    </>
  );
}
