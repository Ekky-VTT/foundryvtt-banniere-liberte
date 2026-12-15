import { SYSTEM_PATH } from "../config/constants.mjs";
import { rollDegatsPersonnage, rollTableBlessures, getFirstTarget } from "../documents/combat-sol.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Mini-fiche PNJ — ApplicationV2 (Foundry V13–V14), format compact fidèle au livre.
 */
export class PNJSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bdl", "bdl-sheet", "bdl-pnj-sheet"],
    position: { width: 680, height: 680 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      editImage: PNJSheet.#onEditImage,
      rollAttribut: PNJSheet.#onRollAttribut,
      rollPNJCap: PNJSheet.#onRollPNJCap,
      addPNJCap: PNJSheet.#onAddPNJCap,
      removePNJCap: PNJSheet.#onRemovePNJCap,
      rollPNJArme: PNJSheet.#onRollPNJArme,
      addPNJArme: PNJSheet.#onAddPNJArme,
      removePNJArme: PNJSheet.#onRemovePNJArme,
      rollBlessure: PNJSheet.#onRollBlessure
    }
  };

  static PARTS = {
    main: {
      template: `${SYSTEM_PATH}/templates/actor/actor-pnj-sheet.html`,
      scrollable: [".bdl-scroll"]
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    const pvPct = sys.secondaires.pv.max > 0 ? Math.max(0, Math.min(100, Math.round((sys.secondaires.pv.value / sys.secondaires.pv.max) * 100))) : 0;
    const rdcPct = sys.secondaires.rdc.max > 0 ? Math.max(0, Math.min(100, Math.round((sys.secondaires.rdc.value / sys.secondaires.rdc.max) * 100))) : 0;
    return {
      ...context,
      actor,
      system: sys,
      derived: sys.derived || {},
      pvPct,
      rdcPct
    };
  }

  static async #onEditImage() {
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({ type: "image", current: this.document.img, callback: p => this.document.update({ img: p }) }).render(true);
  }

  static #onRollAttribut() {
    return this.document.rollAttribut();
  }

  static #onRollPNJCap(_e, target) {
    return this.document.rollPNJCapacite(Number(target.dataset.index));
  }

  static async #onAddPNJCap() {
    const list = foundry.utils.deepClone(this.document.system.capacitesPNJ || []);
    list.push({ nom: "Armes à distance", bonus: 0, fortune: false, adversite: false });
    await this.document.update({ "system.capacitesPNJ": list });
  }

  static async #onRemovePNJCap(_e, target) {
    const list = foundry.utils.deepClone(this.document.system.capacitesPNJ || []);
    list.splice(Number(target.dataset.index), 1);
    await this.document.update({ "system.capacitesPNJ": list });
  }

  static async #onRollPNJArme(_e, target) {
    const arme = this.document.system.armesPNJ?.[Number(target.dataset.index)];
    if (!arme) return;
    return rollDegatsPersonnage({
      actorId: this.document.id,
      targetId: getFirstTarget()?.id || "",
      armeName: arme.nom || "Arme PNJ",
      cd: arme.cd || "1d8+2",
      multiplier: 1,
      nonLethal: Boolean(arme.nonLethal)
    });
  }

  static async #onAddPNJArme() {
    const list = foundry.utils.deepClone(this.document.system.armesPNJ || []);
    list.push({ nom: "Pistolet", cd: "1d8+2", nonLethal: false, portee: "20/40", effet: "" });
    await this.document.update({ "system.armesPNJ": list });
  }

  static async #onRemovePNJArme(_e, target) {
    const list = foundry.utils.deepClone(this.document.system.armesPNJ || []);
    list.splice(Number(target.dataset.index), 1);
    await this.document.update({ "system.armesPNJ": list });
  }

  static #onRollBlessure() {
    return rollTableBlessures(this.document);
  }
}
