use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

/// Clé de comparaison des noms (RG-01) : minuscules, sans accents ni espaces superflus.
/// Les apostrophes droite et typographique sont confondues.
/// La même règle existe côté interface dans `src/text.ts`.
pub fn name_key(name: &str) -> String {
    let folded: String = name
        .nfd()
        .filter(|c| !is_combining_mark(*c))
        .map(|c| if c == '’' { '\'' } else { c })
        .flat_map(char::to_lowercase)
        .collect();
    clean(&folded)
}

/// Nom tel qu'il est enregistré : sans espaces au début, à la fin ni en double.
pub fn clean(name: &str) -> String {
    name.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::name_key;

    #[test]
    fn ignore_casse_accents_et_espaces() {
        assert_eq!(name_key("Défense"), "defense");
        assert_eq!(name_key("DÉFENSE"), "defense");
        assert_eq!(name_key("  Milieu \u{a0} défensif "), "milieu defensif");
        assert_eq!(name_key("Passes vers l’avant"), name_key("passes vers l'avant"));
    }

    #[test]
    fn garde_les_noms_differents_distincts() {
        assert_ne!(name_key("% Dribbles réussis"), name_key("Dribbles réussis"));
    }
}
