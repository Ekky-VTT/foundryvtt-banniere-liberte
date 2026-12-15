/**
 * Tables mécaniques officielles (Moteur 3d — La Bannière de la Liberté).
 * Contient uniquement les structures mécaniques, noms et valeurs chiffrées (aucun texte narratif du livre).
 */

/**
 * Les 36 Capacités (6 par Attribut, 29 Actives, 7 Passives).
 */
export const CAPACITES_REF = [
  // Caractère
  { nom: "Commandement", attribut: "caractere", passif: false },
  { nom: "Esprit critique", attribut: "caractere", passif: true },
  { nom: "Intimidation", attribut: "caractere", passif: false },
  { nom: "Pilotage", attribut: "caractere", passif: false },
  { nom: "Provocation", attribut: "caractere", passif: false },
  { nom: "Rhétorique", attribut: "caractere", passif: false },
  // Discernement
  { nom: "Artillerie", attribut: "discernement", passif: false },
  { nom: "Médecine", attribut: "discernement", passif: false },
  { nom: "Navigation spatiale", attribut: "discernement", passif: false },
  { nom: "Observation", attribut: "discernement", passif: false },
  { nom: "Réparation", attribut: "discernement", passif: false },
  { nom: "Systèmes", attribut: "discernement", passif: false },
  // Maîtrise
  { nom: "Acrobatie", attribut: "maitrise", passif: false },
  { nom: "Armes à distance", attribut: "maitrise", passif: false },
  { nom: "Armes de mêlée", attribut: "maitrise", passif: false },
  { nom: "Dextérité", attribut: "maitrise", passif: false },
  { nom: "Fabrication", attribut: "maitrise", passif: false },
  { nom: "Mécanique", attribut: "maitrise", passif: false },
  // Prestance
  { nom: "Charme", attribut: "prestance", passif: false },
  { nom: "Déguisement", attribut: "prestance", passif: false },
  { nom: "Discrétion", attribut: "prestance", passif: false },
  { nom: "Divertissement", attribut: "prestance", passif: false },
  { nom: "Fascination", attribut: "prestance", passif: false, restreint: "shahmaraneOuCobaye" },
  { nom: "Marchandage", attribut: "prestance", passif: false },
  // Robustesse
  { nom: "Armure légère", attribut: "robustesse", passif: true },
  { nom: "Armure lourde", attribut: "robustesse", passif: true },
  { nom: "Débrouille", attribut: "robustesse", passif: false },
  { nom: "Déplacements en apesanteur", attribut: "robustesse", passif: false },
  { nom: "Endurance", attribut: "robustesse", passif: true },
  { nom: "Immunité", attribut: "robustesse", passif: true },
  // Vigueur
  { nom: "Charge", attribut: "vigueur", passif: false },
  { nom: "Effort", attribut: "vigueur", passif: false },
  { nom: "Escalade", attribut: "vigueur", passif: false },
  { nom: "Lancer", attribut: "vigueur", passif: false },
  { nom: "Musculation", attribut: "vigueur", passif: true, interditAutomo: true },
  { nom: "Réflexes", attribut: "vigueur", passif: true }
];

/**
 * Les 5 maladies spatiales et leurs effets mécaniques.
 */
export const MALADIES_REF = {
  fragiliteOsseuse: {
    key: "fragiliteOsseuse",
    label: "Fragilité osseuse",
    virulence: 14,
    effetCourt: "Rés. Phys. ÷ 2, Seuil de Blessure ÷ 2"
  },
  grippeMartienne: {
    key: "grippeMartienne",
    label: "Grippe martienne",
    virulence: 12,
    adversiteAttributs: ["vigueur", "maitrise"],
    effetCourt: "▼ actions Vigueur et Maîtrise"
  },
  ivresseCosmique: {
    key: "ivresseCosmique",
    label: "Ivresse cosmique",
    virulence: 14,
    adversiteAttributs: ["discernement", "prestance"],
    effetCourt: "▼ actions Discernement et Prestance"
  },
  pneumopathieSpatiale: {
    key: "pneumopathieSpatiale",
    label: "Pneumopathie spatiale",
    virulence: 16,
    adversiteAttributs: ["caractere", "robustesse"],
    effetCourt: "▼ actions Caractère et Robustesse"
  },
  malDesRayons: {
    key: "malDesRayons",
    label: "Mal des rayons",
    virulence: 18,
    effetCourt: "Gains de PV (soins/repos) ÷ 2"
  }
};

