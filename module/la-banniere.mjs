import { SYSTEM_ID, SYSTEM_TITLE, SYSTEM_PATH } from "./config/constants.mjs";
import { PersonnageData, PNJData, VaisseauData } from "./data/actor-data.mjs";
import {
  OrigineData,
  AntecedentData,
  TraitData,
  CapaciteData,
  ArmeData,
  ArmureData,
  AccessoireData,
  ActivableData,
  ConsommableData,
  MaterielData,
  MunitionData,
  CargaisonData
} from "./data/item-perso-data.mjs";
import {
  MoteurData,
  ModuleArmementData,
  ModuleUtilitaireData,
  LogicielOrdinavData
} from "./data/item-vaisseau-data.mjs";
import { BanniereActor } from "./documents/actor.mjs";
import { PersonnageSheet } from "./sheets/personnage-sheet.mjs";
import { PNJSheet } from "./sheets/pnj-sheet.mjs";
import { VaisseauSheet } from "./sheets/vaisseau-sheet.mjs";
import { createTypedItemSheet } from "./sheets/item-sheet.mjs";
import { BanniereCharacterCreator } from "./apps/character-creator.mjs";
import { BanniereShop } from "./apps/shop.mjs";
import { BdlPdfImporterApp, registerWorldBdlPacks } from "./apps/pdf-importer.mjs";
import {
  rollDegatsPersonnage,
  applyDegatsPersonnage,
  rollTableBlessures,
  rollTableEndommagement
} from "./documents/combat-sol.mjs";
import { applyDegatsVaisseau, rollTableAvaries } from "./documents/combat-spatial.mjs";

/**
 * Registre extensible des packs de contenu (permet à un futur module externe d'import PDF
 * d'enregistrer ses compendiums pour le Générateur de personnage et la Boutique).
 */
const REGISTERED_CONTENT_PACKS = new Map();

