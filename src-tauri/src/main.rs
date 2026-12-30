// Évite l'ouverture d'une console sous Windows en version publiée.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    fiches_joueurs_lib::run()
}