/**
 * Table des Blessures localisées (1d10).
 */
export const BLESSURES_TABLE = [
  { min: 1, max: 2, key: "brasGauche", label: "Bras gauche", effet: "▼ sur les actions utilisant ce bras (2 bras = Hors de combat ; 2× même bras = perte du membre + Inconscient sauf Caractère)." },
  { min: 3, max: 4, key: "brasDroit", label: "Bras droit", effet: "▼ sur les actions utilisant ce bras (2 bras = Hors de combat ; 2× même bras = perte du membre + Inconscient sauf Caractère)." },
  { min: 5, max: 6, key: "jambeGauche", label: "Jambe gauche", effet: "Rapidité ÷ 2 (2 jambes = Immobilisé ; 2× même jambe = perte du membre + Inconscient sauf Caractère)." },
  { min: 7, max: 8, key: "jambeDroite", label: "Jambe droite", effet: "Rapidité ÷ 2 (2 jambes = Immobilisé ; 2× même jambe = perte du membre + Inconscient sauf Caractère)." },
  { min: 9, max: 9, key: "thorax", label: "Thorax", effet: "Renversé + Rapidité ÷ 2 (2e blessure au thorax = État critique)." },
  { min: 10, max: 10, key: "tete", label: "Tête", effet: "▼ sur toutes les actions jusqu'à guérison (2e blessure à la tête = État critique)." }
];

/**
 * Table d'endommagement d'équipement sur attaque Majeure / Spectaculaire (1d8).
 */
export const ENDOMMAGEMENT_EQUIPEMENT_TABLE = [
  { min: 1, max: 4, key: "rien", label: "Aucun équipement endommagé" },
  { min: 5, max: 6, key: "armure", label: "Armure endommagée (perd son CP ; Capacités d'armure conservées)" },
  { min: 7, max: 7, key: "arme", label: "Arme équipée endommagée (▼ sur ses jets de dégâts)" },
  { min: 8, max: 8, key: "objet", label: "Objet d'inventaire endommagé (▼ à l'utilisation)" }
];

/**
 * Table des Primes : DD Chasseurs de primes + Modificateurs sociaux.
 */
export function getPrimeChasseurDD(prime) {
  const p = Number(prime || 0);
  if (p < 2000) return 20;
  if (p < 5000) return 18;
  if (p < 10000) return 16;
  if (p < 20000) return 14;
  if (p < 30000) return 12;
  if (p < 40000) return 10;
  if (p < 50000) return 8;
  if (p < 70000) return 6;
  if (p < 100000) return 4;
  return 2;
}

export function getPrimeSocialMods(prime) {
  const p = Number(prime || 0);
  if (p < 5000) {
    return {
      caractere: { citoyen: 0, unionSolaire: 0, loi: 0, pirate: 0 },
      prestance: { citoyen: 0, unionSolaire: 0, loi: 0, pirate: 0 }
    };
  }
  if (p < 10000) {
    return {
      caractere: { citoyen: 0, unionSolaire: 0, loi: 1, pirate: 0 },
      prestance: { citoyen: 0, unionSolaire: -2, loi: -1, pirate: 1 }
    };
  }
  if (p < 50000) {
    return {
      caractere: { citoyen: 3, unionSolaire: 1, loi: 2, pirate: 0 },
      prestance: { citoyen: -1, unionSolaire: -3, loi: -2, pirate: 2 }
    };
  }
  if (p < 100000) {
    return {
      caractere: { citoyen: 4, unionSolaire: 2, loi: 3, pirate: 1 },
      prestance: { citoyen: -2, unionSolaire: -4, loi: -3, pirate: 3 }
    };
  }
  return {
    caractere: { citoyen: 5, unionSolaire: 3, loi: 4, pirate: 2 },
    prestance: { citoyen: -3, unionSolaire: -5, loi: -4, pirate: 4 }
  };
}

