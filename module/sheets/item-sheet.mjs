import {
  SYSTEM_PATH,
  ATTRIBUTS,
  ARME_SOUS_TYPES,
  MOTEUR_SOUS_TYPES,
  MODULE_ARMEMENT_TYPES
} from "../config/constants.mjs";
import { VARIANTES_ARMES, VARIANTES_ARMURES, VARIANTES_MOTEURS } from "../config/variantes-config.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Classe mère des fiches d'Items — ApplicationV2 (Foundry V13–V14).
 */
export class BanniereItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bdl", "bdl-sheet", "bdl-item-sheet"],
    position: { width: 580, height: 540 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editImage: BanniereItemSheet.#onEditImage
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return {
      ...context,
      item: this.document,
      system: this.document.system,
      attributs: ATTRIBUTS,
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
