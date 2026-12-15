const { ArrayField, BooleanField, HTMLField, NumberField, SchemaField, StringField } = foundry.data.fields;

/**
 * Bloc de modificateurs structurés partagé entre Origines, Antécédents et Traits
 * pour automatiser les calculs dérivés sans parsing fragile par nom.
 */
function creerModifiersSchema() {
  return new SchemaField({
    attributs: new SchemaField({
      caractere: new NumberField({ initial: 0, integer: true }),
      discernement: new NumberField({ initial: 0, integer: true }),
      maitrise: new NumberField({ initial: 0, integer: true }),
      prestance: new NumberField({ initial: 0, integer: true }),
      robustesse: new NumberField({ initial: 0, integer: true }),
      vigueur: new NumberField({ initial: 0, integer: true }),
      fortune: new NumberField({ initial: 0, integer: true })
    }),
    secondaires: new SchemaField({
      pv: new NumberField({ initial: 0, integer: true }),
      rdc: new NumberField({ initial: 0, integer: true }),
      carrure: new NumberField({ initial: 0, integer: true }),
      rapidite: new NumberField({ initial: 0, integer: true }),
      resPhys: new NumberField({ initial: 0, integer: true }),
      esquive: new NumberField({ initial: 0, integer: true }),
      resMent: new NumberField({ initial: 0, integer: true }),
      aplomb: new NumberField({ initial: 0, integer: true }),
      sb: new NumberField({ initial: 0, integer: true })
    }),
    fortuneAttributs: new ArrayField(new StringField({ initial: "" })),
    adversiteAttributs: new ArrayField(new StringField({ initial: "" })),
    fortuneCapacites: new ArrayField(new StringField({ initial: "" })),
    adversiteCapacites: new ArrayField(new StringField({ initial: "" })),
    budgetCapacites: new NumberField({ initial: 0, integer: true }),
    prime: new NumberField({ initial: 0, min: 0, integer: true })
  });
}

/**
 * Classe mère des objets physiques portables par un personnage.
 */
export class ObjetPhysiqueData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      description: new HTMLField({ initial: "" }),
      quantite: new NumberField({ initial: 1, min: 0, integer: true }),
      cases: new NumberField({ initial: 1, min: 0, integer: true }), // 1 case par défaut
      complexite: new NumberField({ initial: 10, min: 0, integer: true }),
      prix: new NumberField({ initial: 0, min: 0, integer: true }),
      equipe: new BooleanField({ initial: false }),
      endommage: new BooleanField({ initial: false })
    };
  }
}

export class OrigineData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      cout: new NumberField({ initial: 2, min: 0, integer: true }),
      estAutomo: new BooleanField({ initial: false }),
      estShahmarane: new BooleanField({ initial: false }),
      capacitesOffertes: new ArrayField(new StringField({ initial: "" })),
      modifiers: creerModifiersSchema(),
      description: new HTMLField({ initial: "" })
    };
  }
}

export class AntecedentData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      cout: new NumberField({ initial: 2, min: 0, integer: true }),
      prime: new NumberField({ initial: 2000, min: 0, integer: true }),
      automoUniquement: new BooleanField({ initial: false }),
      budgetDepartFixe: new NumberField({ initial: 0, min: 0, integer: true }), // ex. 100 pour Sans-papiers
      capacitesOffertes: new ArrayField(new StringField({ initial: "" })),
      capaciteChoix: new ArrayField(new StringField({ initial: "" })),
      modifiers: creerModifiersSchema(),
      description: new HTMLField({ initial: "" })
    };
  }
}

export class TraitData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      categorie: new StringField({ initial: "positif" }), // positif | negatif
      cout: new NumberField({ initial: 2, integer: true }), // négatif possible
      parametre: new StringField({ initial: "" }), // ex. Attribut pour Handicap, Objet pour Angoisses
      cleMecanique: new StringField({ initial: "" }), // ex. artificiel, ambidextre, poissard, athletique, sciatique...
      modifiers: creerModifiersSchema(),
      description: new HTMLField({ initial: "" })
    };
  }
}

export class CapaciteData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      valeur: new NumberField({ initial: 1, min: 0, max: 12, integer: true }),
      attributLie: new StringField({ initial: "caractere" }),
      passif: new BooleanField({ initial: false }),
      fortune: new BooleanField({ initial: false }),
      adversite: new BooleanField({ initial: false }),
      specialisation: new StringField({ initial: "" }), // Fabrication / Divertissement
      deplombe: new BooleanField({ initial: false }), // Automo : plafond levé de 6 à 12
      description: new HTMLField({ initial: "" })
    };
  }
}