/**
 * Les 13 Actions de Bord (Phase 1 — Navires).
 */
export const ACTIONS_DE_BORD = [
  { key: "analyser", label: "Analyser un signal", capacite: "Systèmes", attribut: "discernement", poste: "communications", ddHint: "Brouillage cible", effet: "Obtient des renseignements selon DR." },
  { key: "feu", label: "Faire feu avec un module", capacite: "Artillerie", attribut: "discernement", poste: "artillerie", ddHint: "Résistance (+ Bouclier) cible", effet: "Tire avec un module d'armement (1/tour/module)." },
  { key: "interscissionUrgence", label: "Interscission d'urgence", capacite: "Navigation spatiale", attribut: "discernement", poste: "capitaine", ddHint: "Brouillage ennemi max", effet: "Saut aveugle 0,1 UA + 1 Avarie GIST auto." },
  { key: "larguerModule", label: "Larguer un module", capacite: "Mécanique", attribut: "maitrise", poste: "machine", ddHint: "Complexité module", effet: "Crée un obstacle au contact et retire le module." },
  { key: "optimiserBoucliers", label: "Optimiser les boucliers", capacite: "Systèmes", attribut: "discernement", poste: "communications", ddHint: "Boucliers × 3", effet: "Bouclier +4 jusqu'au prochain tour." },
  { key: "ordreGeneral", label: "Ordre général", capacite: "", attribut: "", poste: "capitaine", ddHint: "Réussite auto", auto: true, effet: "Les PJ en Phase 3 suivant l'ordre gagnent ▲." },
  { key: "piraterBoucliers", label: "Pirater les boucliers", capacite: "Systèmes", attribut: "discernement", poste: "communications", ddHint: "Brouillage cible", effet: "Désactive les boucliers de la cible jusqu'au prochain tour." },
  { key: "positionDefensive", label: "Position défensive", capacite: "Pilotage", attribut: "caractere", poste: "timonerie", ddHint: "Maniabilité navire", effet: "Résistance +4 jusqu'au prochain tour." },
  { key: "positionOffensive", label: "Position offensive", capacite: "Pilotage", attribut: "caractere", poste: "timonerie", ddHint: "Maniabilité navire", effet: "Les 2 prochaines attaques du navire gagnent ▲." },
  { key: "pousserMoteurs", label: "Pousser les moteurs", capacite: "Mécanique", attribut: "maitrise", poste: "machine", ddHint: "Rapidité navire", effet: "Rapidité +4 et déplacement de 2 Degrés en fin de tour." },
  { key: "reinitialiserOrdinav", label: "Réinitialiser l'ordinav", capacite: "Systèmes", attribut: "discernement", poste: "communications", ddHint: "Ordinav × 2", effet: "Relance un ordinav HS en 2 tours." },
  { key: "surcadencerModule", label: "Surcadencer un module", capacite: "Mécanique", attribut: "maitrise", poste: "machine", ddHint: "Complexité module", effet: "+4 aux jets du module ce tour ; 1 sur 1d6 = 1 Avarie." },
  { key: "utiliserModule", label: "Utiliser un module", capacite: "Systèmes", attribut: "discernement", poste: "communications", ddHint: "Complexité module", effet: "Active un module utilitaire (1/tour/module)." }
];

/**
 * Les 7 Manœuvres d'Astronefs individuels (Phase 2).
 */
