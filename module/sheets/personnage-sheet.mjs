import {
  SYSTEM_PATH,
  ATTRIBUT_LIST,
  GRAVITE_MODES,
  RADIATION_NIVEAUX,
  ARME_SOUS_TYPES,
  normalizeText
} from "../config/constants.mjs";
import { CAPACITES_REF, MALADIES_REF } from "../config/rules-config.mjs";
import { TRAIT_ARTIFICIEL_DATA } from "../config/creation-config.mjs";
import { resolveAvailableItems, toEmbeddedItemData } from "../config/content-resolver.mjs";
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
      attrAjoutsDelta: PersonnageSheet.#onAttrAjoutsDelta,
      rollCapacite: PersonnageSheet.#onRollCapacite,
      rollArme: PersonnageSheet.#onRollArme,
      rollAkimbo: PersonnageSheet.#onRollAkimbo,
      rollMainsNues: PersonnageSheet.#onRollMainsNues,
      reloadArme: PersonnageSheet.#onReloadArme,
      useConsommable: PersonnageSheet.#onUseConsommable,
      useMateriel: PersonnageSheet.#onUseMateriel,
      refillMateriel: PersonnageSheet.#onRefillMateriel,
      useActivable: PersonnageSheet.#onUseActivable,
      openBivouac: PersonnageSheet.#onOpenBivouac,
      rollChasseurs: PersonnageSheet.#onRollChasseurs,
      rollBlessure: PersonnageSheet.#onRollBlessure,
      rollEquipDamage: PersonnageSheet.#onRollEquipDamage,
      cycleWound: PersonnageSheet.#onCycleWound,
      toggleEquip: PersonnageSheet.#onToggleEquip,
      toggleDamageItem: PersonnageSheet.#onToggleDamageItem,
      toggleStyleUnique: PersonnageSheet.#onToggleStyleUnique,
      editItem: PersonnageSheet.#onEditItem,
      deleteItem: PersonnageSheet.#onDeleteItem,
      createItem: PersonnageSheet.#onCreateItem,
      pickOrigine: PersonnageSheet.#onPickOrigine,
      pickAntecedent: PersonnageSheet.#onPickAntecedent,
      pickTrait: PersonnageSheet.#onPickTrait,
      pickItem: PersonnageSheet.#onPickItem,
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
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    const scrollEl = root.querySelector(".bdl-scroll");

    const autoSize = (ta) => {
      ta.style.height = "auto";
      const minH = 160;
      const contentH = ta.scrollHeight + 8;
      // Si le texte est long, grandit pour occuper au moins le reste de la fenêtre (et plus si nécessaire)
      const rect = ta.getBoundingClientRect();
      const scrollRect = scrollEl?.getBoundingClientRect();
      const remainingH = (scrollRect && rect.top > 0)
        ? Math.max(minH, Math.floor(scrollRect.bottom - rect.top - 26))
        : minH;
      const targetH = contentH > minH ? Math.max(contentH, Math.min(contentH, remainingH)) : minH;
      ta.style.height = `${Math.max(targetH, contentH)}px`;
    };

    root.querySelectorAll(".bdl-auto-textarea").forEach(ta => {
      // Diffère d'une frame pour que le layout flex soit calculé
      requestAnimationFrame(() => autoSize(ta));
      ta.addEventListener("input", () => autoSize(ta));
    });
  }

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
    const capacites = items
      .filter(i => i.type === "capacite")
      .sort((a, b) => a.name.localeCompare(b.name, "fr"))
      .map(c => ({
        id: c.id,
        name: c.name,
        system: c.system,
        effectiveFortune: Boolean(c.system.fortune || actor.hasCapacityFortune?.(c.name) || sys.attributs?.[c.system.attributLie]?.effectiveFortune),
        effectiveAdversite: Boolean(c.system.adversite || actor.hasCapacityAdversite?.(c.name) || sys.attributs?.[c.system.attributLie]?.effectiveAdversite)
      }));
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
    const totalAttrAjouts = attributs.reduce((acc, a) => acc + Number(a.data?.ajouts || 0), 0);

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
      totalAttrAjouts,
      origines,
      antecedents,
      hasOrigine: origines.length >= 1,
      hasAntecedent: antecedents.length >= 1,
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

  static async #onAttrAjoutsDelta(_event, target) {
    const key = target.dataset.attr;
    const delta = Number(target.dataset.delta || 0);
    const attr = this.document.system.attributs?.[key];
    if (!attr) return;
    const cur = Number(attr.ajouts || 0);
    const next = Math.max(0, Math.min(10, cur + delta));
    if (next === cur) return;

    const updates = { [`system.attributs.${key}.ajouts`]: next };
    // Si Fortune augmente/diminue, ajuste la réserve courante en conséquence
    if (key === "fortune") {
      const curVal = Number(attr.value || 0);
      const oldTotal = Number(attr.total || 0);
      const newTotal = Number(attr.baseCalculee || 0) + next + Number(attr.mod || 0);
      if (delta > 0 && curVal >= oldTotal) updates["system.attributs.fortune.value"] = newTotal;
      else if (curVal > newTotal) updates["system.attributs.fortune.value"] = newTotal;
    }
    await this.document.update(updates);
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

    const tirsMax = Number(arme.system.tirsMax || 0);
    const tirsActuels = Number(arme.system.tirsActuels || 0);
    if (tirsMax > 0 && tirsActuels >= tirsMax) {
      ui.notifications.info(`${arme.name} est déjà chargée au maximum (${tirsActuels}/${tirsMax}).`);
      return;
    }

    // Déduit automatiquement le type de munition requis pour les armes à projectiles / explosives
    let neededType = arme.system.typeMunition;
    if (!neededType || neededType === "aucune") {
      if (arme.system.sousType === "projectile") neededType = "chargeur";
      else if (arme.system.sousType === "explosive") neededType = "explosive";
    }

    let stockMsg = "";
    if (neededType && neededType !== "aucune") {
      const labelMun = neededType === "chargeur" ? "Chargeur" : "Munition explosive";
      const mun = this.document.items.find(
        i => i.type === "munition" && i.system.typeMunition === neededType && Number(i.system.quantite || 0) > 0
      );
      if (!mun) {
        ui.notifications.warn(`Rechargement impossible : aucun « ${labelMun} » disponible dans l'inventaire.`);
        return;
      }
      const nextQty = Math.max(0, Number(mun.system.quantite || 0) - 1);
      await mun.update({ "system.quantite": nextQty });
      stockMsg = ` · -1 ${mun.name} (reste ${nextQty})`;
    }

    await arme.update({ "system.tirsActuels": tirsMax });
    ui.notifications.info(`${arme.name} rechargée (1 Geste)${stockMsg}.`);
  }

  static async #onUseConsommable(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) return this.document.useConsommable(item);
  }

  static async #onUseMateriel(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (item) return this.document.useMateriel(item);
  }

  static async #onRefillMateriel(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    await item.update({ "system.usages": Number(item.system.usagesMax || 1) });
    ui.notifications.info(`${item.name} réapprovisionné (${item.system.usagesMax}/${item.system.usagesMax}).`);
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

  static async #onToggleStyleUnique(_event, target) {
    const item = this.document.items.get(target.dataset.itemId);
    if (!item) return;
    await item.update({ "system.styleUnique": !item.system.styleUnique });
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

  /** @override */
  async _onDropItem(event, itemOrData) {
    const dropped = (itemOrData?.documentName === "Item")
      ? itemOrData
      : (itemOrData?.uuid ? await fromUuid(itemOrData.uuid) : null);

    if (dropped?.type === "origine" && this.document.items.some(i => i.type === "origine")) {
      ui.notifications.warn("Un personnage ne peut posséder qu'une seule Origine. Supprimez l'actuelle avant d'en ajouter une nouvelle.");
      return null;
    }
    if (dropped?.type === "antecedent" && this.document.items.some(i => i.type === "antecedent")) {
      ui.notifications.warn("Un personnage ne peut posséder qu'un seul Antécédent. Supprimez l'actuel avant d'en ajouter un nouveau.");
      return null;
    }
    return super._onDropItem(event, itemOrData);
  }

  static async #onCreateItem(_event, target) {
    const type = target.dataset.type || "materiel";
    if (type === "origine" && this.document.items.some(i => i.type === "origine")) {
      ui.notifications.warn("Ce personnage possède déjà une Origine.");
      return;
    }
    if (type === "antecedent" && this.document.items.some(i => i.type === "antecedent")) {
      ui.notifications.warn("Ce personnage possède déjà un Antécédent.");
      return;
    }
    const created = await this.document.createEmbeddedDocuments("Item", [{
      name: `Nouveau (${type})`,
      type
    }]);
    created[0]?.sheet?.render({ force: true });
  }

  static async #onPickOrigine() {
    if (this.document.items.some(i => i.type === "origine")) {
      ui.notifications.warn("Ce personnage possède déjà une Origine.");
      return;
    }
    const entries = await resolveAvailableItems("origine", "origines");
    const options = entries.map(e => `<option value="${e.uid}">${e.name} — Coût ${e.system.cout ?? 0} [${e.sourceLabel}]</option>`).join("");

    const res = await DialogV2.wait({
      window: { title: "Choisir une Origine", icon: "fa-solid fa-dna" },
      classes: ["bdl-dialog"],
      content: `
        <div class="bdl-dialog-form">
          <p class="bdl-dialog-subtitle">Sources consultées (sans doublon) : Compendiums → Objets du monde → Règles de base.</p>
          <select name="uid" style="width:100%">${options}</select>
        </div>
      `,
      buttons: [
        { action: "pick", label: "Ajouter", icon: "fa-solid fa-check", default: true, callback: (_e, btn) => ({ mode: "pick", uid: new FormData(btn.form).get("uid") }) },
        { action: "custom", label: "Créer nouveau...", icon: "fa-solid fa-plus", callback: () => ({ mode: "custom" }) },
        { action: "cancel", label: "Annuler", callback: () => false }
      ],
      rejectClose: false
    });
    if (!res || typeof res !== "object") return;

    if (res.mode === "custom") {
      const created = await this.document.createEmbeddedDocuments("Item", [{ name: "Nouvelle Origine", type: "origine" }]);
      created[0]?.sheet?.render({ force: true });
      return;
    }

    const chosen = entries.find(e => e.uid === res.uid);
    if (!chosen) return;
    const itemData = await toEmbeddedItemData(chosen, "origine");
    const toCreate = [itemData];

    // Si Automo : ajoute automatiquement le Trait Artificiel s'il n'est pas déjà présent
    if (itemData.system?.estAutomo && !this.document.items.some(i => i.type === "trait" && normalizeText(i.name) === "artificiel")) {
      toCreate.push(foundry.utils.deepClone(TRAIT_ARTIFICIEL_DATA));
    }
    await this.document.createEmbeddedDocuments("Item", toCreate);

    const extraPrime = Number(itemData.system?.modifiers?.prime || 0);
    if (extraPrime > 0) {
      await this.document.update({ "system.prime": Number(this.document.system.prime || 0) + extraPrime });
    }
  }

  static async #onPickAntecedent() {
    if (this.document.items.some(i => i.type === "antecedent")) {
      ui.notifications.warn("Ce personnage possède déjà un Antécédent.");
      return;
    }
    const entries = await resolveAvailableItems("antecedent", "antecedents");
    const options = entries.map(e => {
      const prime = Number(e.system.prime || 0).toLocaleString("fr-FR");
      const tag = e.system.automoUniquement ? " (Automo)" : "";
      return `<option value="${e.uid}">${e.name}${tag} — Prime ${prime} ¤ · Coût ${e.system.cout ?? 0} [${e.sourceLabel}]</option>`;
    }).join("");

    const res = await DialogV2.wait({
      window: { title: "Choisir un Antécédent", icon: "fa-solid fa-skull" },
      classes: ["bdl-dialog"],
      content: `
        <div class="bdl-dialog-form">
          <p class="bdl-dialog-subtitle">Sources consultées (sans doublon) : Compendiums → Objets du monde → Règles de base.</p>
          <select name="uid" style="width:100%">${options}</select>
        </div>
      `,
      buttons: [
        { action: "pick", label: "Ajouter", icon: "fa-solid fa-check", default: true, callback: (_e, btn) => ({ mode: "pick", uid: new FormData(btn.form).get("uid") }) },
        { action: "custom", label: "Créer nouveau...", icon: "fa-solid fa-plus", callback: () => ({ mode: "custom" }) },
        { action: "cancel", label: "Annuler", callback: () => false }
      ],
      rejectClose: false
    });
    if (!res || typeof res !== "object") return;

    if (res.mode === "custom") {
      const created = await this.document.createEmbeddedDocuments("Item", [{ name: "Nouvel Antécédent", type: "antecedent" }]);
      created[0]?.sheet?.render({ force: true });
      return;
    }

    const chosen = entries.find(e => e.uid === res.uid);
    if (!chosen) return;
    const itemData = await toEmbeddedItemData(chosen, "antecedent");
    await this.document.createEmbeddedDocuments("Item", [itemData]);

    // Ajoute automatiquement le crime et la prime de l'antécédent
    const updates = {};
    const addPrime = Number(itemData.system?.prime || 0);
    if (addPrime > 0) updates["system.prime"] = Number(this.document.system.prime || 0) + addPrime;
    const curCrimes = (this.document.system.identite?.crimes || "").trim();
    if (!curCrimes.toLowerCase().includes(itemData.name.toLowerCase())) {
      updates["system.identite.crimes"] = curCrimes ? `${curCrimes}, ${itemData.name}` : itemData.name;
    }
    if (Object.keys(updates).length) await this.document.update(updates);
  }

  static async #onPickTrait() {
    const entries = await resolveAvailableItems("trait", "traits");
    const positifs = entries.filter(e => e.system.categorie !== "negatif");
    const negatifs = entries.filter(e => e.system.categorie === "negatif");

    let selectHtml = "";
    if (entries.length > 0) {
      const optPos = positifs.map(e => `<option value="${e.uid}">${e.name} (${e.system.cout ?? 0} pts) [${e.sourceLabel}]</option>`).join("");
      const optNeg = negatifs.map(e => `<option value="${e.uid}">${e.name} (${e.system.cout ?? 0} pts) [${e.sourceLabel}]</option>`).join("");
      selectHtml = `
        <select name="uid" style="width:100%">
          ${optPos ? `<optgroup label="Traits positifs">${optPos}</optgroup>` : ""}
          ${optNeg ? `<optgroup label="Traits négatifs">${optNeg}</optgroup>` : ""}
        </select>
      `;
    } else {
      selectHtml = `<p class="bdl-alert-warn">Aucun Trait trouvé dans les Compendiums ni dans les Objets du monde. Créez des Traits dans l'onglet Objets (ou importez un compendium), ou cliquez sur « Créer nouveau... » ci-dessous.</p>`;
    }

    const buttons = [];
    if (entries.length > 0) {
      buttons.push({
        action: "pick",
        label: "Ajouter",
        icon: "fa-solid fa-check",
        default: true,
        callback: (_e, btn) => ({ mode: "pick", uid: new FormData(btn.form).get("uid") })
      });
    }
    buttons.push({
      action: "custom",
      label: "Créer nouveau...",
      icon: "fa-solid fa-plus",
      default: entries.length === 0,
      callback: () => ({ mode: "custom" })
    });
    buttons.push({ action: "cancel", label: "Annuler", callback: () => false });

    const res = await DialogV2.wait({
      window: { title: "Ajouter un Trait", icon: "fa-solid fa-tag" },
      classes: ["bdl-dialog"],
      content: `
        <div class="bdl-dialog-form">
          <p class="bdl-dialog-subtitle">Sources consultées (sans doublon) : Compendiums → Objets du monde.</p>
          ${selectHtml}
        </div>
      `,
      buttons,
      rejectClose: false
    });
    if (!res || typeof res !== "object") return;

    if (res.mode === "custom") {
      const created = await this.document.createEmbeddedDocuments("Item", [{ name: "Nouveau Trait", type: "trait" }]);
      created[0]?.sheet?.render({ force: true });
      return;
    }

    const chosen = entries.find(e => e.uid === res.uid);
    if (!chosen) return;
    const itemData = await toEmbeddedItemData(chosen, "trait");
    await this.document.createEmbeddedDocuments("Item", [itemData]);
  }

  static async #onPickItem(_event, target) {
    const type = target.dataset.type || "materiel";
    const labels = {
      arme: { title: "Ajouter une Arme", icon: "fa-solid fa-gun", cat: "armes", defName: "Nouvelle Arme" },
      armure: { title: "Ajouter une Armure", icon: "fa-solid fa-vest", cat: "armures", defName: "Nouvelle Armure" },
      accessoire: { title: "Ajouter un Accessoire", icon: "fa-solid fa-toolbox", cat: "accessoires", defName: "Nouvel Accessoire" },
      activable: { title: "Ajouter un Objet activable", icon: "fa-solid fa-bolt", cat: "activables", defName: "Nouvel Objet activable" },
      consommable: { title: "Ajouter un Consommable", icon: "fa-solid fa-capsules", cat: "consommables", defName: "Nouveau Consommable" },
      materiel: { title: "Ajouter un Matériel", icon: "fa-solid fa-screwdriver-wrench", cat: "materiel", defName: "Nouveau Matériel" },
      munition: { title: "Ajouter une Munition", icon: "fa-solid fa-bullseye", cat: "munitions", defName: "Nouvelle Munition" }
    };
    const meta = labels[type] || { title: `Ajouter (${type})`, icon: "fa-solid fa-box", cat: type, defName: `Nouveau (${type})` };

    const entries = await resolveAvailableItems(type, meta.cat);
    let selectHtml = "";
    if (entries.length > 0) {
      const opts = entries.map(e => {
        const prix = Number(e.system?.prix || 0);
        const prixStr = prix > 0 ? ` — ${prix.toLocaleString("fr-FR")} ¤` : "";
        return `<option value="${e.uid}">${e.name}${prixStr} [${e.sourceLabel}]</option>`;
      }).join("");
      selectHtml = `<select name="uid" style="width:100%">${opts}</select>`;
    } else {
      selectHtml = `<p class="bdl-alert-warn">Aucun objet de type « ${type} » trouvé dans les Compendiums ni dans les Objets du monde. Cliquez sur « Créer nouveau... » pour en créer un nouveau.</p>`;
    }

    const buttons = [];
    if (entries.length > 0) {
      buttons.push({
        action: "pick",
        label: "Ajouter",
        icon: "fa-solid fa-check",
        default: true,
        callback: (_e, btn) => ({ mode: "pick", uid: new FormData(btn.form).get("uid") })
      });
    }
    buttons.push({
      action: "custom",
      label: "Créer nouveau...",
      icon: "fa-solid fa-plus",
      default: entries.length === 0,
      callback: () => ({ mode: "custom" })
    });
    buttons.push({ action: "cancel", label: "Annuler", callback: () => false });

    const res = await DialogV2.wait({
      window: { title: meta.title, icon: meta.icon },
      classes: ["bdl-dialog"],
      content: `
        <div class="bdl-dialog-form">
          <p class="bdl-dialog-subtitle">Sources consultées (sans doublon) : Compendiums → Objets du monde.</p>
          ${selectHtml}
        </div>
      `,
      buttons,
      rejectClose: false
    });
    if (!res || typeof res !== "object") return;

    if (res.mode === "custom") {
      const created = await this.document.createEmbeddedDocuments("Item", [{ name: meta.defName, type }]);
      created[0]?.sheet?.render({ force: true });
      return;
    }

    const chosen = entries.find(e => e.uid === res.uid);
    if (!chosen) return;
    const itemData = await toEmbeddedItemData(chosen, type);
    await this.document.createEmbeddedDocuments("Item", [itemData]);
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
        { action: "cancel", label: "Annuler", callback: () => false }
      ],
      rejectClose: false
    });
    if (!chosen || chosen === "cancel" || chosen === "close") return;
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
