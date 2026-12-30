-- Migration 2 : le buteur était le seul poste sans commentaire (GR-04).
-- Un commentaire déjà écrit par l'utilisateur n'est pas remplacé.
UPDATE position
   SET comment = 'Pour le buteur, nous nous concentrons évidemment sur les statistiques de finition : les buts, les xG, les tirs et les touches de balle dans la surface permettent de juger de sa capacité à se procurer des occasions et à les convertir.

Nous sommes également intéressés par ses duels, aériens comme offensifs, et par ses dribbles, pour analyser si le joueur est capable de servir de point d’appui à son équipe et de faire la différence face aux défenseurs.

Dans le football moderne, le buteur participe aussi à la création : les statistiques de passes et de passes décisives permettent d’évaluer son apport pour ses partenaires dans le dernier tiers du terrain.

Les statistiques défensives sont à reculer au second plan, voire à ignorer. Les interceptions et les fautes peuvent tout de même donner une idée de sa participation au pressing.'
 WHERE name_key = 'buteur' AND comment IS NULL;