export const MANOEUVRES_ASTRONEF = [
  { key: "esquiver", label: "Esquiver les attaques", capacite: "Pilotage", attribut: "caractere", ddType: "maniabilite", effet: "2 prochaines attaques ennemies subissent ▼." },
  { key: "frappeChirurgicale", label: "Frappe chirurgicale (vs Navire)", capacite: "Pilotage", attribut: "caractere", ddType: "rapiditeCible", effet: "Seuil d'Avarie du navire ciblé -4." },
  { key: "defensive", label: "Manœuvre défensive", capacite: "Pilotage", attribut: "caractere", ddType: "maniabilite", effet: "Résistance +4." },
  { key: "offensive", label: "Manœuvre offensive", capacite: "Pilotage", attribut: "caractere", ddType: "maniabilite", effet: "2 prochaines attaques gagnent ▲." },
  { key: "pousserMoteurs", label: "Pousser les moteurs", capacite: "Pilotage", attribut: "caractere", ddType: "rapidite", effet: "Rapidité +4." },
  { key: "tirsLies", label: "Tirs liés", capacite: "", attribut: "", auto: true, effet: "Cumule les CD de 2 armes liées (n'annule pas la manœuvre précédente)." },
  { key: "utiliserModule", label: "Utiliser un module", capacite: "Systèmes", attribut: "discernement", ddType: "complexite", effet: "Active un module utilitaire (1/tour/module)." }
];

/**
 * Table d'Avaries spatiales (1d10).
 */
export const AVARIES_TABLE = [
  { min: 1, max: 4, key: "moduleEndommage", label: "Module endommagé", effet: "Module aléatoire subit ▼ (2e avarie = détruit)." },
  { min: 5, max: 5, key: "moduleDetruit", label: "Module détruit", effet: "Module aléatoire détruit (à remplacer)." },
  { min: 6, max: 8, key: "moteurHS", label: "Moteur hors service", effet: "Moteur aléatoire HS (perd Rapidité & Bouclier). Si tous HS = immobilisé (▲ contre lui)." },
  { min: 9, max: 9, key: "gistEndommage", label: "GIST endommagé", effet: "▼ sur les interscissions (2e avarie = HS ; +1 avarie tolérée pour GIST militaire)." },
  { min: 10, max: 10, key: "brecheCoque", label: "Brèche dans la coque", effet: "Résistance ÷ 2 et Seuil d'Avarie ÷ 2 (2e brèche = vaisseau hors de combat)." }
];

/**
 * Équipages PNJ pour les navires ennemis (6 factions × 5 capacités d'officiers).
 */
export const EQUIPAGES_PNJ = {
  contrebandiers: { label: "Contrebandiers", Commandement: 3, Artillerie: 2, "Mécanique": 2, Pilotage: 3, "Systèmes": 3 },
  chasseursPrimes: { label: "Chasseurs de primes", Commandement: 4, Artillerie: 3, "Mécanique": 3, Pilotage: 3, "Systèmes": 4 },
  corsaires: { label: "Corsaires", Commandement: 4, Artillerie: 3, "Mécanique": 3, Pilotage: 4, "Systèmes": 3 },
  empireJovien: { label: "Empire Jovien", Commandement: 4, Artillerie: 4, "Mécanique": 4, Pilotage: 3, "Systèmes": 4 },
  marchands: { label: "Marchands", Commandement: 3, Artillerie: 2, "Mécanique": 3, Pilotage: 3, "Systèmes": 2 },
  sun: { label: "Solar Union Navy (SUN)", Commandement: 5, Artillerie: 4, "Mécanique": 3, Pilotage: 4, "Systèmes": 3 }
};

export const EQUIPAGES_EXPERIENCE = {
  standard: { label: "Standard (+0)", bonus: 0 },
  soude: { label: "Soudé (+1)", bonus: 1 },
  chevronne: { label: "Chevronné (+2)", bonus: 2 },
  veteran: { label: "Vétéran (+3)", bonus: 3 }
};
