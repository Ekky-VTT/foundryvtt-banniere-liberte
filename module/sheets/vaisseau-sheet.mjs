import {
  SYSTEM_PATH,
  VAISSEAU_CATEGORIES,
  NAVIRE_TAILLES,
  MODULE_ARMEMENT_TYPES
} from "../config/constants.mjs";
import {
  ACTIONS_DE_BORD,
  MANOEUVRES_ASTRONEF,
  EQUIPAGES_PNJ,
  EQUIPAGES_EXPERIENCE
} from "../config/rules-config.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Fiche de Vaisseau spatial / Astronef / Véhicule planétaire — ApplicationV2 (Foundry V13–V14).
 */
export class VaisseauSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bdl", "bdl-sheet", "bdl-vaisseau-sheet"],
    position: { width: 960, height: 820 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      switchTab: VaisseauSheet.#onSwitchTab,
      editImage: VaisseauSheet.#onEditImage,
      rollCommandement: VaisseauSheet.#onRollCommandement,
      executeActionBord: VaisseauSheet.#onExecuteActionBord,
      executeManoeuvre: VaisseauSheet.#onExecuteManoeuvre,
      rollArmement: VaisseauSheet.#onRollArmement,
      rollArmesLiees: VaisseauSheet.#onRollArmesLiees,
      rollAvarie: VaisseauSheet.#onRollAvarie,
      rollInterscission: VaisseauSheet.#onRollInterscission,
      resetTour: VaisseauSheet.#onResetTour,
      toggleGistPret: VaisseauSheet.#onToggleGistPret,
      cycleEtatItem: VaisseauSheet.#onCycleEtatItem,
      toggleInstalle: VaisseauSheet.#onToggleInstalle,
      createItem: VaisseauSheet.#onCreateItem,
      editItem: VaisseauSheet.#onEditItem,
      deleteItem: VaisseauSheet.#onDeleteItem
    }
  };

  static PARTS = {
    main: {
      template: `${SYSTEM_PATH}/templates/actor/actor-vaisseau-sheet.html`,
      scrollable: [".bdl-scroll"]
    }
  };

  tabGroups = { primary: "passerelle" };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    const derived = sys.derived || {};
    const items = Array.from(actor.items);

    const modulesArmement = items.filter(i => i.type === "moduleArmement").map(m => ({
      id: m.id,
      name: m.name,
      system: m.system,
      typeShort: MODULE_ARMEMENT_TYPES[m.system.typeArme]?.short || m.system.typeArme
    }));
    const modulesUtilitaires = items.filter(i => i.type === "moduleUtilitaire");
    const moteurs = items.filter(i => i.type === "moteur");
    const logiciels = items.filter(i => i.type === "logicielOrdinav");
    const cargaisons = items.filter(i => i.type === "cargaison");

    // Détection groupes d'Armes liées (2+ modules installés partageant le même groupeLie)
    const linkedGroups = [];
    const byGroup = new Map();
    for (const m of modulesArmement.filter(x => x.system.installe && x.system.groupeLie && x.system.etat !== "detruit")) {
      const g = m.system.groupeLie.trim();
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g).push(m);
    }
    for (const [grp, mods] of byGroup.entries()) {
      if (mods.length >= 2) {
        linkedGroups.push({ groupe: grp, id1: mods[0].id, id2: mods[1].id, label: `${mods[0].name} + ${mods[1].name}` });
      }
    }

    const pjActors = game.actors.filter(a => a.type === "personnage").map(a => ({ id: a.id, name: a.name }));
    const psPct = sys.secondaires.pv.max > 0 ? Math.max(0, Math.min(100, Math.round((sys.secondaires.pv.value / sys.secondaires.pv.max) * 100))) : 0;
    const rdcPct = sys.secondaires.rdc.max > 0 ? Math.max(0, Math.min(100, Math.round((sys.secondaires.rdc.value / sys.secondaires.rdc.max) * 100))) : 0;

    return {
      ...context,
      actor,
      system: sys,
      derived,
      activeTab: this.tabGroups.primary || "passerelle",
      isNavire: sys.categorie === "navire",
      modulesArmement,
      modulesUtilitaires,
      moteurs,
      logiciels,
      cargaisons,
      linkedGroups,
      pjActors,
      psPct,
      rdcPct,
      categories: VAISSEAU_CATEGORIES,
      tailles: NAVIRE_TAILLES,
      actionsDeBord: ACTIONS_DE_BORD,
      manoeuvresAstronef: MANOEUVRES_ASTRONEF,
      equipagesPNJ: EQUIPAGES_PNJ,
      equipagesExp: EQUIPAGES_EXPERIENCE
    };
  }

  static #onSwitchTab(_e, target) {
    this.tabGroups.primary = target.dataset.tab;
    this.render();
  }

  static async #onEditImage() {
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({ type: "image", current: this.document.img, callback: p => this.document.update({ img: p }) }).render(true);
  }

  static #onRollCommandement() { return this.document.rollCommandement(); }
  static #onExecuteActionBord(_e, t) { return this.document.executeActionDeBord(t.dataset.actionKey); }
  static #onExecuteManoeuvre(_e, t) { return this.document.executeManoeuvre(t.dataset.manoeuvreKey); }
  static #onRollAvarie() { return this.document.rollTableAvaries(); }
  static #onRollInterscission() { return this.document.rollInterscission(); }
  static #onResetTour() { return this.document.resetTourVaisseau(); }

  static #onRollArmement(_e, t) {
    const item = this.document.items.get(t.dataset.itemId);
    if (item) return this.document.rollModuleArmement(item);
  }

  static #onRollArmesLiees(_e, t) {
    const m1 = this.document.items.get(t.dataset.id1);
    const m2 = this.document.items.get(t.dataset.id2);
    if (m1 && m2) return this.document.rollModuleArmement(m1, { linkedModule: m2 });
  }

  static async #onToggleGistPret(_e, t) {
    const item = this.document.items.get(t.dataset.itemId);
    if (item) await item.update({ "system.gistPret": !item.system.gistPret });
  }

  static async #onCycleEtatItem(_e, t) {
    const item = this.document.items.get(t.dataset.itemId);
    if (!item) return;
    const states = item.type === "moteur" ? ["ok", "endommage", "hs"] : ["ok", "endommage", "detruit"];
    const idx = states.indexOf(item.system.etat || "ok");
    await item.update({ "system.etat": states[(idx + 1) % states.length] });
  }

  static async #onToggleInstalle(_e, t) {
    const item = this.document.items.get(t.dataset.itemId);
    if (item) await item.update({ "system.installe": !item.system.installe });
  }

  static async #onCreateItem(_e, t) {
    const type = t.dataset.type || "moduleArmement";
    const created = await this.document.createEmbeddedDocuments("Item", [{ name: `Nouveau (${type})`, type }]);
    created[0]?.sheet?.render({ force: true });
  }

  static #onEditItem(_e, t) {
    this.document.items.get(t.dataset.itemId)?.sheet?.render({ force: true });
  }

  static async #onDeleteItem(_e, t) {
    const item = this.document.items.get(t.dataset.itemId);
    if (!item) return;
    const ok = await DialogV2.confirm({
      window: { title: `Supprimer ${item.name} ?` },
      content: `<p>Retirer <strong>${item.name}</strong> de ${this.document.name} ?</p>`
    });
    if (ok) await item.delete();
  }
}
