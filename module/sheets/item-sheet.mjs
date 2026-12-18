import {
  SYSTEM_PATH,
  ATTRIBUTS,
  BASE_ATTRIBUT_KEYS,
  ARME_SOUS_TYPES,
  MOTEUR_SOUS_TYPES,
  MODULE_ARMEMENT_TYPES
} from "../config/constants.mjs";
import { CAPACITES_REF } from "../config/rules-config.mjs";
import { VARIANTES_ARMES, VARIANTES_ARMURES, VARIANTES_MOTEURS } from "../config/variantes-config.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Classe mère des fiches d'Items — ApplicationV2 (Foundry V13–V14).
 */
export class BanniereItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bdl", "bdl-sheet", "bdl-item-sheet"],
    position: { width: 620, height: 600 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editImage: BanniereItemSheet.#onEditImage,
      toggleModAttr: BanniereItemSheet.#onToggleModAttr,
      addModCap: BanniereItemSheet.#onAddModCap,
      removeModCap: BanniereItemSheet.#onRemoveModCap
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.document.system;
    const mods = sys.modifiers || {};

    const fortAttrs = new Set(mods.fortuneAttributs || []);
    const advAttrs = new Set(mods.adversiteAttributs || []);
    const attrModStates = BASE_ATTRIBUT_KEYS.map(key => ({
      ...ATTRIBUTS[key],
      hasFortune: fortAttrs.has(key),
      hasAdversite: advAttrs.has(key)
    }));

    return {
      ...context,
      item: this.document,
      system: sys,
      attributs: ATTRIBUTS,
      attrModStates,
      capacitesRef: CAPACITES_REF,
      fortuneCapacites: mods.fortuneCapacites || [],
      adversiteCapacites: mods.adversiteCapacites || [],
      armeSousTypes: ARME_SOUS_TYPES,
      variantesArmes: VARIANTES_ARMES,
      variantesArmures: VARIANTES_ARMURES,
      variantesMoteurs: VARIANTES_MOTEURS,
      moteurSousTypes: MOTEUR_SOUS_TYPES,
      moduleArmementTypes: MODULE_ARMEMENT_TYPES
    };
  }

  static async #onEditImage() {
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({ type: "image", current: this.document.img, callback: p => this.document.update({ img: p }) }).render(true);
  }

  static async #onToggleModAttr(_event, target) {
    const field = target.dataset.kind === "adversite" ? "adversiteAttributs" : "fortuneAttributs";
    const attrKey = target.dataset.attr;
    if (!attrKey) return;
    const current = Array.from(this.document.system.modifiers?.[field] || []);
    const next = current.includes(attrKey)
      ? current.filter(k => k !== attrKey)
      : [...current, attrKey];
    await this.document.update({ [`system.modifiers.${field}`]: next });
  }

  static async #onAddModCap(_event, target) {
    const field = target.dataset.kind === "adversite" ? "adversiteCapacites" : "fortuneCapacites";
    const select = this.element.querySelector("#bdl-trait-cap-select");
    const capName = select?.value?.trim();
    if (!capName) return;
    const current = Array.from(this.document.system.modifiers?.[field] || []);
    if (current.includes(capName)) return;
    await this.document.update({ [`system.modifiers.${field}`]: [...current, capName] });
  }

  static async #onRemoveModCap(_event, target) {
    const field = target.dataset.kind === "adversite" ? "adversiteCapacites" : "fortuneCapacites";
    const capName = target.dataset.cap;
    const current = Array.from(this.document.system.modifiers?.[field] || []);
    await this.document.update({ [`system.modifiers.${field}`]: current.filter(c => c !== capName) });
  }
}

/**
 * Fabrique une sous-classe AppV2 avec PARTS statique dédiée au type d'Item
 * (évite toute collision lorsque plusieurs fiches de types différents sont ouvertes).
 */
export function createTypedItemSheet(itemType) {
  return class extends BanniereItemSheet {
    static PARTS = {
      main: {
        template: `${SYSTEM_PATH}/templates/item/item-${itemType}-sheet.html`,
        scrollable: [".bdl-scroll"]
      }
    };
  };
}
