# La Bannière de la Liberté — Système non-officiel pour Foundry VTT

Système Foundry VTT **V13–V14** (ApplicationV2, `TypeDataModel`, thème sombre Sci-Fi **ATHOS**) pour le jeu de rôle *La Bannière de la Liberté* (Moteur 3d), créé par Julien Pirou ([Empyreal Media Productions](https://empyreal.pirou.games/BanLib)).

> **Respect des droits d'auteur** : Ce dépôt public ne contient **aucun texte narratif, description ou contenu protégé** issu du livre de règles. Il fournit uniquement le moteur mécanique, les fiches, les applications et les schémas de données.

## Fonctionnalités incluses (v0.1.0)
- **Moteur 3d complet** : `1d10 + Capacité`, `1d6 + Attribut`, `1d8` dégâts, Dés de Fortune `▲` / Adversité `▼` (compatibles *Dice So Nice*), mode Standard & option mondiale **« Marque Noire »**, Réussite Automatique, Soutien d'Action, Degrés de Réussite et arrondis supérieurs (`Math.ceil`).
- **Personnages (PJ)** : 7 Attributs, 9 Caractéristiques Secondaires (plafonds `20 PV` / `8 RDC`, `Carrure`, `Bonus d'Esquive`, `Aplomb`, 4 niveaux de gravité), 10 emplacements de Capacités, Progression en `PP` (y compris plafond Automo rang 6), Primes (`¤`) avec alerte Chasseurs de primes, Blessures localisées (`1d10`), Endommagement d'équipement (`1d8`), 7 États, 5 Maladies, Radiations, Cases d'inventaire, Akimbo, Non létal et Bivouac (30 min).
- **Mini-fiches PNJ** : format compact (`1d6 + X`, `1d10 + Y`, armes `CD` + Non létal).
- **Vaisseaux spatiaux & Combat spatial (V1)** : Navires, Astronefs individuels et Véhicules planétaires ; 7 caractéristiques dérivées ; emplacements fixes Modules & Moteurs (Hélium 3 / Antimatière / GIST) ; Ordinav (SE IANOS/ILOS/RAMSES/FREEBOOT + Modules logiciels + Optimisation/Surcadencement) ; Jet de Commandement & **13 Actions de Bord** ; **7 Manœuvres d'astronefs** & **Tirs liés** ; types d'armement (`Ball.`, `EM`, `FIHF`, `FLIP`, `Part.`) ; Table d'Avaries (`1d10`) ; Équipages PJ ou PNJ (6 factions × 4 niveaux).
- **Applications dédiées (AppV2)** :
  - **Générateur de personnage** (`game.laBanniere.openCharacterCreator()`) : 9 étapes du livre, aperçu ATHOS en direct.
  - **Boutique Spatioport** (`game.laBanniere.openShop()`) : transactions en Solars (`¤`), Variantes corporatistes (Armes, Armures, Moteurs) et revente à 50 %.

## API d'extension pour un futur module d'import PDF
Un module compagnon (ex. outil permettant à un joueur possédant son propre PDF officiel de générer des compendiums locaux) peut enregistrer ses packs dès `Hooks.once("ready")` :

```js
game.laBanniere.registerContentPack("armes", "mon-module-import.armes");
game.laBanniere.registerContentPack("traits", "mon-module-import.traits");
```

Par défaut, le Générateur de personnage et la Boutique découvrent également **automatiquement** tous les compendiums et objets du monde correspondant aux `documentTypes` du système (`origine`, `antecedent`, `trait`, `capacite`, `arme`, `armure`, `accessoire`, `activable`, `consommable`, `materiel`, `munition`, `cargaison`, `moteur`, `moduleArmement`, `moduleUtilitaire`, `logicielOrdinav`, ainsi que les Acteurs `vaisseau`).
