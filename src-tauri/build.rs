fn main() {
    let mut attributes = tauri_build::Attributes::new();

    // Sous Windows, la fenêtre de choix de fichier a besoin d'un manifeste. Tauri ne le met que
    // dans l'application : sans ceci, les programmes de test s'arrêtent dès le démarrage
    // (STATUS_ENTRYPOINT_NOT_FOUND). On l'intègre donc à tous les exécutables.
    let target = |name: &str| std::env::var(name).unwrap_or_default();
    if target("CARGO_CFG_TARGET_OS") == "windows" && target("CARGO_CFG_TARGET_ENV") == "msvc" {
        let manifest = format!("{}\\windows-app-manifest.xml", target("CARGO_MANIFEST_DIR"));
        println!("cargo:rerun-if-changed=windows-app-manifest.xml");
        println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
        println!("cargo:rustc-link-arg=/MANIFESTINPUT:{manifest}");
        attributes = attributes
            .windows_attributes(tauri_build::WindowsAttributes::new_without_app_manifest());
    }

    tauri_build::try_build(attributes).expect("préparation de l'application par Tauri");
}
