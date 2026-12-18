const { ArrayField, BooleanField, HTMLField, NumberField, SchemaField, StringField } = foundry.data.fields;

function creerAttributSchema(initialValue = 2) {
  return new SchemaField({
    value: new NumberField({ initial: initialValue, min: 0, max: 10, integer: true }),
    ajouts: new NumberField({ initial: 0, min: 0, max: 10, integer: true }),
    mod: new NumberField({ initial: 0, integer: true }),
    total: new NumberField({ initial: initialValue, integer: true }),
    fortune: new BooleanField({ initial: false }),
    adversite: new BooleanField({ initial: false })
  });
}

function creerSecondaireSchema(initialValue = 0) {
  return new SchemaField({
    value: new NumberField({ initial: initialValue, integer: true }),
    mod: new NumberField({ initial: 0, integer: true })
  });
}

/**
 * Modèle de données pour les Personnages Joueurs (PJ) — La Bannière de la Liberté (V13–V14).
 */
export class PersonnageData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      identite: new SchemaField({
        age: new StringField({ initial: "" }),
        navire: new StringField({ initial: "" }),
        concept: new StringField({ initial: "" }),
        crimes: new StringField({ initial: "" }),
        apparence: new HTMLField({ initial: "" }),
        notes: new HTMLField({ initial: "" })
      }),

      prime: new NumberField({ initial: 0, min: 0, integer: true }),
      solars: new NumberField({ initial: 0, min: 0, integer: true }),
      pp: new NumberField({ initial: 0, min: 0, integer: true }),

      // Particularités biologiques / mécaniques (déduites automatiquement ou cochables manuellement)
      profil: new SchemaField({
        estAutomo: new BooleanField({ initial: false }),
        estDeplombe: new BooleanField({ initial: false }),
        estCyborgPartiel: new BooleanField({ initial: false }),
        estCyborgComplet: new BooleanField({ initial: false }),
        estShahmarane: new BooleanField({ initial: false })
      }),

      gravite: new StringField({ initial: "1g" }), // 1g | faible | forte | 0g

      attributs: new SchemaField({
        caractere: creerAttributSchema(2),
        discernement: creerAttributSchema(2),
        maitrise: creerAttributSchema(2),
        prestance: creerAttributSchema(2),
        robustesse: creerAttributSchema(2),
        vigueur: creerAttributSchema(2),
        fortune: new SchemaField({
          value: new NumberField({ initial: 2, min: 0, integer: true }),
          max: new NumberField({ initial: 2, min: 0, max: 10, integer: true }),
          ajouts: new NumberField({ initial: 0, min: 0, max: 10, integer: true }),
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 2, integer: true }),
          fortune: new BooleanField({ initial: false }),
          adversite: new BooleanField({ initial: false })
        })
      }),

      secondaires: new SchemaField({
        pv: new SchemaField({
          value: new NumberField({ initial: 12, integer: true }),
          max: new NumberField({ initial: 12, min: 0, max: 20, integer: true }),
          mod: new NumberField({ initial: 0, integer: true })
        }),
        rdc: new SchemaField({
          value: new NumberField({ initial: 4, min: 0, integer: true }),
          max: new NumberField({ initial: 4, min: 0, max: 8, integer: true }),
          mod: new NumberField({ initial: 0, integer: true })
        }),
        carrure: creerSecondaireSchema(8),
        rapidite: creerSecondaireSchema(8),
        resPhys: creerSecondaireSchema(8),
        esquive: creerSecondaireSchema(1),
        resMent: creerSecondaireSchema(8),
        aplomb: creerSecondaireSchema(8),
        sb: creerSecondaireSchema(4),
        inventaire: new SchemaField({
          value: new NumberField({ initial: 0, min: 0, integer: true }),
          max: new NumberField({ initial: 6, min: 1, integer: true }),
          mod: new NumberField({ initial: 0, integer: true })
        })
      }),

      // États de combat & santé
      sante: new SchemaField({
        defenseTotale: new BooleanField({ initial: false }),
        prudenceExcessiveActive: new BooleanField({ initial: false }),
        temporiser: new BooleanField({ initial: false }),
        etats: new SchemaField({
          immobilise: new BooleanField({ initial: false }),
          paralyse: new BooleanField({ initial: false }),
          renverse: new BooleanField({ initial: false }),
          horsCombat: new BooleanField({ initial: false }),
          inconscient: new BooleanField({ initial: false }),
          etatCritique: new BooleanField({ initial: false }),
          portesMort: new BooleanField({ initial: false })
        }),
        blessures: new SchemaField({
          brasGauche: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          brasDroit: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          jambeGauche: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          jambeDroite: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          thorax: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          tete: new NumberField({ initial: 0, min: 0, max: 2, integer: true })
        }),
        radiations: new SchemaField({
          niveau: new StringField({ initial: "aucune" }), // aucune | faible | moyen | fort | mortel
          malusPvMax: new NumberField({ initial: 0, min: 0, integer: true })
        }),
        maladies: new SchemaField({
          fragiliteOsseuse: new StringField({ initial: "aucune" }), // aucune | legere | grave
          grippeMartienne: new StringField({ initial: "aucune" }),
          ivresseCosmique: new StringField({ initial: "aucune" }),
          pneumopathieSpatiale: new StringField({ initial: "aucune" }),
          malDesRayons: new StringField({ initial: "aucune" })
        })
      })
    };
  }
}

