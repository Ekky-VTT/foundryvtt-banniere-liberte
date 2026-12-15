import {
  SYSTEM_PATH,
  ATTRIBUT_LIST,
  GRAVITE_MODES,
  RADIATION_NIVEAUX,
  ARME_SOUS_TYPES,
  normalizeText
} from "../config/constants.mjs";
import { CAPACITES_REF, MALADIES_REF } from "../config/rules-config.mjs";
import { rollTableBlessures, rollTableEndommagement } from "../documents/combat-sol.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Fiche de Personnage (PJ) — ApplicationV2 (Foundry V13–V14), thème sombre ATHOS.
 */
export class PersonnageSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["bdl", "bdl-sheet", "bdl-personnage-sheet"],
    position: { width: 920, height: 800 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      switchTab: PersonnageSheet.#onSwitchTab,
      editImage: PersonnageSheet.#onEditImage,
      rollAttribut: PersonnageSheet.#onRollAttribut,
      rollCapacite: PersonnageSheet.#onRollCapacite,
      rollArme: PersonnageSheet.#onRollArme,
      rollAkimbo: PersonnageSheet.#onRollAkimbo,
      rollMainsNues: PersonnageSheet.#onRollMainsNues,
      reloadArme: PersonnageSheet.#onReloadArme,
      useConsommable: PersonnageSheet.#onUseConsommable,
      useActivable: PersonnageSheet.#onUseActivable,
      openBivouac: PersonnageSheet.#onOpenBivouac,
      rollChasseurs: PersonnageSheet.#onRollChasseurs,
      rollBlessure: PersonnageSheet.#onRollBlessure,
      rollEquipDamage: PersonnageSheet.#onRollEquipDamage,
      cycleWound: PersonnageSheet.#onCycleWound,
      toggleEquip: PersonnageSheet.#onToggleEquip,
      toggleDamageItem: PersonnageSheet.#onToggleDamageItem,
      editItem: PersonnageSheet.#onEditItem,
      deleteItem: PersonnageSheet.#onDeleteItem,
      createItem: PersonnageSheet.#onCreateItem,
      addQuickCapacite: PersonnageSheet.#onAddQuickCapacite,
      upgradeCapacite: PersonnageSheet.#onUpgradeCapacite,
      openShop: PersonnageSheet.#onOpenShop
    }
  };

  static PARTS = {
    main: {
      template: `${SYSTEM_PATH}/templates/actor/actor-personnage-sheet.html`,
      scrollable: [".bdl-scroll"]
    }
  };

  tabGroups = { primary: "principal" };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const sys = actor.system;
    const derived = sys.derived || {};

    const items = Array.from(actor.items);
    const origines = items.filter(i => i.type === "origine");
    const antecedents = items.filter(i => i.type === "antecedent");
    const traits = items.filter(i => i.type === "trait");
    const capacites = items.filter(i => i.type === "capacite").sort((a, b) => a.name.localeCompare(b.name, "fr"));
    const armes = items.filter(i => i.type === "arme");
    const armures = items.filter(i => i.type === "armure");
    const accessoires = items.filter(i => i.type === "accessoire");
    const activables = items.filter(i => i.type === "activable");
    const consommables = items.filter(i => i.type === "consommable");
    const materiels = items.filter(i => i.type === "materiel");
    const munitions = items.filter(i => i.type === "munition");
    const cargaisons = items.filter(i => i.type === "cargaison");

    const armesEquipees = armes.filter(i => i.system.equipe);
    const armuresEquipees = armures.filter(i => i.system.equipe);
    const accessoiresEquipes = accessoires.filter(i => i.system.equipe);

    // Détection Akimbo possible (Trait Ambidextre + 2 armes 1M du même sous-type équipées)
    const canAkimbo = Boolean(derived.ambidextre && armesEquipees.filter(a => a.system.mains === "1M").length >= 2);

    const attributs = ATTRIBUT_LIST.map(def => ({
      ...def,
      data: sys.attributs[def.key]
    }));

    const pvPct = sys.secondaires.pv.max > 0 ? Math.max(0, Math.min(100, Math.round((sys.secondaires.pv.value / sys.secondaires.pv.max) * 100))) : 0;
    const rdcPct = sys.secondaires.rdc.max > 0 ? Math.max(0, Math.min(100, Math.round((sys.secondaires.rdc.value / sys.secondaires.rdc.max) * 100))) : 0;

    const blessuresList = [
      { key: "brasGauche", label: "Bras gauche", val: sys.sante.blessures.brasGauche },
      { key: "brasDroit", label: "Bras droit", val: sys.sante.blessures.brasDroit },
      { key: "jambeGauche", label: "Jambe gauche", val: sys.sante.blessures.jambeGauche },
      { key: "jambeDroite", label: "Jambe droite", val: sys.sante.blessures.jambeDroite },
      { key: "thorax", label: "Thorax", val: sys.sante.blessures.thorax },
      { key: "tete", label: "Tête", val: sys.sante.blessures.tete }
    ];

    const maladiesList = Object.values(MALADIES_REF).map(m => ({
      ...m,
      etat: sys.sante.maladies[m.key] || "aucune"
    }));

    return {
      ...context,
      actor,
      system: sys,
      derived,
      activeTab: this.tabGroups.primary || "principal",
      attributs,
      origines,
      antecedents,
      traits,
      capacites,
      armes,
      armesEquipees,
      armures,
      armuresEquipees,
      accessoires,
      accessoiresEquipes,
      activables,
      consommables,
      materiels,
      munitions,
      cargaisons,
      canAkimbo,
      pvPct,
      rdcPct,
      blessuresList,
      maladiesList,
      graviteModes: GRAVITE_MODES,
      radiationNiveaux: RADIATION_NIVEAUX,
      armeSousTypes: ARME_SOUS_TYPES
    };
  }

  /* ----------------------------------------------------------------------- */
  /*  ACTIONS APPLICATION V2                                                 */
  /* ----------------------------------------------------------------------- */

  static #onSwitchTab(_event, target) {
    this.tabGroups.primary = target.dataset.tab;
    this.render();
  }

  static async #onEditImage() {
    const FP = foundry.applications.apps.FilePicker.implementation;
    const fp = new FP({
      type: "image",
      current: this.document.img,
      callback: (path) => this.document.update({ img: path })
    });
    fp.render(true);
  }

  static async #onRollAttribut(_event, target) {
    return this.document.rollAttribut(target.dataset.attr);
  }

  static async #onRollCapacite(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) return this.document.rollCapacite(item);
  }

  static async #onRollArme(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) return this.document.rollArme(item);
  }

  static async #onRollAkimbo() {
    const armes1M = this.document.items.filter(i => i.type === "arme" && i.system.equipe && i.system.mains === "1M");
    if (armes1M.length < 2) {
      ui.notifications.warn("Il faut au moins 2 armes à 1 main équipées pour le Style Akimbo.");
      return;
    }
    return this.document.rollArme(armes1M[0], { akimboPartner: armes1M[1] });
  }

  static async #onRollMainsNues() {
    return this.document.rollMainsNues();
  }

  static async #onReloadArme(_event, target) {
    const arme = this.document.items.get(target.dataset.itemId);
    if (!arme) return;
    const neededType = arme.system.typeMunition;
    if (neededType && neededType !== "aucune") {
      const mun = this.document.items.find(i => i.type === "munition" && i.system.typeMunition === neededType && i.system.quantite > 0);
      if (!mun) {
        ui.notifications.warn(`Aucune munition (${neededType}) disponible dans l'inventaire.`);
        return;
      }
      await mun.update({ "system.quantite": mun.system.quantite - 1 });
    }
    await arme.update({ "system.tirsActuels": arme.system.tirsMax });
    ui.notifications.info(`${arme.name} rechargée (1 Geste).`);
  }

  static async #onUseConsommable(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) return this.document.useConsommable(item);
  }

  static async #onUseActivable(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) return this.document.useActivable(item);
  }

  static async #onOpenBivouac() {
    return this.document.openBivouac();
  }

  static async #onRollChasseurs() {
    return this.document.rollChasseursDePrimes();
  }

  static async #onRollBlessure() {
    return rollTableBlessures(this.document);
  }

  static async #onRollEquipDamage() {
    return rollTableEndommagement(this.document);
  }

  static async #onCycleWound(_event, target) {
    const zone = target.dataset.zone;
    const cur = Number(this.document.system.sante?.blessures?.[zone] || 0);
    const next = (cur + 1) % 3;
    await this.document.update({ [`system.sante.blessures.${zone}`]: next });
  }

  static async #onToggleEquip(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    await item.update({ "system.equipe": !item.system.equipe });
  }

  static async #onToggleDamageItem(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    await item.update({ "system.endommage": !item.system.endommage });
  }

  static #onEditItem(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    item?.sheet?.render({ force: true });
  }

  static async #onDeleteItem(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    const ok = await DialogV2.confirm({
      window: { title: `Supprimer ${item.name} ?` },
      content: `<p>Retirer <strong>${item.name}</strong> de la fiche de ${this.document.name} ?</p>`
    });
    if (ok) await item.delete();
  }

  static async #onCreateItem(_event, target) {
    const type = target.dataset.type || "materiel";
    const created = await this.document.createEmbeddedDocuments("Item", [{
      name: `Nouveau (${type})`,
      type
    }]);
    created[0]?.sheet?.render({ force: true });
  }

  static async #onAddQuickCapacite() {
    const existing = new Set(this.document.items.filter(i => i.type === "capacite").map(i => normalizeText(i.name)));
    if (existing.size >= 10) {
      ui.notifications.warn("Limite de 10 Capacités atteinte sur la fiche !");
      return;
    }
    const available = CAPACITES_REF.filter(c => !existing.has(normalizeText(c.nom)));
    const options = available.map(c => `<option value="${c.nom}">${c.nom} (${c.attribut}${c.passif ? ", Passive" : ""})</option>`).join("");
    const chosen = await DialogV2.wait({
      window: { title: "Ajouter une Capacité", icon: "fa-solid fa-plus" },
      classes: ["bdl-dialog"],
      content: `<div class="bdl-dialog-form"><label>Capacité (36 officielles)</label><select name="cap">${options}</select></div>`,
      buttons: [
        { action: "add", label: "Ajouter (Rang 1)", default: true, callback: (_e, btn) => new FormData(btn.form).get("cap") },
        { action: "cancel", label: "Annuler", callback: () => null }
      ],
      rejectClose: false
    });
    if (!chosen) return;
    const def = CAPACITES_REF.find(c => c.nom === chosen);
    if (!def) return;
    await this.document.createEmbeddedDocuments("Item", [{
      name: def.nom,
      type: "capacite",
      system: { valeur: 1, attributLie: def.attribut, passif: def.passif }
    }]);
  }

  static async #onUpgradeCapacite(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    const pp = Number(this.document.system.pp || 0);
    if (pp < 1) return ui.notifications.warn("Pas assez de Points de Progression (1 PP requis).");
    const cur = Number(item.system.valeur || 0);
    const isAutomo = Boolean(this.document.system.profil?.estAutomo);
    const maxCap = (isAutomo && !item.system.deplombe) ? 6 : 12;
    if (cur >= maxCap) {
      return ui.notifications.warn(
        isAutomo && !item.system.deplombe
          ? "Plafond Automo (rang 6) atteint — débloquez d'abord cette Capacité (Déplombage DD 16)."
          : "Plafond de Capacité (rang 12) atteint."
      );
    }
    await item.update({ "system.valeur": cur + 1 });
    await this.document.update({ "system.pp": pp - 1 });
    ui.notifications.info(`${item.name} passe au rang ${cur + 1} (-1 PP).`);
  }

  static #onOpenShop() {
    game.laBanniere?.openShop(this.document);
  }
}
