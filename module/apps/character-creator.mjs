import {
  SYSTEM_ID,
  SYSTEM_PATH,
  ATTRIBUT_LIST,
  BASE_ATTRIBUT_KEYS,
  ceilDiv,
  normalizeText
} from "../config/constants.mjs";
import {
  CREATION_BUDGETS,
  ORIGINES_PRESETS,
  ANTECEDENTS_PRESETS,
  TRAIT_ARTIFICIEL_DATA,
  DEFAULT_COMMUNICATOR
} from "../config/creation-config.mjs";
import { CAPACITES_REF } from "../config/rules-config.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * Retourne le coût signé d'un Trait :
 * - Trait négatif : toujours <= 0 (rapporte des points), qu'il soit saisi "2" ou "-2".
 * - Trait positif : toujours >= 0 (coûte des points).
 */
function getSignedTraitCost(t) {
  const raw = Number(t?.system?.cout ?? t?.cout ?? 0);
  const cat = t?.system?.categorie || (raw < 0 ? "negatif" : "positif");
  return cat === "negatif" ? -Math.abs(raw) : Math.abs(raw);
}

/**
 * Assistant de création de personnage (9 étapes du livre en 6 écrans) — ApplicationV2 (V13–V14).
 * Fonctionne avec les préréglages mécaniques intégrés ET découvre automatiquement
 * les compendiums/objets du monde ou d'un futur module d'import PDF.
 */
