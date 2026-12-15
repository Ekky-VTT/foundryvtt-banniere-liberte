/**
 * Règles mécaniques de création de personnage (9 étapes — La Bannière de la Liberté).
 * Contient uniquement les paramètres chiffrés et noms de référence (aucun texte narratif du livre).
 * Les compendiums externes (ex. futur module d'import PDF) surchargent/complètent ces préréglages automatiquement.
 */

export const CREATION_BUDGETS = {
  attributBase: 2,
  attributPoints: 6,
  attributMax: 4,
  traitPoints: 8,
  minExtraTraits: 2,
  maxUnusedTraitPointsToSolars: 2,
  solarsPerUnusedTraitPoint: 100,
  capacitePoints: 10,
  capaciteMaxSpend: 3,
  maxCapacitesCount: 10,
  baseSolars: 200,
  pvMaxPJ: 20,
  rdcMaxPJ: 8
};

/**
 * Préréglages mécaniques des 10 Origines (fallback si aucun pack d'Origines n'est chargé).
 */
export const ORIGINES_PRESETS = [
  { name: "Automo", cout: 2, estAutomo: true, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: {}, secondaires: {}, budgetCapacites: 0, prime: 0 } },
  { name: "Cythéréen", cout: 2, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: { discernement: 1 }, secondaires: {}, budgetCapacites: -2, prime: 0 } },
  { name: "Jovien", cout: 2, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: { caractere: -1, maitrise: 1 }, secondaires: {}, budgetCapacites: 0, prime: 0 } },
  { name: "Martien", cout: 2, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: { vigueur: -1, caractere: 1 }, secondaires: {}, budgetCapacites: 0, prime: 0 } },
  { name: "Mercurien", cout: 2, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: { prestance: -1, robustesse: 1 }, secondaires: {}, budgetCapacites: 0, prime: 0 } },
  { name: "Origine inconnue", cout: 0, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: {}, secondaires: {}, budgetCapacites: -2, prime: 0 } },
  { name: "Shâhmârâne", cout: 2, estAutomo: false, estShahmarane: true, capacitesOffertes: ["Fascination"], modifiers: { attributs: { maitrise: -1, prestance: 1 }, secondaires: {}, budgetCapacites: 0, prime: 10000 } },
  { name: "Stellarien", cout: 2, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: { robustesse: -1 }, secondaires: {}, budgetCapacites: 2, prime: 0 } },
  { name: "Terrien", cout: 0, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: {}, secondaires: {}, budgetCapacites: 0, prime: 0 } },
  { name: "Titanien", cout: 2, estAutomo: false, estShahmarane: false, capacitesOffertes: [], modifiers: { attributs: { discernement: -1, vigueur: 1 }, secondaires: {}, budgetCapacites: 0, prime: 0 } }
];

/**
 * Préréglages mécaniques des 15 Antécédents (fallback si aucun pack d'Antécédents n'est chargé).
 */
export const ANTECEDENTS_PRESETS = [
  { name: "Conspiration", cout: 2, prime: 2000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Discrétion", "Observation"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: {} } },
  { name: "Contrebande", cout: 2, prime: 2000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Intimidation", "Marchandage"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: {} } },
  { name: "Coups et blessures", cout: 2, prime: 2000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: [], capaciteChoix: ["Armes à distance", "Armes de mêlée"], modifiers: { attributs: {}, secondaires: { aplomb: 2 } } },
  { name: "Déplombé", cout: 3, prime: 3000, automoUniquement: true, budgetDepartFixe: 0, capacitesOffertes: [], capaciteChoix: [], modifiers: { attributs: {}, secondaires: {} } },
  { name: "Désertion", cout: 4, prime: 4000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Débrouille"], capaciteChoix: ["Armes à distance", "Artillerie"], modifiers: { attributs: {}, secondaires: { resPhys: 2 } } },
  { name: "Flibuste spatiale", cout: 5, prime: 5000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Navigation spatiale", "Déplacements en apesanteur"], capaciteChoix: ["Armes de mêlée", "Artillerie"], modifiers: { attributs: {}, secondaires: { aplomb: 2 } } },
  { name: "Injure publique", cout: 1, prime: 1000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Provocation"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { aplomb: 1 } } },
  { name: "Intrusion", cout: 1, prime: 1000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Escalade"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { esquive: 1 } } },
  { name: "Mécanisation non homologuée", cout: 4, prime: 4000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: [], capaciteChoix: [], modifiers: { attributs: { prestance: 1, robustesse: 1, vigueur: 1 }, secondaires: {} } },
  { name: "Médecine illégale", cout: 3, prime: 3000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Dextérité", "Médecine"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { aplomb: 1 } } },
  { name: "Pilotage sans permis", cout: 3, prime: 3000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Pilotage", "Réflexes"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: {} } },
  { name: "Pirate informatique", cout: 3, prime: 3000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Systèmes"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { resMent: 2 } } },
  { name: "Rébellion", cout: 3, prime: 3000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: [], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { aplomb: 2, resMent: 2 } } },
  { name: "Sans-papiers", cout: 1, prime: 1000, automoUniquement: false, budgetDepartFixe: 100, capacitesOffertes: ["Discrétion", "Débrouille"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { esquive: 2 } } },
  { name: "Vol qualifié", cout: 1, prime: 1000, automoUniquement: false, budgetDepartFixe: 0, capacitesOffertes: ["Dextérité"], capaciteChoix: [], modifiers: { attributs: {}, secondaires: { esquive: 1 } } }
];

/**
 * Trait automatique octroyé par l'Origine Automo.
 */
export const TRAIT_ARTIFICIEL_DATA = {
  name: "Artificiel",
  type: "trait",
  img: "icons/svg/clockwork.svg",
  system: {
    categorie: "positif",
    cout: 0,
    cleMecanique: "artificiel",
    modifiers: {
      secondaires: { resPhys: 6, sb: 4 }
    },
    description: ""
  }
};

/**
 * Objets gratuits par défaut (0 case).
 */
export const DEFAULT_COMMUNICATOR = {
  name: "Communicateur",
  type: "accessoire",
  img: "icons/svg/sound.svg",
  system: {
    cases: 0,
    equipe: true,
    prix: 0,
    complexite: 10,
    effet: "Liaison avec l'équipage et l'ordinav du vaisseau."
  }
};
