/**
 * Variantes corporatistes (Armes, Armures, Moteurs) — données mécaniques uniquement.
 */

export const VARIANTES_ARMES = {
  "": { key: "", label: "Standard", costMult: 1, cdMod: 0, compMod: 0, resPhysMod: 0, fortuneAttaque: false, adversiteNonCyborg: false, resume: "Modèle standard." },
  buccaneer: {
    key: "buccaneer",
    label: "Buccaneer Co-Operative",
    costMult: 0.8,
    cdMod: -1,
    compMod: -2,
    resPhysMod: 0,
    fortuneAttaque: false,
    adversiteNonCyborg: false,
    resume: "CD -1, Complexité -2, Coût -20 %."
  },
  hatsukaze: {
    key: "hatsukaze",
    label: "Hatsukaze Heavy Industries",
    costMult: 2.0,
    cdMod: -2,
    compMod: 0,
    resPhysMod: 0,
    fortuneAttaque: true,
    adversiteNonCyborg: false,
    resume: "CD -2 (min 1d8), ▲ à l'attaque, Coût ×2."
  },
  sabre: {
    key: "sabre",
    label: "Sabre Industries",
    costMult: 1.2,
    cdMod: 0,
    compMod: 0,
    resPhysMod: -2,
    fortuneAttaque: false,
    adversiteNonCyborg: false,
    resume: "-2 Rés. Phys. cible, Coût +20 %."
  },
  zeta: {
    key: "zeta",
    label: "Zeta Technologies",
    costMult: 1.5,
    cdMod: 1,
    compMod: 0,
    resPhysMod: 0,
    fortuneAttaque: false,
    adversiteNonCyborg: true,
    resume: "CD +1, ▼ pour non-cyborgs, antivol (DD 16), Coût +50 %."
  }
};

export const VARIANTES_ARMURES = {
  "": { key: "", label: "Standard", costMult: 1, cpMod: 0, compMod: 0, prestanceMod: 0, carrureMod: 0, rapiditeMod: 0, cyborgCompletOnly: false, resume: "Modèle standard." },
  buccaneer: {
    key: "buccaneer",
    label: "Buccaneer Co-Operative",
    costMult: 0.8,
    cpMod: -1,
    compMod: -2,
    prestanceMod: 0,
    carrureMod: 0,
    rapiditeMod: 0,
    cyborgCompletOnly: false,
    resume: "CP -1, Complexité -2, Coût -20 %."
  },
  monarch: {
    key: "monarch",
    label: "Monarch Manufacture",
    costMult: 1.5,
    cpMod: 0,
    compMod: 0,
    prestanceMod: 2,
    carrureMod: 0,
    rapiditeMod: 0,
    cyborgCompletOnly: false,
    resume: "+2 aux jets de Prestance, Coût +50 %."
  },
  nomad: {
    key: "nomad",
    label: "Nomad Engineering",
    costMult: 1.2,
    cpMod: 0,
    compMod: 0,
    prestanceMod: 0,
    carrureMod: -1,
    rapiditeMod: 0,
    cyborgCompletOnly: false,
    resume: "Gain de Carrure -1 (si applicable), Coût +20 %."
  },
  primus: {
    key: "primus",
    label: "Primus Cybernetics",
    costMult: 2.0,
    cpMod: 1,
    compMod: 0,
    prestanceMod: 0,
    carrureMod: 0,
    rapiditeMod: -1, // réduit le malus de rapidité de 1 (soit +1 Rapidité si armure pénalisante)
    cyborgCompletOnly: true,
    resume: "Cyborgs complets : CP +1, malus Rapidité réduit de 1, Coût ×2."
  }
};

export const VARIANTES_MOTEURS = {
  "": { key: "", label: "Standard", costMult: 1, rapiditeMod: 0, bouclierMod: 0, seuilAvarieMod: 0, resume: "Modèle standard." },
  albatros: {
    key: "albatros",
    label: "Albatros Interplanetary",
    costMult: 1.2,
    rapiditeMod: 1,
    bouclierMod: 0,
    seuilAvarieMod: 0,
    resume: "Rapidité +1, Coût +20 %."
  },
  antares: {
    key: "antares",
    label: "Antarès Astronautics",
    costMult: 1.5,
    rapiditeMod: 2,
    bouclierMod: 0,
    seuilAvarieMod: -1,
    resume: "Rapidité +2, Seuil d'Avarie -1, Coût +50 %."
  },
  buccaneer: {
    key: "buccaneer",
    label: "Buccaneer Co-Operative",
    costMult: 0.7,
    rapiditeMod: -2,
    bouclierMod: 0,
    seuilAvarieMod: 0,
    resume: "Rapidité -2, Coût -30 %."
  },
  nomad: {
    key: "nomad",
    label: "Nomad Engineering",
    costMult: 1.0,
    rapiditeMod: -1,
    bouclierMod: 1,
    seuilAvarieMod: 2,
    resume: "Rapidité -1, Bouclier +1, Seuil d'Avarie +2."
  }
};

export function getVarianteArme(key) {
  return VARIANTES_ARMES[key || ""] || VARIANTES_ARMES[""];
}

export function getVarianteArmure(key) {
  return VARIANTES_ARMURES[key || ""] || VARIANTES_ARMURES[""];
}

export function getVarianteMoteur(key) {
  return VARIANTES_MOTEURS[key || ""] || VARIANTES_MOTEURS[""];
}