/**
 * Modèle de données pour les PNJ (format mini-fiche du livre de règles).
 * Attributs : 1d6 + attributsScore | Capacités : 1d10 + capacitesScore
 */
export class PNJData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      categorie: new StringField({ initial: "Hors-la-loi" }),
      description: new HTMLField({ initial: "" }),
      attributsScore: new NumberField({ initial: 2, min: 0, integer: true }),
      capacitesScore: new NumberField({ initial: 3, min: 0, integer: true }),

      fortune: new SchemaField({
        value: new NumberField({ initial: 1, min: 0, integer: true }),
        max: new NumberField({ initial: 1, min: 0, integer: true })
      }),

      secondaires: new SchemaField({
        pv: new SchemaField({
          value: new NumberField({ initial: 12, integer: true }),
          max: new NumberField({ initial: 12, min: 1, integer: true })
        }),
        rdc: new SchemaField({
          value: new NumberField({ initial: 3, min: 0, integer: true }),
          max: new NumberField({ initial: 3, min: 0, integer: true })
        }),
        carrure: new NumberField({ initial: 8, min: 0, integer: true }),
        rapidite: new NumberField({ initial: 8, min: 1, integer: true }),
        resPhys: new NumberField({ initial: 10, min: 0, integer: true }),
        esquive: new NumberField({ initial: 1, min: 0, integer: true }),
        resMent: new NumberField({ initial: 8, min: 0, integer: true }),
        aplomb: new NumberField({ initial: 8, min: 0, integer: true }),
        sb: new NumberField({ initial: 5, min: 0, integer: true })
      }),

      capacitesPNJ: new ArrayField(new SchemaField({
        nom: new StringField({ initial: "" }),
        bonus: new NumberField({ initial: 0, integer: true }),
        fortune: new BooleanField({ initial: false }),
        adversite: new BooleanField({ initial: false })
      })),

      armesPNJ: new ArrayField(new SchemaField({
        nom: new StringField({ initial: "" }),
        cd: new StringField({ initial: "1d8+2" }),
        nonLethal: new BooleanField({ initial: false }),
        portee: new StringField({ initial: "" }),
        effet: new StringField({ initial: "" })
      })),

      equipementNotable: new HTMLField({ initial: "" }),

      sante: new SchemaField({
        defenseTotale: new BooleanField({ initial: false }),
        etats: new SchemaField({
          immobilise: new BooleanField({ initial: false }),
          paralyse: new BooleanField({ initial: false }),
          renverse: new BooleanField({ initial: false }),
          horsCombat: new BooleanField({ initial: false }),
          inconscient: new BooleanField({ initial: false }),
          etatCritique: new BooleanField({ initial: false }),
          portesMort: new BooleanField({ initial: false })
        }),
        blessures: new SchemaField({
          brasGauche: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          brasDroit: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          jambeGauche: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          jambeDroite: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          thorax: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
          tete: new NumberField({ initial: 0, min: 0, max: 2, integer: true })
        })
      })
    };
  }
}

/**
 * Modèle de données pour les Vaisseaux spatiaux, Astronefs individuels et Véhicules planétaires.
 */