/* ------------------------------------------------------------------------- */
/*  INITIALISATION (Foundry V13–V14)                                         */
/* ------------------------------------------------------------------------- */
Hooks.once("init", async function () {
  console.log(`${SYSTEM_TITLE} | Initialisation du système (${SYSTEM_ID}) — Foundry V13–V14`);

  // 1. Enregistrement des TypeDataModels
  CONFIG.Actor.dataModels = {
    personnage: PersonnageData,
    pnj: PNJData,
    vaisseau: VaisseauData
  };

  CONFIG.Item.dataModels = {
    origine: OrigineData,
    antecedent: AntecedentData,
    trait: TraitData,
    capacite: CapaciteData,
    arme: ArmeData,
    armure: ArmureData,
    accessoire: AccessoireData,
    activable: ActivableData,
    consommable: ConsommableData,
    materiel: MaterielData,
    munition: MunitionData,
    cargaison: CargaisonData,
    moteur: MoteurData,
    moduleArmement: ModuleArmementData,
    moduleUtilitaire: ModuleUtilitaireData,
    logicielOrdinav: LogicielOrdinavData
  };

  CONFIG.Actor.documentClass = BanniereActor;

  // 2. Initiative par Rapidité (PJ gagne les égalités grâce au +0.1)
  CONFIG.Combat.initiative = {
    formula: "@derived.initiative",
    decimals: 1
  };

  // 3. Enregistrement des fiches ApplicationV2 (V13–V14)
  const ActorsCollection = foundry.documents.collections.Actors;
  const ItemsCollection = foundry.documents.collections.Items;

  ActorsCollection.registerSheet(SYSTEM_ID, PersonnageSheet, {
    types: ["personnage"],
    makeDefault: true,
    label: "Fiche de Personnage"
  });

  ActorsCollection.registerSheet(SYSTEM_ID, PNJSheet, {
    types: ["pnj"],
    makeDefault: true,
    label: "Mini-fiche PNJ"
  });

  ActorsCollection.registerSheet(SYSTEM_ID, VaisseauSheet, {
    types: ["vaisseau"],
    makeDefault: true,
    label: "Fiche de Vaisseau / Véhicule"
  });

  for (const itemType of Object.keys(CONFIG.Item.dataModels)) {
    ItemsCollection.registerSheet(SYSTEM_ID, createTypedItemSheet(itemType), {
      types: [itemType],
      makeDefault: true,
      label: `Fiche ${itemType}`
    });
  }

  // 4. Settings monde
  game.settings.register(SYSTEM_ID, "modeMarqueNoire", {
    name: "Règle optionnelle : Mode « Marque Noire »",
    hint: "En mode Marque Noire, le Dé d'Adversité se soustrait au total (Dé + Valeur) au lieu de la seule part des dés.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(SYSTEM_ID, "autoriserFortuneCreation", {
    name: "Autoriser les points d'Attribut en Fortune à la création",
    hint: "Permet aux joueurs de dépenser une partie des 6 points d'Attributs dans Fortune à la création (comme certains prétirés).",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(SYSTEM_ID, "autoriserGenerateurJoueurs", {
    name: "Autoriser le Générateur de personnage aux joueurs",
    hint: "Affiche le bouton « Nouveau Pirate » dans l'onglet Acteurs pour les joueurs.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(SYSTEM_ID, "ouvrirBoutiqueJoueurs", {
    name: "Ouvrir le Spatioport (Boutique) aux joueurs",
    hint: "Permet aux joueurs d'accéder à la Boutique en Solars (¤).",
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(SYSTEM_ID, "boutiqueModificateurPrix", {
    name: "Modificateur de prix du Spatioport (%)",
    hint: "Ajuste les prix en boutique (ex. -20 pour -20 %, +30 pour +30 %).",
    scope: "world",
    config: true,
    type: Number,
    default: 0
  });

  // 5. Helpers Handlebars
  Handlebars.registerHelper("eq", (a, b) => a === b);
  Handlebars.registerHelper("ne", (a, b) => a !== b);
  Handlebars.registerHelper("gt", (a, b) => Number(a) > Number(b));
  Handlebars.registerHelper("gte", (a, b) => Number(a) >= Number(b));
  Handlebars.registerHelper("and", (...args) => args.slice(0, -1).every(Boolean));
  Handlebars.registerHelper("not", (a) => !a);
  Handlebars.registerHelper("formatSolars", (v) => `${Number(v || 0).toLocaleString("fr-FR")} ¤`);
  Handlebars.registerHelper("range", (start, end) => {
    const arr = [];
    for (let i = Number(start); i <= Number(end); i++) arr.push(i);
    return arr;
  });

  // 6. API globale + Registre extensible des Compendiums Monde
  game.laBanniere = {
    SYSTEM_ID,
    SYSTEM_PATH,
    openCharacterCreator: () => new BanniereCharacterCreator().render({ force: true }),
    openShop: (actor = null) => new BanniereShop({ actor }).render({ force: true }),
    openPdfImporter: () => new BdlPdfImporterApp().render({ force: true }),

    /**
     * Permet à un module externe (ex. importateur PDF personnel) d'enregistrer un compendium
     * pour une catégorie donnée : "origines", "antecedents", "traits", "capacites",
     * "armes", "armures", "accessoires", "activables", "consommables", "materiel",
     * "munitions", "vaisseaux", "moteurs", "modules", "logiciels", "pnj".
     */
    registerContentPack: (category, packCollectionId) => {
      if (!REGISTERED_CONTENT_PACKS.has(category)) REGISTERED_CONTENT_PACKS.set(category, new Set());
      REGISTERED_CONTENT_PACKS.get(category).add(packCollectionId);
    },

    getRegisteredPacks: (category) => Array.from(REGISTERED_CONTENT_PACKS.get(category) || [])
  };
});

/* ------------------------------------------------------------------------- */
/*  READY : ENREGISTREMENT DES COMPENDIUMS MONDE IMPORTÉS                    */
/* ------------------------------------------------------------------------- */
Hooks.once("ready", () => {
  registerWorldBdlPacks();
});

/* ------------------------------------------------------------------------- */
/*  DICE SO NICE (Couleurs Fortune / Adversité)                              */
/* ------------------------------------------------------------------------- */
Hooks.once("diceSoNiceReady", (dice3d) => {
  dice3d.addColorset({
    name: "fortune",
    description: "Dé de Fortune (La Bannière)",
    category: SYSTEM_TITLE,
    foreground: "#ffffff",
    background: "#1f9d55",
    outline: "#0b3d20",
    edge: "#1f9d55",
    material: "plastic"
  }, "default");

  dice3d.addColorset({
    name: "adversite",
    description: "Dé d'Adversité (La Bannière)",
    category: SYSTEM_TITLE,
    foreground: "#ffffff",
    background: "#c92a2a",
    outline: "#4a0c0c",
    edge: "#c92a2a",
    material: "plastic"
  }, "default");
});

/* ------------------------------------------------------------------------- */
/*  INTERACTIONS CHAT CARDS (Foundry V13–V14 natif)                          */
/* ------------------------------------------------------------------------- */
Hooks.on("renderChatMessageHTML", (_message, html) => {
  if (!(html instanceof HTMLElement)) return;

  html.querySelectorAll(".bdl-roll-damage").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const payload = JSON.parse(decodeURIComponent(btn.dataset.payload));
      await rollDegatsPersonnage(payload);
    });
  });

  html.querySelectorAll(".bdl-apply-damage").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (!game.user.isGM) return ui.notifications.warn("Réservé au Meneur de Jeu.");
      const payload = JSON.parse(decodeURIComponent(btn.dataset.payload));
      const target = (payload.targetId ? game.actors.get(payload.targetId) : null)
        || Array.from(game.user.targets)[0]?.actor
        || canvas.tokens?.controlled[0]?.actor;
      await applyDegatsPersonnage(target, payload.degats, {
        nonLethal: payload.nonLethal,
        viserZone: payload.viserZone
      });
    });
  });

  html.querySelectorAll(".bdl-roll-blessure").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const target = game.actors.get(btn.dataset.targetId) || canvas.tokens?.controlled[0]?.actor;
      await rollTableBlessures(target);
    });
  });

  html.querySelectorAll(".bdl-roll-equip-damage").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const target = game.actors.get(btn.dataset.targetId) || canvas.tokens?.controlled[0]?.actor;
      await rollTableEndommagement(target);
    });
  });

  html.querySelectorAll(".bdl-apply-ship-damage").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (!game.user.isGM) return ui.notifications.warn("Réservé au Meneur de Jeu.");
      const payload = JSON.parse(decodeURIComponent(btn.dataset.payload));
      const target = (payload.targetId ? game.actors.get(payload.targetId) : null)
        || Array.from(game.user.targets)[0]?.actor
        || canvas.tokens?.controlled[0]?.actor;
      await applyDegatsVaisseau(target, payload.degats, {
        isBallistique: payload.isBallistique,
        isEM: payload.isEM
      });
    });
  });

  html.querySelectorAll(".bdl-roll-avarie").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const target = game.actors.get(btn.dataset.targetId) || canvas.tokens?.controlled[0]?.actor;
      await rollTableAvaries(target);
    });
  });
});

