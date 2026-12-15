const { ArrayField, BooleanField, HTMLField, NumberField, SchemaField, StringField } = foundry.data.fields;

/**
 * Moteur de vaisseau / véhicule (GIST, Long-courrier, Spatioréacteur, Planétaire).
 */
export class MoteurData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      sousType: new StringField({ initial: "longCourrier" }), // gist | longCourrier | spatioreacteur | planetaire
      tech: new StringField({ initial: "helium3" }), // aucune | helium3 | antimatiere
      role: new StringField({ initial: "principal" }), // principal | secondaire
      rapidite: new NumberField({ initial: 5, min: 0, integer: true }),
      bouclier: new NumberField({ initial: 2, min: 0, integer: true }),
      variante: new StringField({ initial: "" }), // "" | albatros | antares | buccaneer | nomad
      rechargeHeures: new NumberField({ initial: 24, min: 0, integer: true }),
      gistPret: new BooleanField({ initial: true }),
      avariesSubies: new NumberField({ initial: 0, min: 0, max: 3, integer: true }),
      avariesMax: new NumberField({ initial: 1, min: 1, max: 3, integer: true }),
      etat: new StringField({ initial: "ok" }), // ok | endommage | hs
      installe: new BooleanField({ initial: true }),
      complexite: new NumberField({ initial: 14, min: 0, integer: true }),
      prix: new NumberField({ initial: 0, min: 0, integer: true }),
      effet: new StringField({ initial: "" }),
      description: new HTMLField({ initial: "" })
    };
  }
}

/**
 * Module d'armement spatial / véhicule (Ball., EM, FIHF, FLIP, Part.).
 */
export class ModuleArmementData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      typeArme: new StringField({ initial: "fihf" }), // ball | em | fihf | flip | part
      categoriesAutorisees: new ArrayField(new StringField({ initial: "navire" }), {
        initial: () => ["navire", "astronef"]
      }),
      cd: new StringField({ initial: "1d8+4" }),
      // Modificateur par degré de distance : "fortune" | "normal" | "adversite" | "interdit"
      portees: new SchemaField({
        contact: new StringField({ initial: "normal" }),
        courte: new StringField({ initial: "fortune" }),
        moyenne: new StringField({ initial: "normal" }),
        longue: new StringField({ initial: "adversite" })
      }),
      munitions: new NumberField({ initial: 0, min: 0, integer: true }),
      munitionsMax: new NumberField({ initial: 0, min: 0, integer: true }),
      groupeLie: new StringField({ initial: "" }), // ex. "A" pour Armes liées sur astronef
      etat: new StringField({ initial: "ok" }), // ok | endommage | detruit
      installe: new BooleanField({ initial: true }),
      complexite: new NumberField({ initial: 14, min: 0, integer: true }),
      prix: new NumberField({ initial: 0, min: 0, integer: true }),
      effet: new StringField({ initial: "" }),
      description: new HTMLField({ initial: "" })
    };
  }
}

/**
 * Module utilitaire de vaisseau / véhicule (14 modèles : Amplificateur, DECOM, Camoufleur, Tourelle...).
 */
export class ModuleUtilitaireData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      activation: new StringField({ initial: "action" }), // action | automatique
      cleMecanique: new StringField({ initial: "" }), // amplificateur | decom | camoufleur | contreMesures | generateurSecours | optimisateurGist | pilotageAssiste | tourelle | decrypto | extracteur | gravigrappin | navette
      restrictions: new StringField({ initial: "" }),
      etat: new StringField({ initial: "ok" }), // ok | endommage | detruit
      installe: new BooleanField({ initial: true }),
      complexite: new NumberField({ initial: 14, min: 0, integer: true }),
      prix: new NumberField({ initial: 0, min: 0, integer: true }),
      effet: new StringField({ initial: "" }),
      description: new HTMLField({ initial: "" })
    };
  }
}

/**
 * Système d'exploitation (IANOS, ILOS, RAMSES, FREEBOOT) ou Module logiciel d'Ordinav.
 */
export class LogicielOrdinavData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      sousType: new StringField({ initial: "logiciel" }), // se | logiciel
      cleMecanique: new StringField({ initial: "" }), // ianos | ilos | ramses | freeboot | amplificateur | decom | camoufleur | decrypto | pilotageAssiste | optimisateurGist
      modOrdinav: new NumberField({ initial: -1, integer: true }), // -1 par logiciel par défaut
      modBrouillage: new NumberField({ initial: 0, integer: true }),
      fortuneAttaqueOrdinav: new BooleanField({ initial: false }), // ex. ILOS
      actif: new BooleanField({ initial: true }),
      prix: new NumberField({ initial: 0, min: 0, integer: true }),
      effet: new StringField({ initial: "" }),
      description: new HTMLField({ initial: "" })
    };
  }
}
