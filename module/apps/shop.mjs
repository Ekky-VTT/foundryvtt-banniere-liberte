import { SYSTEM_ID, SYSTEM_PATH, ceilMult } from "../config/constants.mjs";
import { VARIANTES_ARMES, VARIANTES_ARMURES, VARIANTES_MOTEURS } from "../config/variantes-config.mjs";
import { postSimpleChatCard } from "../documents/rolls.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

const SHOP_TABS = [
  { key: "arme", label: "Armes" },
  { key: "armure", label: "Armures" },
  { key: "accessoire", label: "Accessoires" },
  { key: "activable", label: "Activables" },
  { key: "consommable", label: "Consommables" },
  { key: "materiel", label: "Matériel & Mun." },
  { key: "spatial", label: "Vaisseaux & Modules" },
  { key: "vendre", label: "Revendre (50 %)" }
];

/**
 * Boutique Spatioport / Marché Noir en Solars (¤) — ApplicationV2 (Foundry V13–V14).
 * Découvre dynamiquement les objets du monde et de tous les compendiums installés.
 */
export class BanniereShop extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "bdl-shop",
    classes: ["bdl", "bdl-sheet", "bdl-shop"],
    position: { width: 920, height: 700 },
    window: { title: "Spatioport — Boutique & Marché Noir (¤)", icon: "fa-solid fa-store", resizable: true },
    actions: {
      switchTab: BanniereShop.#onSwitchTab,
      selectActor: BanniereShop.#onSelectActor,
      buyEntry: BanniereShop.#onBuyEntry,
      sellItem: BanniereShop.#onSellItem
    }
  };

  static PARTS = {
    main: {
      template: `${SYSTEM_PATH}/templates/apps/shop.html`,
      scrollable: [".bdl-scroll"]
    }
  };

  constructor({ actor = null, ...options } = {}) {
    super(options);
    this.activeTab = "arme";
    this.searchQuery = "";
    this.selectedVariante = "";
    this.actorId = actor?.id || game.user?.character?.id || game.actors.find(a => a.type === "personnage" && a.isOwner)?.id || "";
  }

  _getCurrentActor() {
    return this.actorId ? game.actors.get(this.actorId) : null;
  }

  async _collectCatalogForTab(tabKey) {
    const typeMap = {
      arme: ["arme"],
      armure: ["armure"],
      accessoire: ["accessoire"],
      activable: ["activable"],
      consommable: ["consommable"],
      materiel: ["materiel", "munition", "cargaison"],
      spatial: ["moteur", "moduleArmement", "moduleUtilitaire", "logicielOrdinav"]
    };
    const types = typeMap[tabKey] || [];
    const results = [];
    const modPct = Number(game.settings.get(SYSTEM_ID, "boutiqueModificateurPrix") || 0);
    const priceFactor = Math.max(0.1, 1 + modPct / 100);

    const varMult = tabKey === "arme"
      ? (VARIANTES_ARMES[this.selectedVariante]?.costMult || 1)
      : (tabKey === "armure"
        ? (VARIANTES_ARMURES[this.selectedVariante]?.costMult || 1)
        : (tabKey === "spatial" ? (VARIANTES_MOTEURS[this.selectedVariante]?.costMult || 1) : 1));

    const pushDoc = (source, packCol, doc) => {
      const basePrice = Number(doc.system?.prix ?? doc.system?.cout ?? doc.system?.prixUnitaire ?? 0);
      const finalPrice = ceilMult(basePrice * varMult, priceFactor);
      results.push({
        source,
        pack: packCol,
        id: doc._id || doc.id,
        docType: doc.documentName || "Item",
        type: doc.type,
        name: doc.name,
        prix: finalPrice
      });
    };

    // Items de tous les packs & du monde
    for (const pack of game.packs) {
      if (pack.documentName === "Item") {
        const idx = await pack.getIndex({ fields: ["system"] });
        for (const e of idx) if (types.includes(e.type)) pushDoc("pack", pack.collection, e);
      } else if (tabKey === "spatial" && pack.documentName === "Actor") {
        const idx = await pack.getIndex({ fields: ["system"] });
        for (const e of idx) if (e.type === "vaisseau") pushDoc("pack", pack.collection, { ...e, documentName: "Actor" });
      }
    }

    for (const it of game.items.filter(i => types.includes(i.type))) pushDoc("world", "", it);
    if (tabKey === "spatial") {
      for (const a of game.actors.filter(x => x.type === "vaisseau")) pushDoc("world", "", { ...a, id: a.id, documentName: "Actor" });
    }

    const q = this.searchQuery.trim().toLowerCase();
    return results
      .filter(r => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this._getCurrentActor();
    const ownedActors = game.actors.filter(a => a.type === "personnage" && a.isOwner);
    const isSell = this.activeTab === "vendre";
    const entries = isSell ? [] : await this._collectCatalogForTab(this.activeTab);
    const sellable = (isSell && actor)
      ? actor.items.filter(i => ["arme", "armure", "accessoire", "activable", "consommable", "materiel", "munition"].includes(i.type))
        .map(i => ({ id: i.id, name: i.name, type: i.type, resale: Math.floor(Number(i.system.prix || 0) * 0.5) }))
      : [];

    const variantes = this.activeTab === "arme"
      ? VARIANTES_ARMES
      : (this.activeTab === "armure" ? VARIANTES_ARMURES : (this.activeTab === "spatial" ? VARIANTES_MOTEURS : null));

    return {
      ...context,
      tabs: SHOP_TABS,
      activeTab: this.activeTab,
      actor,
      ownedActors,
      entries,
      sellable,
      isSell,
      variantes,
      selectedVariante: this.selectedVariante,
      searchQuery: this.searchQuery,
      modPct: Number(game.settings.get(SYSTEM_ID, "boutiqueModificateurPrix") || 0)
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    root.querySelector("#bdl-shop-actor")?.addEventListener("change", (ev) => {
      this.actorId = ev.target.value;
      this.render();
    });
    root.querySelector("#bdl-shop-search")?.addEventListener("input", (ev) => {
      this.searchQuery = ev.target.value;
      this.render();
    });
    root.querySelector("#bdl-shop-variante")?.addEventListener("change", (ev) => {
      this.selectedVariante = ev.target.value;
      this.render();
    });
  }

  static #onSwitchTab(_e, t) {
    this.activeTab = t.dataset.tab;
    this.selectedVariante = "";
    this.render();
  }

  static #onSelectActor(_e, t) {
    this.actorId = t.value;
    this.render();
  }

  static async #onBuyEntry(_e, t) {
    const actor = this._getCurrentActor();
    if (!actor) return ui.notifications.warn("Sélectionnez un personnage acheteur.");

    const price = Number(t.dataset.price || 0);
    const solars = Number(actor.system.solars || 0);
    if (solars < price) return ui.notifications.error(`Fonds insuffisants (${solars} ¤ < ${price} ¤).`);

    const source = t.dataset.source;
    const packCol = t.dataset.pack;
    const id = t.dataset.id;
    const docType = t.dataset.docType;

    let doc = null;
    if (source === "pack") doc = await game.packs.get(packCol)?.getDocument(id);
    else doc = docType === "Actor" ? game.actors.get(id) : game.items.get(id);
    if (!doc) return;

    await actor.update({ "system.solars": solars - price });

    if (docType === "Actor") {
      const data = doc.toObject();
      data.ownership = { [game.user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER };
      await Actor.create(data);
    } else {
      const data = doc.toObject();
      if (this.selectedVariante && ("variante" in (data.system || {}))) {
        data.system.variante = this.selectedVariante;
      }
      await actor.createEmbeddedDocuments("Item", [data]);
    }

    await postSimpleChatCard(actor, "Transaction Spatioport", `<p><strong>${actor.name}</strong> achète <strong>${doc.name}</strong> pour <strong>${price.toLocaleString("fr-FR")} ¤</strong>.</p>`);
    this.render();
  }

  static async #onSellItem(_e, t) {
    const actor = this._getCurrentActor();
    const item = actor?.items.get(t.dataset.id);
    if (!item) return;
    const resale = Math.floor(Number(item.system.prix || 0) * 0.5);
    await actor.update({ "system.solars": Number(actor.system.solars || 0) + resale });
    await item.delete();
    await postSimpleChatCard(actor, "Revente Spatioport", `<p><strong>${actor.name}</strong> revend <strong>${item.name}</strong> pour <strong>+${resale.toLocaleString("fr-FR")} ¤</strong>.</p>`);
    this.render();
  }
}