export class ArmeData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      sousType: new StringField({ initial: "energie" }), // energie | projectile | explosive | jet | melee
      cd: new StringField({ initial: "1d8+1" }),
      mains: new StringField({ initial: "1M" }), // 1M | 2M
      nonLethal: new BooleanField({ initial: false }),
      porteeMin: new NumberField({ initial: 0, min: 0, integer: true }),
      porteeMoy: new NumberField({ initial: 20, min: 0, integer: true }),
      porteeMax: new NumberField({ initial: 40, min: 0, integer: true }),
      typeMunition: new StringField({ initial: "aucune" }), // aucune | chargeur | explosive
      tirsMax: new NumberField({ initial: 0, min: 0, integer: true }),
      tirsActuels: new NumberField({ initial: 0, min: 0, integer: true }),
      variante: new StringField({ initial: "" }), // "" | buccaneer | hatsukaze | sabre | zeta
      amelioration: new NumberField({ initial: 0, min: 0, max: 3, integer: true }),
      fetiche: new BooleanField({ initial: false }),
      effet: new StringField({ initial: "" })
    };
  }
}

export class ArmureData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      categorie: new StringField({ initial: "legere" }), // legere | lourde
      cp: new NumberField({ initial: 1, min: 0, integer: true }),
      modRapidite: new NumberField({ initial: 0, integer: true }),
      modCarrure: new NumberField({ initial: 0, integer: true }),
      restriction: new StringField({ initial: "tous" }), // tous | organique | mecanique
      estScaphandre: new BooleanField({ initial: false }),
      oxygeneActuel: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
      oxygeneMax: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
      variante: new StringField({ initial: "" }), // "" | buccaneer | monarch | nomad | primus
      amelioration: new NumberField({ initial: 0, min: 0, max: 3, integer: true }),
      styleUnique: new BooleanField({ initial: false }),
      effet: new StringField({ initial: "" })
    };
  }
}

export class AccessoireData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      cp: new NumberField({ initial: 0, min: 0, integer: true }),
      modRapidite: new NumberField({ initial: 0, integer: true }),
      modCarrure: new NumberField({ initial: 0, integer: true }),
      compatibleArmure: new StringField({ initial: "toutes" }), // toutes | legere
      casesBonusInventaire: new NumberField({ initial: 0, integer: true }),
      doubleInventaire: new BooleanField({ initial: false }), // ex. Blouse à poches
      estScaphandre: new BooleanField({ initial: false }),
      oxygeneActuel: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
      oxygeneMax: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
      effet: new StringField({ initial: "" })
    };
  }
}

export class ActivableData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      capaciteLiee: new StringField({ initial: "Systèmes" }),
      attributRepli: new StringField({ initial: "discernement" }),
      ddActivation: new NumberField({ initial: 0, min: 0, integer: true }), // 0 = ceil(complexite / 2)
      tempsRecharge: new StringField({ initial: "" }),
      modCarrure: new NumberField({ initial: 0, integer: true }),
      effet: new StringField({ initial: "" })
    };
  }
}

export class ConsommableData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      sousType: new StringField({ initial: "medicament" }), // medicament | drogue | alcool | nourriture | autre
      toxicite: new NumberField({ initial: 0, min: 0, integer: true }),
      pouvoirAddictogene: new NumberField({ initial: 0, min: 0, integer: true }),
      duree: new StringField({ initial: "1 heure" }),
      charges: new NumberField({ initial: 1, min: 0, integer: true }),
      chargesMax: new NumberField({ initial: 1, min: 1, integer: true }),
      soinPV: new StringField({ initial: "" }), // ex. "1d8+2" ou "4"
      effet: new StringField({ initial: "" })
    };
  }
}

export class MaterielData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      capaciteLiee: new StringField({ initial: "" }),
      estMatierePremiere: new BooleanField({ initial: false }),
      usages: new NumberField({ initial: 3, min: 0, integer: true }),
      usagesMax: new NumberField({ initial: 3, min: 0, integer: true }),
      illimite: new BooleanField({ initial: false })
    };
  }
}

export class MunitionData extends ObjetPhysiqueData {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      typeMunition: new StringField({ initial: "chargeur" }), // chargeur | explosive
      effet: new StringField({ initial: "" })
    };
  }
}

export class CargaisonData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      sousType: new StringField({ initial: "conteneur" }), // conteneur | carburant
      typeCarburant: new StringField({ initial: "" }), // "" | helium3 | deuterium
      gabarit: new StringField({ initial: "caisse" }), // unite(1) | coffre(10) | caisse(100) | equipement(500) | grand(1000) | tresGrand(10000)
      espaceUnitaire: new NumberField({ initial: 100, min: 1, integer: true }),
      quantite: new NumberField({ initial: 1, min: 0, integer: true }),
      prixUnitaire: new NumberField({ initial: 0, min: 0, integer: true }),
      description: new HTMLField({ initial: "" })
    };
  }
}