/* ------------------------------------------------------------------------- */
/*  TOKENS & ÉTATS BLOQUANTS                                                 */
/* ------------------------------------------------------------------------- */
Hooks.on("preUpdateToken", (tokenDoc, changes) => {
  if (game.user.isGM) return true;
  if (!("x" in changes) && !("y" in changes)) return true;
  const actor = tokenDoc.actor;
  if (!actor || actor.type === "vaisseau") return true;
  const e = actor.system.sante?.etats || {};
  if (e.immobilise || e.paralyse || e.renverse || e.horsCombat || e.inconscient || e.etatCritique || e.portesMort) {
    ui.notifications.warn(`${actor.name} est incapable de se déplacer en raison de son état actuel.`);
    return false;
  }
  return true;
});

/* ------------------------------------------------------------------------- */
/*  BOUTONS RÉPERTOIRE ACTEURS & CONTRÔLES DE SCÈNE (V13–V14)                */
/* ------------------------------------------------------------------------- */
Hooks.on("renderActorDirectory", (_app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  root.querySelectorAll(".bdl-dir-btn").forEach(el => el.remove());

  const isGM = Boolean(game.user?.isGM);
  const canCreate = isGM || Boolean(game.settings.get(SYSTEM_ID, "autoriserGenerateurJoueurs"));
  if (!canCreate) return;

  const header = root.querySelector(".directory-header");
  if (!header) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "bdl-dir-btn";
  btn.innerHTML = `<i class="fa-solid fa-skull-crossbones"></i> Créer un Pirate`;
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    game.laBanniere?.openCharacterCreator();
  });

  const actionsBar = header.querySelector(".header-actions");
  if (actionsBar) actionsBar.insertAdjacentElement("afterend", btn);
  else header.appendChild(btn);
});

Hooks.on("renderCompendiumDirectory", (_app, html) => {
  if (!game.user?.isGM) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;

  root.querySelectorAll(".bdl-pdf-import-dir-btn").forEach(el => el.remove());

  const header = root.querySelector(".directory-header");
  if (!header) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "bdl-pdf-import-dir-btn";
  btn.innerHTML = `<i class="fa-solid fa-file-pdf"></i> Importer PDF officiel`;
  btn.title = "Importer les objets, vaisseaux, traits, capacités et PNJ depuis votre PDF officiel dans les Compendiums de ce monde";
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    game.laBanniere?.openPdfImporter();
  });

  const actionsBar = header.querySelector(".header-actions");
  if (actionsBar) actionsBar.insertAdjacentElement("afterend", btn);
  else header.appendChild(btn);
});

Hooks.on("getSceneControlButtons", (controls) => {
  const isGM = Boolean(game.user?.isGM);
  const openShop = isGM || Boolean(game.settings.get(SYSTEM_ID, "ouvrirBoutiqueJoueurs"));
  if (!openShop) return;

  const tokenControl = controls.tokens || controls.token;
  if (!tokenControl?.tools) return;

  tokenControl.tools["bdl-shop"] = {
    name: "bdl-shop",
    title: "Spatioport — Boutique (Solars ¤)",
    icon: "fa-solid fa-store",
    button: true,
    visible: true,
    onChange: () => game.laBanniere?.openShop()
  };
});