export class VaisseauData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      categorie: new StringField({ initial: "navire" }), // navire | astronef | planetaire | autre
      taille: new StringField({ initial: "moyenne" }), // tresPetite | petite | moyenne | grande | tresGrande
      modele: new StringField({ initial: "" }),
      role: new StringField({ initial: "" }),
      constructeur: new StringField({ initial: "" }),
      cout: new NumberField({ initial: 0, min: 0, integer: true }),
      description: new HTMLField({ initial: "" }),

      // Capacités physiques du châssis
      trainAtterrissage: new BooleanField({ initial: true }),
      places: new NumberField({ initial: 1, min: 0, integer: true }),
      equipageMin: new NumberField({ initial: 1, min: 0, integer: true }),
      equipageMax: new NumberField({ initial: 10, min: 0, integer: true }),
      hangars: new NumberField({ initial: 0, min: 0, integer: true }),
      hangarsAmenages: new NumberField({ initial: 0, min: 0, integer: true }),
      caleMax: new NumberField({ initial: 2000, min: 0, integer: true }),
      conteneurs: new NumberField({ initial: 0, min: 0, integer: true }),

      // Emplacements fixes du modèle
      moduleSlots: new NumberField({ initial: 4, min: 0, max: 16, integer: true }),
      engineSlots: new NumberField({ initial: 3, min: 0, max: 16, integer: true }),

      // Jauges de structure (style trombones)
      secondaires: new SchemaField({
        pv: new SchemaField({ // Alias PS pour compatibilité barre de token Foundry
          value: new NumberField({ initial: 24, min: 0, integer: true }),
          max: new NumberField({ initial: 24, min: 1, integer: true })
        }),
        rdc: new SchemaField({
          value: new NumberField({ initial: 6, min: 0, integer: true }),
          max: new NumberField({ initial: 6, min: 0, integer: true })
        })
      }),

      // Les 7 caractéristiques de fiche vaisseau
      stats: new SchemaField({
        maniabilite: new SchemaField({
          base: new NumberField({ initial: 12, min: 1, integer: true }),
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 12, integer: true })
        }),
        resistance: new SchemaField({
          base: new NumberField({ initial: 14, min: 0, integer: true }),
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 14, integer: true })
        }),
        bouclier: new SchemaField({
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 0, integer: true })
        }),
        seuilAvarie: new SchemaField({
          base: new NumberField({ initial: 10, min: 1, integer: true }),
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 10, integer: true })
        }),
        ordinav: new SchemaField({
          base: new NumberField({ initial: 4, min: 0, max: 12, integer: true }),
          surcadence: new BooleanField({ initial: false }),
          optimisation: new NumberField({ initial: 0, min: 0, integer: true }),
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 4, integer: true }),
          horsServiceTours: new NumberField({ initial: 0, min: 0, integer: true })
        }),
        brouillage: new SchemaField({
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 12, integer: true })
        }),
        rapidite: new SchemaField({
          mod: new NumberField({ initial: 0, integer: true }),
          total: new NumberField({ initial: 0, integer: true }),
          zoneSolaire: new StringField({ initial: "interne" }) // interne (3) | externe (2) | auDela (1)
        })
      }),

      // État de combat spatial & avaries
      combat: new SchemaField({
        brechesCoque: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
        horsCombat: new BooleanField({ initial: false }),
        enPerdition: new BooleanField({ initial: false }),
        actionsBordMax: new NumberField({ initial: 0, min: 0, integer: true }),
        actionsBordRestantes: new NumberField({ initial: 0, min: 0, integer: true }),
        deplacementPrevu: new StringField({ initial: "" }), // avancer | fuir | poursuivre | distance
        manoeuvreActive: new StringField({ initial: "" }),
        toursHorsPortee: new NumberField({ initial: 0, min: 0, integer: true }),
        // Toggles d'effets temporaires de tour
        positionDefensive: new BooleanField({ initial: false }),
        boucliersOptimises: new BooleanField({ initial: false }),
        moteursPousses: new BooleanField({ initial: false }),
        amplificateurActif: new BooleanField({ initial: false }),
        camoufleurActif: new BooleanField({ initial: false }),
        boucliersPirates: new BooleanField({ initial: false }),
        positionOffensiveCharges: new NumberField({ initial: 0, min: 0, max: 2, integer: true }),
        esquiveCharges: new NumberField({ initial: 0, min: 0, max: 2, integer: true })
      }),

      // Équipage (PJ assignés par poste ou profil d'équipage PNJ)
      equipage: new SchemaField({
        type: new StringField({ initial: "pj" }), // pj | pnj
        factionPNJ: new StringField({ initial: "contrebandiers" }),
        experiencePNJ: new StringField({ initial: "standard" }), // standard | soude | chevronne | veteran
        postes: new SchemaField({
          capitaine: new StringField({ initial: "" }),
          timonerie: new StringField({ initial: "" }),
          artillerie: new StringField({ initial: "" }),
          communications: new StringField({ initial: "" }),
          machine: new StringField({ initial: "" }),
          passager: new StringField({ initial: "" })
        })
      })
    };
  }
}
