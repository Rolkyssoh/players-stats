/**
 * Clé de comparaison des noms : minuscules, sans accents ni espaces superflus.
 * Même règle que `name_key` dans src-tauri/src/text.rs.
 */
export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/’/g, "'")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}