export class BanniereCharacterCreator extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "bdl-character-creator",
    classes: ["bdl", "bdl-sheet", "bdl-creator"],
    position: { width: 980, height: 760 },
    window: { title: "Créer un Pirate — La Bannière de la Liberté", icon: "fa-solid fa-skull-crossbones", resizable: true },
    actions: {
      goStep: BanniereCharacterCreator.#onGoStep,
      prevStep: BanniereCharacterCreator.#onPrevStep,
      nextStep: BanniereCharacterCreator.#onNextStep,
      pickPortrait: BanniereCharacterCreator.#onPickPortrait,
      selectOrigine: BanniereCharacterCreator.#onSelectOrigine,
      selectAntecedent: BanniereCharacterCreator.#onSelectAntecedent,
      selectAntecedentCapChoice: BanniereCharacterCreator.#onSelectAntecedentCapChoice,
      attrDelta: BanniereCharacterCreator.#onAttrDelta,
      toggleTrait: BanniereCharacterCreator.#onToggleTrait,
      addCustomTrait: BanniereCharacterCreator.#onAddCustomTrait,
      removeTrait: BanniereCharacterCreator.#onRemoveTrait,
      capDelta: BanniereCharacterCreator.#onCapDelta,
      toggleStartItem: BanniereCharacterCreator.#onToggleStartItem,
      finalize: BanniereCharacterCreator.#onFinalize
    }
  };

  static PARTS = {
    main: {
      template: `${SYSTEM_PATH}/templates/apps/character-creator.html`,
      scrollable: [".bdl-scroll"]
    }
  };

  constructor(options = {}) {
    super(options);
    this.step = 1;
    this.creatorState = {
      name: "Nouveau Pirate",
      img: "icons/svg/mystery-man.svg",
      age: "",
      navire: "",
      concept: "",
      origineIdx: 8, // Terrien par défaut
      antecedentIdx: -1, // Aucun
      antecedentCapChoice: "",
      attrSpent: { caractere: 0, discernement: 0, maitrise: 0, prestance: 0, robustesse: 0, vigueur: 0, fortune: 0 },
      selectedTraitKeys: [],
      customTraits: [], // { key, name, categorie, cout, parametre }
      capSpent: {}, // { [nom]: points dépensés (0..3) }
      cartItemIds: []
    };
    this._catalog = null;
  }

  async _loadCatalog() {
    if (this._catalog) return this._catalog;

    const collectItems = async (type, category) => {
      const found = [];
      const seen = new Set();
      // 1. Packs enregistrés explicitement via API
      const regPacks = game.laBanniere?.getRegisteredPacks(category) || [];
      // 2. Tous les packs Item du monde/modules
      const candidatePacks = new Set(regPacks);
      for (const pack of game.packs) {
        if (pack.documentName === "Item") candidatePacks.add(pack.collection);
      }
      for (const col of candidatePacks) {
        const pack = game.packs.get(col);
        if (!pack) continue;
        const idx = await pack.getIndex({ fields: ["system"] });
        for (const entry of idx) {
          if (entry.type === type && !seen.has(normalizeText(entry.name))) {
            seen.add(normalizeText(entry.name));
            found.push({ source: "pack", pack: col, id: entry._id, name: entry.name, img: entry.img, system: entry.system || {} });
          }
        }
      }
      // 3. Items du monde
      for (const it of game.items.filter(i => i.type === type)) {
        if (!seen.has(normalizeText(it.name))) {
          seen.add(normalizeText(it.name));
          found.push({ source: "world", id: it.id, name: it.name, img: it.img, system: it.system });
        }
      }
      return found.sort((a, b) => a.name.localeCompare(b.name, "fr"));
    };

    const packOrigines = await collectItems("origine", "origines");
    const packAntecedents = await collectItems("antecedent", "antecedents");
    const packTraits = await collectItems("trait", "traits");
    const shopGear = [
      ...(await collectItems("arme", "armes")),
      ...(await collectItems("armure", "armures")),
      ...(await collectItems("accessoire", "accessoires")),
      ...(await collectItems("activable", "activables")),
      ...(await collectItems("consommable", "consommables")),
      ...(await collectItems("materiel", "materiel")),
      ...(await collectItems("munition", "munitions"))
    ];

    this._catalog = {
      origines: packOrigines.length ? packOrigines : ORIGINES_PRESETS.map((o, idx) => ({ source: "preset", id: `preset-o-${idx}`, name: o.name, system: o })),
      antecedents: packAntecedents.length ? packAntecedents : ANTECEDENTS_PRESETS.map((a, idx) => ({ source: "preset", id: `preset-a-${idx}`, name: a.name, system: a })),
      traits: packTraits,
      shopGear
    };
    return this._catalog;
  }

  _computePreview(catalog) {
    const origine = catalog.origines[this.creatorState.origineIdx] || catalog.origines[0];
    const antecedent = this.creatorState.antecedentIdx >= 0 ? catalog.antecedents[this.creatorState.antecedentIdx] : null;
    const estAutomo = Boolean(origine?.system?.estAutomo);
    const estShahmarane = Boolean(origine?.system?.estShahmarane);

    // Attributs
    const allowFortune = Boolean(game.settings.get(SYSTEM_ID, "autoriserFortuneCreation"));
    const attrs = {};
    let attrPointsSpent = 0;
    for (const def of ATTRIBUT_LIST) {
      const k = def.key;
      const base = CREATION_BUDGETS.attributBase
        + Number(origine?.system?.modifiers?.attributs?.[k] || 0)
        + Number(antecedent?.system?.modifiers?.attributs?.[k] || 0);
      const spent = Number(this.creatorState.attrSpent[k] || 0);
      attrPointsSpent += spent;
      attrs[k] = { ...def, base, spent, total: Math.max(0, base + spent), editable: !def.isFortune || allowFortune };
    }

    // Traits budget (8 pts - Origine - Antécédent - Traits sélectionnés)
    const allTraits = [
      ...catalog.traits.filter(t => this.creatorState.selectedTraitKeys.includes(t.id)),
      ...this.creatorState.customTraits
    ].map(t => {
      const signedCost = getSignedTraitCost(t);
      return { ...t, signedCost, isNegatif: signedCost < 0 || t.system?.categorie === "negatif" };
    });
    let traitSpent = Number(origine?.system?.cout || 0) + Number(antecedent?.system?.cout || 0);
    let bonusCapFromTraits = 0;
    for (const t of allTraits) {
      traitSpent += t.signedCost;
      bonusCapFromTraits += Number(t.system?.modifiers?.budgetCapacites || 0);
    }
    const traitRemaining = CREATION_BUDGETS.traitPoints - traitSpent;

    // Capacités offertes (rang 1) + budget (10 + Origine + Traits)
    const freeCaps = new Set();
    for (const c of (origine?.system?.capacitesOffertes || [])) if (c) freeCaps.add(normalizeText(c));
    for (const c of (antecedent?.system?.capacitesOffertes || [])) if (c) freeCaps.add(normalizeText(c));
    if (this.creatorState.antecedentCapChoice) freeCaps.add(normalizeText(this.creatorState.antecedentCapChoice));

    const capBudget = CREATION_BUDGETS.capacitePoints
      + Number(origine?.system?.modifiers?.budgetCapacites || 0)
      + bonusCapFromTraits;

    let capPointsSpent = 0;
    const capEntries = CAPACITES_REF.map(def => {
      const n = normalizeText(def.nom);
      const freeRank = freeCaps.has(n) ? 1 : 0;
      const maxSpendable = Math.max(0, CREATION_BUDGETS.capaciteMaxSpend - freeRank);
      const spent = Math.min(maxSpendable, Number(this.creatorState.capSpent[def.nom] || 0));
      capPointsSpent += spent;
      const baseRank = freeRank + spent;
      const hasAntecedentBonus = Boolean(antecedent) && (baseRank > 0);
      const finalVal = baseRank + (hasAntecedentBonus ? 1 : 0);
      const forbidden = (estAutomo && def.interditAutomo) || (def.restreint === "shahmaraneOuCobaye" && !estShahmarane);
      return { ...def, freeRank, spent, maxSpendable, baseRank, hasAntecedentBonus, finalVal, forbidden };
    });

    const activeCapCount = capEntries.filter(c => c.finalVal > 0).length;

    // Solars de départ
    const fixedBudget = Number(antecedent?.system?.budgetDepartFixe || 0);
    const unusedTraitsConvert = fixedBudget > 0 ? 0 : Math.min(CREATION_BUDGETS.maxUnusedTraitPointsToSolars, Math.max(0, traitRemaining));
    const startSolars = fixedBudget > 0
      ? fixedBudget
      : CREATION_BUDGETS.baseSolars + unusedTraitsConvert * CREATION_BUDGETS.solarsPerUnusedTraitPoint;

    let cartCost = 0;
    for (const id of this.creatorState.cartItemIds) {
      const it = catalog.shopGear.find(g => g.id === id);
      if (it) cartCost += Number(it.system?.prix || 0);
    }

    // Secondaires prévisionnelles
    const CAR = attrs.caractere.total;
    const DIS = attrs.discernement.total;
    const MAI = attrs.maitrise.total;
    const PRE = attrs.prestance.total;
    const ROB = attrs.robustesse.total;
    const VIG = attrs.vigueur.total;
    const FOR = attrs.fortune.total;
    const endVal = capEntries.find(c => c.nom === "Endurance")?.finalVal || 0;
    const espVal = capEntries.find(c => c.nom === "Esprit critique")?.finalVal || 0;
    const refVal = capEntries.find(c => c.nom === "Réflexes")?.finalVal || 0;

    const prime = Number(origine?.system?.modifiers?.prime || 0) + Number(antecedent?.system?.prime || 0);

    const sec = {
      pvMax: Math.min(CREATION_BUDGETS.pvMaxPJ, (ROB + VIG) * 3 + endVal),
      rdcMax: Math.min(CREATION_BUDGETS.rdcMaxPJ, VIG + FOR),
      sb: ROB + VIG + endVal + (estAutomo ? 4 : 0),
      carrure: (ROB + PRE) * 2,
      rapidite: Math.max(1, (MAI + VIG) * 2),
      resPhys: (ROB + VIG) * 2 + (estAutomo ? 6 : 0) + Number(antecedent?.system?.modifiers?.secondaires?.resPhys || 0),
      esquive: ceilDiv(DIS + MAI, 4) + ceilDiv(refVal, 2) + Number(antecedent?.system?.modifiers?.secondaires?.esquive || 0),
      resMent: (CAR + PRE) * 2 + espVal + Number(antecedent?.system?.modifiers?.secondaires?.resMent || 0),
      aplomb: (CAR + DIS) * 2 + Number(antecedent?.system?.modifiers?.secondaires?.aplomb || 0)
    };

    const errors = [];
    if (!this.creatorState.name.trim()) errors.push("Indiquez un nom de personnage.");
    if (attrPointsSpent !== CREATION_BUDGETS.attributPoints) errors.push(`Attributs : ${attrPointsSpent}/${CREATION_BUDGETS.attributPoints} pts répartis.`);
    if (traitRemaining < 0) errors.push(`Budget Traits dépassé (${traitRemaining}).`);
    if (allTraits.length < CREATION_BUDGETS.minExtraTraits) errors.push(`Minimum ${CREATION_BUDGETS.minExtraTraits} Traits requis en plus de l'Origine/Antécédent.`);
    if (antecedent?.system?.capaciteChoix?.length && !this.creatorState.antecedentCapChoice) {
      errors.push(`Choisissez la Capacité offerte par l'Antécédent (${antecedent.system.capaciteChoix.join(" ou ")}).`);
    }
    if (capPointsSpent !== capBudget) errors.push(`Capacités : ${capPointsSpent}/${capBudget} pts répartis.`);
    if (activeCapCount > CREATION_BUDGETS.maxCapacitesCount) errors.push(`Maximum ${CREATION_BUDGETS.maxCapacitesCount} Capacités autorisées.`);
    if (cartCost > startSolars) errors.push(`Solars dépassés (${cartCost} / ${startSolars} ¤).`);

    return {
      origine,
      antecedent,
      estAutomo,
      estShahmarane,
      attrs: Object.values(attrs),
      attrPointsSpent,
      attrRemaining: CREATION_BUDGETS.attributPoints - attrPointsSpent,
      allTraits,
      traitRemaining,
      capBudget,
      capPointsSpent,
      capRemaining: capBudget - capPointsSpent,
      capEntries,
      activeCapCount,
      startSolars,
      cartCost,
      solarsRestants: startSolars - cartCost,
      prime,
      sec,
      errors
    };
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const catalog = await this._loadCatalog();
    const preview = this._computePreview(catalog);

    // Filtre des Antécédents si Automo (uniquement Déplombé)
    const antecedentsList = catalog.antecedents.map((a, idx) => ({
      ...a,
      idx,
      disabled: preview.estAutomo ? !a.system.automoUniquement : Boolean(a.system.automoUniquement),
      selected: this.creatorState.antecedentIdx === idx
    }));

    return {
      ...context,
      step: this.step,
      state: this.creatorState,
      catalog,
      originesList: catalog.origines.map((o, idx) => ({ ...o, idx, selected: this.creatorState.origineIdx === idx })),
      antecedentsList,
      traitsList: catalog.traits.map(t => {
        const signedCost = getSignedTraitCost(t);
        return {
          ...t,
          signedCost,
          isNegatif: signedCost < 0 || t.system?.categorie === "negatif",
          selected: this.creatorState.selectedTraitKeys.includes(t.id)
        };
      }),
      shopGear: catalog.shopGear.map(g => ({ ...g, inCart: this.creatorState.cartItemIds.includes(g.id) })),
      preview,
      budgets: CREATION_BUDGETS
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    root.querySelectorAll("[data-bind]").forEach(el => {
      el.addEventListener("input", () => {
        this.creatorState[el.dataset.bind] = el.value;
      });
    });
  }

  static #onGoStep(_e, t) { this.step = Number(t.dataset.step || 1); this.render(); }
  static #onPrevStep() { this.step = Math.max(1, this.step - 1); this.render(); }
  static #onNextStep() { this.step = Math.min(6, this.step + 1); this.render(); }

  static #onPickPortrait() {
    const FP = foundry.applications.apps.FilePicker.implementation;
    new FP({ type: "image", current: this.creatorState.img, callback: p => { this.creatorState.img = p; this.render(); } }).render(true);
  }

  static #onSelectOrigine(_e, t) {
    this.creatorState.origineIdx = Number(t.dataset.idx);
    this.creatorState.antecedentIdx = -1;
    this.creatorState.antecedentCapChoice = "";
    this.render();
  }

  static #onSelectAntecedent(_e, t) {
    const idx = Number(t.dataset.idx);
    if (this.creatorState.antecedentIdx === idx) {
      this.creatorState.antecedentIdx = -1;
      this.creatorState.antecedentCapChoice = "";
    } else {
      this.creatorState.antecedentIdx = idx;
      const chosenAnt = this._catalog?.antecedents?.[idx];
      this.creatorState.antecedentCapChoice = chosenAnt?.system?.capaciteChoix?.[0] || "";
    }
    this.render();
  }

  static #onSelectAntecedentCapChoice(_e, t) {
    this.creatorState.antecedentCapChoice = t.dataset.cap;
    this.render();
  }

  static #onAttrDelta(_e, t) {
    const key = t.dataset.attr;
    const delta = Number(t.dataset.delta);
    const catalog = this._catalog;
    const prev = this._computePreview(catalog);
    const cur = prev.attrs.find(a => a.key === key);
    if (!cur || !cur.editable) return;
    if (delta > 0 && (prev.attrRemaining <= 0 || cur.total >= CREATION_BUDGETS.attributMax)) return;
    if (delta < 0 && cur.spent <= 0) return;
    this.creatorState.attrSpent[key] = Math.max(0, cur.spent + delta);
    this.render();
  }

  static #onToggleTrait(_e, t) {
    const id = t.dataset.id;
    if (this.creatorState.selectedTraitKeys.includes(id)) {
      this.creatorState.selectedTraitKeys = this.creatorState.selectedTraitKeys.filter(x => x !== id);
    } else {
      this.creatorState.selectedTraitKeys.push(id);
    }
    this.render();
  }

  static async #onAddCustomTrait() {
    const root = this.element;
    const name = root.querySelector("#bdl-custom-trait-name")?.value?.trim();
    const catSelect = root.querySelector("#bdl-custom-trait-cat")?.value || "positif";
    const rawCout = Number(root.querySelector("#bdl-custom-trait-cout")?.value || 0);
    if (!name) return;
    const isNeg = catSelect === "negatif" || rawCout < 0;
    const signedCout = isNeg ? -Math.abs(rawCout) : Math.abs(rawCout);
    this.creatorState.customTraits.push({
      id: `custom-${Date.now()}`,
      name,
      system: { categorie: isNeg ? "negatif" : "positif", cout: signedCout, description: "" }
    });
    this.render();
  }

  static #onRemoveTrait(_e, t) {
    const id = t.dataset.id;
    this.creatorState.customTraits = this.creatorState.customTraits.filter(x => x.id !== id);
    this.creatorState.selectedTraitKeys = this.creatorState.selectedTraitKeys.filter(x => x !== id);
    this.render();
  }

  static #onCapDelta(_e, t) {
    const nom = t.dataset.cap;
    const delta = Number(t.dataset.delta);
    const preview = this._computePreview(this._catalog);
    const entry = preview.capEntries.find(c => c.nom === nom);
    if (!entry || entry.forbidden) return;
    if (delta > 0) {
      if (preview.capRemaining <= 0) return;
      if (entry.spent >= entry.maxSpendable) return;
      if (entry.baseRank === 0 && preview.activeCapCount >= CREATION_BUDGETS.maxCapacitesCount) return;
    }
    const next = Math.max(0, Math.min(entry.maxSpendable, entry.spent + delta));
    this.creatorState.capSpent[nom] = next;
    this.render();
  }

  static #onToggleStartItem(_e, t) {
    const id = t.dataset.id;
    if (this.creatorState.cartItemIds.includes(id)) {
      this.creatorState.cartItemIds = this.creatorState.cartItemIds.filter(x => x !== id);
    } else {
      this.creatorState.cartItemIds.push(id);
    }
    this.render();
  }

  static async #onFinalize() {
    const catalog = await this._loadCatalog();
    const preview = this._computePreview(catalog);

    if (preview.errors.length && !game.user.isGM) {
      ui.notifications.error(`Création incomplète : ${preview.errors[0]}`);
      return;
    }

    const attrPayload = {};
    for (const a of preview.attrs) {
      if (a.isFortune) {
        attrPayload.fortune = { value: a.total, max: CREATION_BUDGETS.attributBase, ajouts: a.spent };
      } else {
        attrPayload[a.key] = { value: CREATION_BUDGETS.attributBase, ajouts: a.spent };
      }
    }

    const actor = await Actor.create({
      name: this.creatorState.name.trim() || "Nouveau Pirate",
      type: "personnage",
      img: this.creatorState.img,
      system: {
        identite: {
          age: this.creatorState.age,
          navire: this.creatorState.navire,
          concept: this.creatorState.concept,
          crimes: preview.antecedent ? preview.antecedent.name : ""
        },
        prime: preview.prime,
        solars: Math.max(0, preview.solarsRestants),
        profil: {
          estAutomo: preview.estAutomo,
          estDeplombe: Boolean(preview.antecedent && normalizeText(preview.antecedent.name).includes("deplombe")),
          estShahmarane: preview.estShahmarane
        },
        attributs: attrPayload
      }
    });

    const embedded = [];
    // Origine
    if (preview.origine) {
      embedded.push({ name: preview.origine.name, type: "origine", system: foundry.utils.deepClone(preview.origine.system) });
    }
    // Antécédent
    if (preview.antecedent) {
      embedded.push({ name: preview.antecedent.name, type: "antecedent", system: foundry.utils.deepClone(preview.antecedent.system) });
    }
    // Trait Artificiel auto pour Automo
    if (preview.estAutomo) {
      embedded.push(foundry.utils.deepClone(TRAIT_ARTIFICIEL_DATA));
    }
    // Traits sélectionnés
    for (const t of preview.allTraits) {
      embedded.push({ name: t.name, type: "trait", system: foundry.utils.deepClone(t.system || {}) });
    }
    // Capacités (avec +1 Antécédent déjà intégré dans finalVal)
    for (const c of preview.capEntries.filter(x => x.finalVal > 0)) {
      embedded.push({
        name: c.nom,
        type: "capacite",
        system: { valeur: c.finalVal, attributLie: c.attribut, passif: c.passif }
      });
    }
    // Communicateur gratuit par défaut
    embedded.push(foundry.utils.deepClone(DEFAULT_COMMUNICATOR));

    // Achats de départ
    for (const id of this.creatorState.cartItemIds) {
      const g = catalog.shopGear.find(x => x.id === id);
      if (g) {
        if (g.source === "pack") {
          const doc = await game.packs.get(g.pack)?.getDocument(g.id);
          if (doc) embedded.push(doc.toObject());
        } else if (g.source === "world") {
          const doc = game.items.get(g.id);
          if (doc) embedded.push(doc.toObject());
        }
      }
    }

    await actor.createEmbeddedDocuments("Item", embedded);
    // Initialise PV et RDC au max calculé
    await actor.update({
      "system.secondaires.pv.value": actor.system.secondaires.pv.max,
      "system.secondaires.rdc.value": actor.system.secondaires.rdc.max
    });

    ui.notifications.info(`Pirate « ${actor.name} » créé avec succès !`);
    actor.sheet.render({ force: true });
    this.close();
  }
}
