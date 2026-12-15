/**
 * Constantes globales et utilitaires communs pour La Bannière de la Liberté (Foundry V13–V14).
 */

export const SYSTEM_ID = "la-banniere-de-la-liberte";
export const SYSTEM_TITLE = "La Bannière de la Liberté";
export const SYSTEM_PATH = `systems/${SYSTEM_ID}`;
export const SOCKET_NAME = `system.${SYSTEM_ID}`;
export const CSS_CLASS = "bdl";
export const CURRENCY_SYMBOL = "¤";
export const CURRENCY_NAME = "Solars";

/**
 * Règle des arrondis du Moteur 3d (La Bannière de la Liberté) :
 * toute division ou multiplication fractionnaire est arrondie à l'entier supérieur.
 */
export function ceilDiv(value, divisor) {
  if (!divisor) return 0;
  return Math.ceil(Number(value || 0) / Number(divisor));
}

export function ceilMult(value, factor) {
  return Math.ceil(Number(value || 0) * Number(factor));
}

/**
 * Normalise une chaîne pour comparaisons insensibles à la casse et aux accents.
 */
export function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Les 7 Attributs dans l'ordre officiel de la fiche.
 */
export const ATTRIBUTS = {
  caractere: { key: "caractere", label: "Caractère", short: "CAR", linked: "Aplomb, Rés. Ment." },
  discernement: { key: "discernement", label: "Discernement", short: "DIS", linked: "Aplomb, Esquive" },
  maitrise: { key: "maitrise", label: "Maîtrise", short: "MAÎ", linked: "Esquive, Rapidité" },
  prestance: { key: "prestance", label: "Prestance", short: "PRE", linked: "Carrure, Rés. Ment." },
  robustesse: { key: "robustesse", label: "Robustesse", short: "ROB", linked: "Carrure, PV, Rés. Phys., SB" },
  vigueur: { key: "vigueur", label: "Vigueur", short: "VIG", linked: "PV, RDC, Rapidité, Rés. Phys., SB" },
  fortune: { key: "fortune", label: "Fortune", short: "FOR", linked: "RDC, Dés de Fortune", isFortune: true }
};

export const ATTRIBUT_LIST = Object.values(ATTRIBUTS);
export const BASE_ATTRIBUT_KEYS = ["caractere", "discernement", "maitrise", "prestance", "robustesse", "vigueur"];
export const ALL_ATTRIBUT_KEYS = [...BASE_ATTRIBUT_KEYS, "fortune"];

/**
 * Degrés de distance du combat spatial (5 niveaux).
 */
export const DEGRES_DISTANCE = {
  contact: { key: "contact", label: "Contact" },
  courte: { key: "courte", label: "Courte distance" },
  moyenne: { key: "moyenne", label: "Moyenne distance" },
  longue: { key: "longue", label: "Longue distance" },
  tresLongue: { key: "tresLongue", label: "Très longue distance" }
};

/**
 * Catégories de vaisseaux et véhicules.
 */
export const VAISSEAU_CATEGORIES = {
  navire: "Navire",
  astronef: "Astronef individuel",
  planetaire: "Véhicule planétaire",
  autre: "Autre (stationnaire / convoi)"
};

export const NAVIRE_TAILLES = {
  tresPetite: { label: "Très petite (< 20 m)", cale: 100, modules: "2–3", hangars: 0, equipage: "1–4" },
  petite: { label: "Petite (20–50 m)", cale: 250, modules: "3–4", hangars: 2, equipage: "3–8" },
  moyenne: { label: "Moyenne (50–100 m)", cale: 2000, modules: "4–6", hangars: 10, equipage: "8–50" },
  grande: { label: "Grande (100–300 m)", cale: 20000, modules: "6–8", hangars: 30, equipage: "50–300" },
  tresGrande: { label: "Très grande (> 300 m)", cale: 50000, modules: "8–10", hangars: 60, equipage: "100–500" }
};

/**
 * Sous-types d'armes personnelles.
 */
export const ARME_SOUS_TYPES = {
  energie: "Arme à énergie",
  projectile: "Arme à projectiles",
  explosive: "Arme à munitions explosives",
  jet: "Arme de jet",
  melee: "Arme de mêlée"
};

/**
 * Types de modules d'armement spatiaux.
 */
export const MODULE_ARMEMENT_TYPES = {
  ball: { key: "ball", short: "Ball.", label: "Balistique (Bouclier ×2, Seuil d'Avarie ÷2)" },
  em: { key: "em", short: "EM", label: "Électromagnétique (0 PS, Ordinav HS 2 tours, Brouillage ÷2)" },
  fihf: { key: "fihf", short: "FIHF", label: "FIHF (▼ contre Navires)" },
  flip: { key: "flip", short: "FLIP", label: "FLIP (▼ contre Astronefs individuels)" },
  part: { key: "part", short: "Part.", label: "Particules (Ignore les Boucliers)" }
};

/**
 * Types de moteurs spatiaux / planétaires.
 */
export const MOTEUR_SOUS_TYPES = {
  gist: "GIST (Interscission)",
  longCourrier: "Moteur long-courrier",
  spatioreacteur: "Spatioréacteur (AI)",
  planetaire: "Moteur planétaire"
};

/**
 * Niveaux de gravité.
 */
export const GRAVITE_MODES = {
  "1g": { label: "Gravité terrestre (1G)", sprintFactor: 1, sautFactor: 1, canSprint: true, canJump: true },
  faible: { label: "Faible gravité (< 1G)", sprintFactor: 0.5, sautFactor: 2, canSprint: true, canJump: true },
  forte: { label: "Forte gravité (> 1G)", sprintFactor: 0.5, sautFactor: 0, canSprint: true, canJump: false },
  "0g": { label: "Apesanteur totale (0G)", sprintFactor: 0, sautFactor: 3, canSprint: false, canJump: true }
};

/**
 * Niveaux de radiations (réduction PV max toutes les 48 h).
 */
export const RADIATION_NIVEAUX = {
  aucune: { label: "Aucune", malus: 0 },
  faible: { label: "Faible (-1 PV max / 48 h)", malus: 1 },
  moyen: { label: "Moyen (-2 PV max / 48 h)", malus: 2 },
  fort: { label: "Fort (-4 PV max / 48 h)", malus: 4 },
  mortel: { label: "Mortel (-6 PV max / 48 h)", malus: 6 }
};
