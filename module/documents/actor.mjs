import {
  BASE_ATTRIBUT_KEYS,
  ALL_ATTRIBUT_KEYS,
  GRAVITE_MODES,
  RADIATION_NIVEAUX,
  ceilDiv,
  ceilMult,
  normalizeText
} from "../config/constants.mjs";
import { CREATION_BUDGETS } from "../config/creation-config.mjs";
import { MALADIES_REF, getPrimeChasseurDD, getPrimeSocialMods } from "../config/rules-config.mjs";
import { getVarianteArmure, getVarianteMoteur } from "../config/variantes-config.mjs";
import { executeMoteur3dRoll, promptActionRollDialog } from "./rolls.mjs";
import {
  rollArmePersonnage,
  rollMainsNues,
  openBivouacDialog,
  useConsommable,
  useMateriel,
  useActivable,
  rollChasseursDePrimes
} from "./combat-sol.mjs";
import {
  rollCommandementNavire,
  executeActionDeBord,
  executeManoeuvreAstronef,
  rollModuleArmement,
  rollTableAvaries,
  rollInterscission,
  resetTourVaisseau
} from "./combat-spatial.mjs";

/**
 * Classe Document Actor unifiée pour La Bannière de la Liberté (PJ, PNJ, Vaisseau).
 */
export class BanniereActor extends Actor {
  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    if (this.type === "personnage") this._preparePersonnageData();
    else if (this.type === "pnj") this._preparePNJData();
    else if (this.type === "vaisseau") this._prepareVaisseauData();
  }

  /* =========================================================================
   * DÉRIVATIONS : PERSONNAGE (PJ)
   * ========================================================================= */
  _preparePersonnageData() {
    const sys = this.system;
    const derived = {
      bonusDegatsMelee: 0,
      bonusChargeEffort: 0,
      apneeMinutes: 0,
      sprint: 0,
      saut: 1,
      canSprint: true,
      canJump: true,
      poissard: false,
      bourrin: false,
      mainLourde: false,
      poingsAcier: false,
      tireurElite: false,
      metabolisme: false,
      ambidextre: false,
      athletique: false,
      sciatique: false,
      increvable: false,
      age: false,
      hasFlingueFetiche: false,
      hasLameFetiche: false,
      hasStyleUnique: false,
      prudenceExcessive: Boolean(sys.sante?.prudenceExcessiveActive),
      hasAnyBlessure: false,
      primeChasseurDD: getPrimeChasseurDD(sys.prime),
      primeSocial: getPrimeSocialMods(sys.prime),
      capacitesCount: 0,
      capacitesMax: CREATION_BUDGETS.maxCapacitesCount
    };

    const items = this.items;
    const origines = items.filter(i => i.type === "origine");
    const antecedents = items.filter(i => i.type === "antecedent");
    const traits = items.filter(i => i.type === "trait");
    const capacites = items.filter(i => i.type === "capacite");
    const armuresEquipees = items.filter(i => i.type === "armure" && i.system.equipe);
    const accessoiresEquipes = items.filter(i => i.type === "accessoire" && i.system.equipe);
    const activables = items.filter(i => i.type === "activable");

    derived.capacitesCount = capacites.length;

    // 1. Collecte des modificateurs structurés (Origines + Antécédents + Traits) avec traçabilité pour infobulles
    const fmtSign = (n) => (n >= 0 ? `+${n}` : `${n}`);
    const modAttr = Object.fromEntries(ALL_ATTRIBUT_KEYS.map(k => [k, 0]));
    const attrSources = Object.fromEntries(ALL_ATTRIBUT_KEYS.map(k => [k, []]));
    const modSec = { pv: 0, rdc: 0, carrure: 0, rapidite: 0, resPhys: 0, esquive: 0, resMent: 0, aplomb: 0, sb: 0 };
    const secSources = { pv: [], rdc: [], carrure: [], rapidite: [], resPhys: [], esquive: [], resMent: [], aplomb: [], sb: [] };
    const fortAttrSet = new Set();
    const advAttrSet = new Set();
    const fortAttrSources = Object.fromEntries(ALL_ATTRIBUT_KEYS.map(k => [k, []]));
    const advAttrSources = Object.fromEntries(ALL_ATTRIBUT_KEYS.map(k => [k, []]));
    const fortCapSet = new Set();
    const advCapSet = new Set();

    const applyModifierBlock = (mods, sourceLabel) => {
      if (!mods) return;
      for (const k of ALL_ATTRIBUT_KEYS) {
        const v = Number(mods.attributs?.[k] || 0);
        if (v !== 0) {
          modAttr[k] += v;
          attrSources[k].push(`${fmtSign(v)} ${sourceLabel}`);
        }
      }
      for (const k of Object.keys(modSec)) {
        const v = Number(mods.secondaires?.[k] || 0);
        if (v !== 0) {
          modSec[k] += v;
          secSources[k].push(`${fmtSign(v)} ${sourceLabel}`);
        }
      }
      for (const a of (mods.fortuneAttributs || [])) {
        if (a) {
          fortAttrSet.add(a);
          if (fortAttrSources[a]) fortAttrSources[a].push(sourceLabel);
        }
      }
      for (const a of (mods.adversiteAttributs || [])) {
        if (a) {
          advAttrSet.add(a);
          if (advAttrSources[a]) advAttrSources[a].push(sourceLabel);
        }
      }
      for (const c of (mods.fortuneCapacites || [])) if (c) fortCapSet.add(normalizeText(c));
      for (const c of (mods.adversiteCapacites || [])) if (c) advCapSet.add(normalizeText(c));
    };

    for (const o of origines) {
      applyModifierBlock(o.system.modifiers, `${o.name} (Origine)`);
      if (o.system.estAutomo) sys.profil.estAutomo = true;
      if (o.system.estShahmarane) sys.profil.estShahmarane = true;
    }
    for (const a of antecedents) {
      applyModifierBlock(a.system.modifiers, `${a.name} (Antécédent)`);
      if (normalizeText(a.name).includes("deplombe")) sys.profil.estDeplombe = true;
    }
    for (const t of traits) {
      applyModifierBlock(t.system.modifiers, `${t.name} (Trait)`);
      const cle = normalizeText(t.system.cleMecanique || t.name);
      if (cle.includes("poissard")) derived.poissard = true;
      if (cle.includes("bourrin")) derived.bourrin = true;
      if (cle.includes("main lourde")) derived.mainLourde = true;
      if (cle.includes("poings d'acier") || cle.includes("poings d acier")) derived.poingsAcier = true;
      if (cle.includes("tireur d'elite") || cle.includes("tireur d elite")) derived.tireurElite = true;
      if (cle.includes("metabolisme")) derived.metabolisme = true;
      if (cle.includes("ambidextre")) derived.ambidextre = true;
      if (cle.includes("athletique")) derived.athletique = true;
      if (cle.includes("sciatique")) derived.sciatique = true;
      if (cle.includes("increvable")) derived.increvable = true;
      if (cle === "age" || cle === "agee") derived.age = true;
      if (cle.includes("flingue fetiche")) derived.hasFlingueFetiche = true;
      if (cle.includes("lame fetiche")) derived.hasLameFetiche = true;
      if (cle.includes("style unique")) derived.hasStyleUnique = true;
      if (cle.includes("cyborg partiel")) sys.profil.estCyborgPartiel = true;
      if (cle.includes("mecanisation complete")) sys.profil.estCyborgComplet = true;
    }

    // Maladies → ▼ automatiques sur attributs
    for (const [mKey, mDef] of Object.entries(MALADIES_REF)) {
      const st = sys.sante?.maladies?.[mKey];
      if (st && st !== "aucune" && mDef.adversiteAttributs) {
        for (const ak of mDef.adversiteAttributs) advAttrSet.add(ak);
      }
    }

    // 2. Calcul des 7 Attributs (.baseCalculee, .total et infobulle détaillée)
    for (const k of BASE_ATTRIBUT_KEYS) {
      const a = sys.attributs[k];
      const baseInit = Number(a.value || 0);
      a.baseCalculee = Math.max(0, baseInit + modAttr[k]);
      a.total = Math.max(a.baseCalculee, a.baseCalculee + Number(a.ajouts || 0) + Number(a.mod || 0));
      a.effectiveFortune = Boolean(a.fortune || fortAttrSet.has(k));
      a.effectiveAdversite = Boolean(a.adversite || advAttrSet.has(k));
      const lines = [`Base initiale : ${baseInit}`, ...attrSources[k]];
      if (a.ajouts) lines.push(`+${a.ajouts} Points ajoutés`);
      if (a.mod) lines.push(`${fmtSign(a.mod)} Modificateur libre`);
      if (fortAttrSources[k]?.length) lines.push(`▲ Fortune : ${fortAttrSources[k].join(", ")}`);
      if (advAttrSources[k]?.length) lines.push(`▼ Adversité : ${advAttrSources[k].join(", ")}`);
      lines.push(`<strong>Total : ${a.total}</strong>`);
      a.tooltip = lines.join("<br>");
    }
    const fort = sys.attributs.fortune;
    const fortInit = Number(fort.max || 0);
    fort.baseCalculee = Math.max(0, fortInit + modAttr.fortune);
    fort.total = Math.max(fort.baseCalculee, fort.baseCalculee + Number(fort.ajouts || 0) + Number(fort.mod || 0));
    {
      const lines = [`Base initiale : ${fortInit}`, ...attrSources.fortune];
      if (fort.ajouts) lines.push(`+${fort.ajouts} Points ajoutés`);
      if (fort.mod) lines.push(`${fmtSign(fort.mod)} Modificateur libre`);
      lines.push(`<strong>Total : ${fort.total}</strong>`);
      fort.tooltip = lines.join("<br>");
    }

    const CAR = sys.attributs.caractere.total;
    const DIS = sys.attributs.discernement.total;
    const MAI = sys.attributs.maitrise.total;
    const PRE = sys.attributs.prestance.total;
    const ROB = sys.attributs.robustesse.total;
    const VIG = sys.attributs.vigueur.total;
    const FOR = fort.total;

    // 3. Capacités Passives (7)
    const getCap = (name) => {
      const c = capacites.find(i => normalizeText(i.name) === normalizeText(name));
      return Number(c?.system?.valeur || 0);
    };
    const capEspritCritique = getCap("Esprit critique");
    const capArmureLegere = getCap("Armure légère");
    const capArmureLourde = getCap("Armure lourde");
    const capEndurance = getCap("Endurance");
    const capMusculation = sys.profil.estAutomo ? 0 : getCap("Musculation");
    const capReflexes = getCap("Réflexes");

    derived.bonusDegatsMelee = capMusculation;
    derived.bonusChargeEffort = ceilDiv(capMusculation, 2);
    derived.apneeMinutes = ROB + capEndurance;

    // 4. Armures & Accessoires équipés
    let bonusResPhysEquip = 0;
    let modRapiditeEquip = 0;
    let modCarrureEquip = 0;
    let hasArmureLegere = false;
    let hasArmureLourde = false;
    let doubleInventaire = false;
    let bonusCasesInventaire = 0;

    for (const arm of armuresEquipees) {
      const varCfg = getVarianteArmure(arm.system.variante);
      if (arm.system.categorie === "legere") hasArmureLegere = true;
      if (arm.system.categorie === "lourde") hasArmureLourde = true;

      // Si armure endommagée, perd son CP mais les Capacités d'armure restent actives !
      if (!arm.system.endommage) {
        const baseCp = Number(arm.system.cp || 0);
        const amel = Number(arm.system.amelioration || 0);
        const varCp = Number(varCfg.cpMod || 0);
        let cp = Math.max(0, baseCp + amel + varCp);
        const details = [];
        if (amel) details.push(`+${amel} amél.`);
        if (varCp) details.push(`${fmtSign(varCp)} ${varCfg.label}`);
        if (derived.hasStyleUnique && !arm.system.styleUnique) {
          cp = ceilDiv(cp, 2);
          details.push("÷2 hors Style unique");
        }
        if (cp) {
          bonusResPhysEquip += cp;
          secSources.resPhys.push(`+${cp} ${arm.name} (Armure${details.length ? ` · ${details.join(", ")}` : ""})`);
        } else if (details.length) {
          secSources.resPhys.push(`0 ${arm.name} (Armure · ${details.join(", ")})`);
        }
      } else {
        secSources.resPhys.push(`0 ${arm.name} (Endommagée)`);
      }

      let modRap = Number(arm.system.modRapidite || 0);
      if (varCfg.rapiditeMod && modRap < 0) modRap = Math.min(0, modRap - varCfg.rapiditeMod); // Primus réduit le malus de 1
      if (modRap) {
        modRapiditeEquip += modRap;
        secSources.rapidite.push(`${fmtSign(modRap)} ${arm.name} (Armure)`);
      }

      let modCar = Number(arm.system.modCarrure || 0);
      if (varCfg.carrureMod && modCar > 0) modCar = Math.max(0, modCar + varCfg.carrureMod);
      if (modCar) {
        modCarrureEquip += modCar;
        secSources.carrure.push(`${fmtSign(modCar)} ${arm.name} (Armure)`);
      }
    }

    if (hasArmureLegere && capArmureLegere) {
      bonusResPhysEquip += capArmureLegere;
      secSources.resPhys.push(`+${capArmureLegere} Armure légère (Capacité)`);
    }
    if (hasArmureLourde && capArmureLourde) {
      bonusResPhysEquip += capArmureLourde;
      secSources.resPhys.push(`+${capArmureLourde} Armure lourde (Capacité)`);
    }

    for (const acc of accessoiresEquipes) {
      if (!acc.system.endommage) {
        const accCp = Number(acc.system.cp || 0);
        if (accCp) {
          bonusResPhysEquip += accCp;
          secSources.resPhys.push(`+${accCp} ${acc.name} (Accessoire)`);
        }
        if (acc.system.doubleInventaire) doubleInventaire = true;
        bonusCasesInventaire += Number(acc.system.casesBonusInventaire || 0);
      }
      const accRap = Number(acc.system.modRapidite || 0);
      if (accRap) {
        modRapiditeEquip += accRap;
        secSources.rapidite.push(`${fmtSign(accRap)} ${acc.name} (Accessoire)`);
      }
      const accCar = Number(acc.system.modCarrure || 0);
      if (accCar) {
        modCarrureEquip += accCar;
        secSources.carrure.push(`${fmtSign(accCar)} ${acc.name} (Accessoire)`);
      }
    }

    for (const act of activables) {
      if (act.system.equipe) {
        const actCar = Number(act.system.modCarrure || 0);
        if (actCar) {
          modCarrureEquip += actCar;
          secSources.carrure.push(`${fmtSign(actCar)} ${act.name} (Activable)`);
        }
      }
    }

    // 5. Blessures actives
    const bl = sys.sante?.blessures || {};
    const anyJambe = (bl.jambeGauche > 0 || bl.jambeDroite > 0 || bl.thorax > 0);
    derived.hasAnyBlessure = Object.values(bl).some(v => Number(v) > 0);

    // 6. Calcul des 9 Caractéristiques Secondaires (Formules officielles La Bannière de la Liberté)
    const sec = sys.secondaires;

    // Carrure = (ROB + PRE) × 2
    sec.carrure.value = Math.max(0, (ROB + PRE) * 2 + modSec.carrure + modCarrureEquip + Number(sec.carrure.mod || 0));

    // Rapidité = (MAÎ + VIG) × 2 (min 1 ; ÷2 si blessure jambe/thorax)
    let rap = (MAI + VIG) * 2 + modSec.rapidite + modRapiditeEquip + Number(sec.rapidite.mod || 0);
    if (anyJambe) rap = ceilDiv(rap, 2);
    sec.rapidite.value = Math.max(1, rap);
    sec.rapidite.initiative = sec.rapidite.value + 0.1; // PJ gagne les égalités face aux PNJ

    // Résistance Physique = (ROB + VIG) × 2 + Armures/Accessoires/Traits (Esquive séparée !)
    let resPhys = (ROB + VIG) * 2 + modSec.resPhys + bonusResPhysEquip + Number(sec.resPhys.mod || 0);
    if (sys.sante?.maladies?.fragiliteOsseuse && sys.sante.maladies.fragiliteOsseuse !== "aucune") {
      resPhys = ceilDiv(resPhys, 2);
    }
    if (sys.sante?.defenseTotale || derived.prudenceExcessive) resPhys *= 2;
    sec.resPhys.value = Math.max(0, resPhys);

    // Bonus d'Esquive = ceil((DIS + MAÎ) / 4) + ceil(Réflexes / 2)
    sec.esquive.value = Math.max(0, ceilDiv(DIS + MAI, 4) + ceilDiv(capReflexes, 2) + modSec.esquive + Number(sec.esquive.mod || 0));

    // Résistance Mentale = (CAR + PRE) × 2 + Esprit critique
    let resMent = (CAR + PRE) * 2 + capEspritCritique + modSec.resMent + Number(sec.resMent.mod || 0);
    if (derived.prudenceExcessive) resMent *= 2;
    sec.resMent.value = Math.max(0, resMent);

    // Aplomb = (CAR + DIS) × 2
    sec.aplomb.value = Math.max(0, (CAR + DIS) * 2 + modSec.aplomb + Number(sec.aplomb.mod || 0));

    // Seuil de Blessure = (ROB + VIG) + Endurance
    let sb = (ROB + VIG) + capEndurance + modSec.sb + Number(sec.sb.mod || 0);
    if (derived.age) sb = ceilDiv(sb, 2);
    if (sys.sante?.maladies?.fragiliteOsseuse && sys.sante.maladies.fragiliteOsseuse !== "aucune") {
      sb = ceilDiv(sb, 2);
    }
    sec.sb.value = Math.max(1, sb);

    // PV max = min(20, (ROB + VIG) × 3 + Endurance + mods) - malus Radiations
    const radMalus = Number(sys.sante?.radiations?.malusPvMax || 0);
    const pvBrut = Math.min(
      CREATION_BUDGETS.pvMaxPJ,
      (ROB + VIG) * 3 + capEndurance + modSec.pv + Number(sec.pv.mod || 0)
    );
    sec.pv.max = Math.max(0, pvBrut - radMalus);

    // RDC max = min(8, (VIG + FOR) + mods) (ou 8 fixe si Increvable)
    sec.rdc.max = derived.increvable
      ? CREATION_BUDGETS.rdcMaxPJ
      : Math.max(0, Math.min(CREATION_BUDGETS.rdcMaxPJ, (VIG + FOR) + modSec.rdc + Number(sec.rdc.mod || 0)));

    // Déplacements (Sprint & Saut selon Gravité)
    const grav = GRAVITE_MODES[sys.gravite] || GRAVITE_MODES["1g"];
    const baseSprint = derived.athletique ? sec.rapidite.value * 3 : sec.rapidite.value * 2;
    const baseSaut = derived.athletique ? sec.rapidite.value + 2 : Math.max(1, sec.rapidite.value - sec.carrure.value);
    derived.canSprint = grav.canSprint;
    derived.canJump = grav.canJump;
    derived.sprint = grav.canSprint ? ceilMult(baseSprint, grav.sprintFactor) : 0;
    derived.saut = grav.canJump ? Math.max(1, ceilMult(baseSaut, grav.sautFactor)) : 0;

    // 7. Cases d'inventaire (1 objet non équipé = 1 case ; munitions empilées par 5/case)
    let baseInvMax = derived.sciatique ? 1 : 6;
    if (doubleInventaire) baseInvMax *= 2;
    baseInvMax += bonusCasesInventaire + Number(sec.inventaire.mod || 0);
    if (derived.sciatique) baseInvMax = Math.min(2, baseInvMax);
    sec.inventaire.max = Math.max(1, baseInvMax);

    let usedCases = 0;
    const nonEquippedPhysical = items.filter(i =>
      ["arme", "armure", "accessoire", "activable", "consommable", "materiel", "munition"].includes(i.type) && !i.system.equipe
    );
    let totalMunitions = 0;
    for (const it of nonEquippedPhysical) {
      if (it.type === "munition") {
        totalMunitions += Number(it.system.quantite || 0);
      } else {
        const q = Number(it.system.quantite || 1);
        const c = Number(it.system.cases ?? 1);
        usedCases += q * c;
      }
    }
    if (totalMunitions > 0) usedCases += ceilDiv(totalMunitions, 5);
    sec.inventaire.value = usedCases;
    derived.inventaireSurcharge = usedCases > sec.inventaire.max;

    // Infobulles détaillées pour les 9 Caractéristiques Secondaires (PJ)
    const fragilite = Boolean(sys.sante?.maladies?.fragiliteOsseuse && sys.sante.maladies.fragiliteOsseuse !== "aucune");
    const buildTip = (title, lines, totalStr) => [`<strong>${title}</strong>`, ...lines, `<strong>= ${totalStr}</strong>`].join("<br>");

    derived.tooltips = {
      pv: buildTip("Points de Vie max", [
        `(ROB ${ROB} + VIG ${VIG}) × 3 = ${(ROB + VIG) * 3}`,
        ...(capEndurance ? [`+${capEndurance} Endurance (Capacité)`] : []),
        ...secSources.pv,
        ...(sec.pv.mod ? [`${fmtSign(sec.pv.mod)} Modificateur libre`] : []),
        `Plafond PJ : ${CREATION_BUDGETS.pvMaxPJ}`,
        ...(radMalus ? [`-${radMalus} Radiations`] : [])
      ], `${sec.pv.max} PV`),

      rdc: buildTip("Réserve de Dernière Chance max", [
        derived.increvable
          ? `Increvable (Trait) : fixé à ${CREATION_BUDGETS.rdcMaxPJ}`
          : `VIG ${VIG} + FOR ${FOR} = ${VIG + FOR}`,
        ...(!derived.increvable ? secSources.rdc : []),
        ...(sec.rdc.mod && !derived.increvable ? [`${fmtSign(sec.rdc.mod)} Modificateur libre`] : []),
        `Plafond PJ : ${CREATION_BUDGETS.rdcMaxPJ}`
      ], `${sec.rdc.max} RDC`),

      resPhys: buildTip("Résistance Physique & Esquive", [
        `(ROB ${ROB} + VIG ${VIG}) × 2 = ${(ROB + VIG) * 2}`,
        ...secSources.resPhys,
        ...(sec.resPhys.mod ? [`${fmtSign(sec.resPhys.mod)} Modificateur libre`] : []),
        ...(fragilite ? ["÷2 Fragilité osseuse"] : []),
        ...(sys.sante?.defenseTotale ? ["×2 Défense totale"] : []),
        ...(derived.prudenceExcessive ? ["×2 Prudence excessive"] : []),
        `<em>Esquive (+${sec.esquive.value}) : ⌈(DIS ${DIS} + MAÎ ${MAI}) / 4⌉ = ${ceilDiv(DIS + MAI, 4)}${capReflexes ? ` + ⌈Réflexes ${capReflexes} / 2⌉ (+${ceilDiv(capReflexes, 2)})` : ""}${secSources.esquive.length ? ` · ${secSources.esquive.join(", ")}` : ""}</em>`
      ], `${sec.resPhys.value} (+${sec.esquive.value} Esquive)`),

      resMent: buildTip("Résistance Mentale", [
        `(CAR ${CAR} + PRE ${PRE}) × 2 = ${(CAR + PRE) * 2}`,
        ...(capEspritCritique ? [`+${capEspritCritique} Esprit critique (Capacité)`] : []),
        ...secSources.resMent,
        ...(sec.resMent.mod ? [`${fmtSign(sec.resMent.mod)} Modificateur libre`] : []),
        ...(derived.prudenceExcessive ? ["×2 Prudence excessive"] : [])
      ], sec.resMent.value),

      aplomb: buildTip("Aplomb", [
        `(CAR ${CAR} + DIS ${DIS}) × 2 = ${(CAR + DIS) * 2}`,
        ...secSources.aplomb,
        ...(sec.aplomb.mod ? [`${fmtSign(sec.aplomb.mod)} Modificateur libre`] : [])
      ], sec.aplomb.value),

      sb: buildTip("Seuil de Blessure", [
        `ROB ${ROB} + VIG ${VIG} = ${ROB + VIG}`,
        ...(capEndurance ? [`+${capEndurance} Endurance (Capacité)`] : []),
        ...secSources.sb,
        ...(sec.sb.mod ? [`${fmtSign(sec.sb.mod)} Modificateur libre`] : []),
        ...(derived.age ? ["÷2 Âgé (Trait)"] : []),
        ...(fragilite ? ["÷2 Fragilité osseuse"] : [])
      ], sec.sb.value),

      carrure: buildTip("Carrure", [
        `(ROB ${ROB} + PRE ${PRE}) × 2 = ${(ROB + PRE) * 2}`,
        ...secSources.carrure,
        ...(sec.carrure.mod ? [`${fmtSign(sec.carrure.mod)} Modificateur libre`] : [])
      ], sec.carrure.value),

      rapidite: buildTip("Rapidité, Sprint & Saut", [
        `(MAÎ ${MAI} + VIG ${VIG}) × 2 = ${(MAI + VIG) * 2}`,
        ...secSources.rapidite,
        ...(sec.rapidite.mod ? [`${fmtSign(sec.rapidite.mod)} Modificateur libre`] : []),
        ...(anyJambe ? ["÷2 Blessure jambe/thorax"] : []),
        `Gravité : ${grav.label}`,
        `Sprint : ${derived.canSprint ? `${derived.sprint} m${derived.athletique ? " (Athlétique ×3)" : ""}` : "Impossible"}`,
        `Saut : ${derived.canJump ? `${derived.saut} m${derived.athletique ? " (Athlétique Rap+2)" : " (Rap - Car)"}` : "Impossible"}`
      ], `${sec.rapidite.value} m`)
    };

    derived.fortuneCapacites = Array.from(fortCapSet);
    derived.adversiteCapacites = Array.from(advCapSet);

    sys.derived = derived;
  }

  /* =========================================================================
   * DÉRIVATIONS : PNJ
   * ========================================================================= */
  _preparePNJData() {
    const sys = this.system;
    sys.derived = {
      initiative: Number(sys.secondaires?.rapidite || 8),
      resPhysEffective: sys.sante?.defenseTotale
        ? Number(sys.secondaires?.resPhys || 10) * 2
        : Number(sys.secondaires?.resPhys || 10)
    };
  }

  /* =========================================================================
   * DÉRIVATIONS : VAISSEAU / VÉHICULE
   * ========================================================================= */
  _prepareVaisseauData() {
    const sys = this.system;
    const stats = sys.stats;
    const combat = sys.combat;
    const items = this.items;

    const moteurs = items.filter(i => i.type === "moteur" && i.system.installe);
    const propulseurs = moteurs.filter(i => i.system.sousType !== "gist");
    const propulseursActifs = propulseurs.filter(i => i.system.etat !== "hs");
    const gists = moteurs.filter(i => i.system.sousType === "gist");
    const modulesArmement = items.filter(i => i.type === "moduleArmement" && i.system.installe);
    const modulesUtilitaires = items.filter(i => i.type === "moduleUtilitaire" && i.system.installe);
    const logiciels = items.filter(i => i.type === "logicielOrdinav" && i.system.actif);
    const cargaisons = items.filter(i => i.type === "cargaison");
    const nonInstalles = items.filter(i => ["moteur", "moduleArmement", "moduleUtilitaire"].includes(i.type) && !i.system.installe);

    // Vérification incompatibilité Hélium 3 / Antimatière
    const hasHe3 = propulseurs.some(m => m.system.tech === "helium3");
    const hasAnti = propulseurs.some(m => m.system.tech === "antimatiere");

    // Utilitaires & Logiciels actifs
    const ordHS = Number(stats.ordinav.horsServiceTours || 0) > 0;
    const hasUtil = (cle) => {
      const phys = modulesUtilitaires.some(m => m.system.etat !== "detruit" && normalizeText(m.system.cleMecanique || m.name).includes(cle));
      const soft = !ordHS && logiciels.some(l => l.system.sousType === "logiciel" && normalizeText(l.system.cleMecanique || l.name).includes(cle));
      return phys || soft;
    };

    const countDecom =
      modulesUtilitaires.filter(m => m.system.etat !== "detruit" && normalizeText(m.system.cleMecanique || m.name).includes("decom")).length +
      (ordHS ? 0 : logiciels.filter(l => l.system.sousType === "logiciel" && normalizeText(l.system.cleMecanique || l.name).includes("decom")).length);

    // 1. Ordinav : base + Surcadencement(+1) + Optimisation + SE - nb Logiciels
    const baseOrd = Number(stats.ordinav.base || 0) + (stats.ordinav.surcadence ? 1 : 0);
    const optMax = ceilMult(baseOrd, 1.5) - baseOrd;
    const optEffectif = Math.min(Math.max(0, Number(stats.ordinav.optimisation || 0)), Math.max(0, optMax));

    let modOrdSE = 0;
    let modBrouilSE = 0;
    let ilosFortuneAttaque = false;
    let nbLogiciels = 0;
    for (const log of logiciels) {
      if (log.system.sousType === "se") {
        modOrdSE += Number(log.system.modOrdinav || 0);
        modBrouilSE += Number(log.system.modBrouillage || 0);
        if (log.system.fortuneAttaqueOrdinav || normalizeText(log.system.cleMecanique || log.name) === "ilos") {
          ilosFortuneAttaque = true;
        }
      } else {
        nbLogiciels += 1;
      }
    }
    stats.ordinav.total = Math.max(0, baseOrd + optEffectif + modOrdSE - nbLogiciels + Number(stats.ordinav.mod || 0));

    // 2. Brouillage = Ordinav × 3 + 3/DECOM + SE (×2 Camoufleur, ÷2 si Ordinav HS)
    let brouil = stats.ordinav.total * 3 + countDecom * 3 + modBrouilSE + Number(stats.brouillage.mod || 0);
    if (combat.camoufleurActif && hasUtil("camoufleur")) brouil *= 2;
    if (ordHS) brouil = ceilDiv(brouil, 2);
    stats.brouillage.total = Math.max(0, brouil);

    // 3. Rapidité, Bouclier & Seuil d'Avarie depuis les Moteurs opérationnels + Variantes
    let sumRap = 0;
    let sumBouclier = 0;
    let modSeuilMoteurs = 0;
    let modeSecours = "normal";

    if (propulseursActifs.length > 0) {
      for (const m of propulseursActifs) {
        const vm = getVarianteMoteur(m.system.variante);
        sumRap += Math.max(0, Number(m.system.rapidite || 0) + Number(vm.rapiditeMod || 0));
        sumBouclier += Math.max(0, Number(m.system.bouclier || 0) + Number(vm.bouclierMod || 0));
        modSeuilMoteurs += Number(vm.seuilAvarieMod || 0);
      }
    } else if (hasUtil("generateur")) {
      modeSecours = "generateur";
      sumRap = 5;
      sumBouclier = 2;
    } else if (sys.categorie === "navire") {
      modeSecours = "voiles";
      const zoneMap = { interne: 3, externe: 2, auDela: 1 };
      sumRap = zoneMap[stats.rapidite.zoneSolaire] ?? 3;
      sumBouclier = 0;
    }

    if (combat.moteursPousses) sumRap += 4;
    stats.rapidite.total = Math.max(0, sumRap + Number(stats.rapidite.mod || 0));

    let bouclier = sumBouclier + Number(stats.bouclier.mod || 0);
    if (combat.boucliersOptimises) bouclier += 4;
    if (combat.amplificateurActif && hasUtil("amplificateur")) bouclier *= 2;
    if (combat.boucliersPirates) bouclier = 0;
    stats.bouclier.total = Math.max(0, bouclier);

    // 4. Maniabilité (plus bas = mieux ; -4 si Pilotage assisté)
    let man = Number(stats.maniabilite.base || 12) + Number(stats.maniabilite.mod || 0);
    if (hasUtil("pilotage")) man -= 4;
    stats.maniabilite.total = Math.max(1, man);

    // 5. Résistance (+ ceil(Réflexes pilote / 2), +4 Position/Manœuvre défensive, ÷2 Brèche coque)
    let bonusPilote = 0;
    if (sys.equipage?.type === "pj" && sys.equipage?.postes?.timonerie) {
      const pilote = game.actors?.get(sys.equipage.postes.timonerie);
      if (pilote?.type === "personnage") {
        const capRef = pilote.items.find(i => i.type === "capacite" && normalizeText(i.name) === "reflexes");
        bonusPilote = ceilDiv(capRef?.system?.valeur || 0, 2);
      }
    }
    let res = Number(stats.resistance.base || 14) + bonusPilote + Number(stats.resistance.mod || 0);
    if (combat.positionDefensive) res += 4;
    if (Number(combat.brechesCoque || 0) >= 1) res = ceilDiv(res, 2);
    stats.resistance.total = Math.max(0, res);

    // 6. Seuil d'Avarie (+ variantes moteurs, ÷2 si Brèche coque)
    let seuil = Number(stats.seuilAvarie.base || 10) + modSeuilMoteurs + Number(stats.seuilAvarie.mod || 0);
    if (Number(combat.brechesCoque || 0) >= 1) seuil = ceilDiv(seuil, 2);
    stats.seuilAvarie.total = Math.max(1, seuil);

    // 7. Cale utilisée
    let caleUsed = Number(sys.hangarsAmenages || 0) * 1000 + nonInstalles.length * 500;
    for (const c of cargaisons) {
      caleUsed += Number(c.system.espaceUnitaire || 1) * Number(c.system.quantite || 0);
    }

    // Infobulles détaillées des 7 caractéristiques Vaisseau
    const vTip = (title, lines, total) => [`<strong>${title}</strong>`, ...lines, `<strong>= ${total}</strong>`].join("<br>");
    const shipTooltips = {
      maniabilite: vTip("Maniabilité (DD Pilotage)", [
        `Base châssis : ${stats.maniabilite.base}`,
        ...(hasUtil("pilotage") ? ["-4 Pilotage assisté"] : []),
        ...(stats.maniabilite.mod ? [`${stats.maniabilite.mod >= 0 ? "+" : ""}${stats.maniabilite.mod} Mod. libre`] : [])
      ], stats.maniabilite.total),

      resistance: vTip("Résistance", [
        `Base châssis : ${stats.resistance.base}`,
        ...(bonusPilote ? [`+${bonusPilote} Réflexes du pilote`] : []),
        ...(combat.positionDefensive ? ["+4 Position / Manœuvre défensive"] : []),
        ...(stats.resistance.mod ? [`${stats.resistance.mod >= 0 ? "+" : ""}${stats.resistance.mod} Mod. libre`] : []),
        ...(Number(combat.brechesCoque || 0) >= 1 ? ["÷2 Brèche dans la coque"] : [])
      ], stats.resistance.total),

      bouclier: vTip("Bouclier (Bulle rosadienne)", [
        ...(modeSecours === "normal"
          ? propulseursActifs.map(m => {
              const vm = getVarianteMoteur(m.system.variante);
              const val = Math.max(0, Number(m.system.bouclier || 0) + Number(vm.bouclierMod || 0));
              return `+${val} ${m.name}${vm.key ? ` (${vm.label})` : ""}`;
            })
          : (modeSecours === "generateur" ? ["+2 Générateur de secours"] : ["0 Voiles solaires"])),
        ...(combat.boucliersOptimises ? ["+4 Boucliers optimisés"] : []),
        ...(combat.amplificateurActif && hasUtil("amplificateur") ? ["×2 Amplificateur rosadien"] : []),
        ...(combat.boucliersPirates ? ["0 Boucliers piratés !"] : []),
        ...(stats.bouclier.mod ? [`${stats.bouclier.mod >= 0 ? "+" : ""}${stats.bouclier.mod} Mod. libre`] : [])
      ], `+${stats.bouclier.total}`),

      seuilAvarie: vTip("Seuil d'Avarie", [
        `Base châssis : ${stats.seuilAvarie.base}`,
        ...(modSeuilMoteurs ? [`${modSeuilMoteurs >= 0 ? "+" : ""}${modSeuilMoteurs} Variantes moteurs`] : []),
        ...(stats.seuilAvarie.mod ? [`${stats.seuilAvarie.mod >= 0 ? "+" : ""}${stats.seuilAvarie.mod} Mod. libre`] : []),
        ...(Number(combat.brechesCoque || 0) >= 1 ? ["÷2 Brèche dans la coque"] : [])
      ], stats.seuilAvarie.total),

      ordinav: vTip("Ordinav", [
        `Base : ${stats.ordinav.base}`,
        ...(stats.ordinav.surcadence ? ["+1 Surcadencé"] : []),
        ...(optEffectif ? [`+${optEffectif} Optimisation (max +${optMax})`] : []),
        ...(modOrdSE ? [`${modOrdSE >= 0 ? "+" : ""}${modOrdSE} Système d'exploitation`] : []),
        ...(nbLogiciels ? [`-${nbLogiciels} Modules logiciels`] : []),
        ...(ordHS ? [`⚠ Hors service (${stats.ordinav.horsServiceTours} tours)`] : [])
      ], stats.ordinav.total),

      brouillage: vTip("Brouillage", [
        `Ordinav (${stats.ordinav.total}) × 3 = ${stats.ordinav.total * 3}`,
        ...(countDecom ? [`+${countDecom * 3} Antenne(s) DECOM (${countDecom})`] : []),
        ...(modBrouilSE ? [`${modBrouilSE >= 0 ? "+" : ""}${modBrouilSE} Système d'exploitation`] : []),
        ...(combat.camoufleurActif && hasUtil("camoufleur") ? ["×2 Camoufleur actif"] : []),
        ...(ordHS ? ["÷2 Ordinav hors service"] : [])
      ], stats.brouillage.total),

      rapidite: vTip("Rapidité (total)", [
        ...(modeSecours === "normal"
          ? propulseursActifs.map(m => {
              const vm = getVarianteMoteur(m.system.variante);
              const val = Math.max(0, Number(m.system.rapidite || 0) + Number(vm.rapiditeMod || 0));
              return `+${val} ${m.name}${vm.key ? ` (${vm.label})` : ""}`;
            })
          : (modeSecours === "generateur" ? ["+5 Générateur de secours"] : [`+${sumRap} Voiles solaires (${stats.rapidite.zoneSolaire})`])),
        ...(combat.moteursPousses ? ["+4 Moteurs poussés"] : []),
        ...(stats.rapidite.mod ? [`${stats.rapidite.mod >= 0 ? "+" : ""}${stats.rapidite.mod} Mod. libre`] : [])
      ], stats.rapidite.total)
    };

    sys.derived = {
      initiative: stats.rapidite.total,
      modeSecours,
      ordHS,
      optMax,
      ilosFortuneAttaque,
      bonusPilote,
      modulesUsed: modulesArmement.length + modulesUtilitaires.length,
      enginesUsed: moteurs.length,
      incompatibiliteMoteurs: hasHe3 && hasAnti,
      caleUsed,
      caleSurcharge: sys.caleMax > 0 && caleUsed > sys.caleMax,
      hasGist: gists.length > 0,
      immobilise: propulseurs.length > 0 && propulseursActifs.length === 0 && modeSecours === "normal",
      tooltips: shipTooltips
    };
  }

  /* =========================================================================
   * ACTIONS & JETS DE DÉS (API PUBLIQUE DE L'ACTEUR)
   * ========================================================================= */

  async rollAttribut(attrKey) {
    if (this.type === "pnj") {
      const score = Number(this.system.attributsScore || 2);
      const res = await promptActionRollDialog({
        title: `Jet d'Attribut — ${this.name}`,
        subtitle: `PNJ : 1d6 + ${score}`,
        score,
        dieFaces: 6,
        defaultDD: 10,
        fortuneDisponible: Number(this.system.fortune?.value || 0)
      });
      if (!res) return null;
      return executeMoteur3dRoll({
        actor: this,
        title: `Attribut (${this.name})`,
        dieFaces: 6,
        score,
        difficulty: res.dd,
        fortune: res.fortune,
        adversite: res.adversite,
        spendFortune: res.spendFortune,
        bonusFixe: res.bonusFixe,
        soutien: res.soutien,
        autoSuccess: res.autoSuccess
      });
    }

    const attr = this.system.attributs?.[attrKey];
    if (!attr) return null;
    const isFortune = attrKey === "fortune";
    const score = Number(attr.total || 0);

    const res = await promptActionRollDialog({
      title: isFortune ? `Jet de Fortune — ${this.name}` : `Attribut : ${attrKey} — ${this.name}`,
      subtitle: `1d6 + ${score}`,
      score,
      dieFaces: 6,
      defaultDD: isFortune ? 8 : 10,
      defaultFortune: Boolean(attr.effectiveFortune),
      defaultAdversite: Boolean(attr.effectiveAdversite || this.system.derived?.hasAnyBlessure),
      fortuneDisponible: Number(this.system.attributs.fortune.value || 0)
    });
    if (!res) return null;

    return executeMoteur3dRoll({
      actor: this,
      title: isFortune ? "Jet de Fortune" : `Attribut : ${attrKey.charAt(0).toUpperCase() + attrKey.slice(1)}`,
      dieFaces: 6,
      score,
      difficulty: res.dd,
      fortune: res.fortune,
      adversite: res.adversite,
      spendFortune: res.spendFortune,
      bonusFixe: res.bonusFixe,
      soutien: res.soutien,
      autoSuccess: res.autoSuccess
    });
  }

  hasCapacityFortune(capName) {
    const n = normalizeText(capName);
    return Boolean(this.system.derived?.fortuneCapacites?.includes(n));
  }

  hasCapacityAdversite(capName) {
    const n = normalizeText(capName);
    return Boolean(this.system.derived?.adversiteCapacites?.includes(n));
  }

  async rollCapacite(capItem) {
    const val = Number(capItem.system.valeur || 0);
    const attrKey = capItem.system.attributLie || "caractere";
    const attr = this.system.attributs?.[attrKey];
    const useCap = val > 0;
    const dieFaces = useCap ? 10 : 6;
    const baseScore = useCap ? val : Number(attr?.total || 0);

    // Bonus Musculation sur Charge / Effort
    const nName = normalizeText(capItem.name);
    const extraMuscu = (nName === "charge" || nName === "effort") ? Number(this.system.derived?.bonusChargeEffort || 0) : 0;
    const score = baseScore + extraMuscu;

    // Acrobatie : ▼ auto si armure lourde ou objets dans l'inventaire
    const hasHeavyOrInv = nName === "acrobatie" && (
      this.items.some(i => i.type === "armure" && i.system.equipe && i.system.categorie === "lourde") ||
      Number(this.system.secondaires?.inventaire?.value || 0) > 0
    );

    const res = await promptActionRollDialog({
      title: `Capacité : ${capItem.name}`,
      subtitle: `${useCap ? `1d10 + ${score}` : `Repli ${attrKey} : 1d6 + ${score}`}${extraMuscu ? ` (inclut +${extraMuscu} Musculation)` : ""}`,
      score,
      dieFaces,
      defaultDD: 10,
      defaultFortune: Boolean(capItem.system.fortune || this.hasCapacityFortune(capItem.name) || attr?.effectiveFortune),
      defaultAdversite: Boolean(capItem.system.adversite || this.hasCapacityAdversite(capItem.name) || attr?.effectiveAdversite || hasHeavyOrInv || this.system.derived?.hasAnyBlessure),
      fortuneDisponible: Number(this.system.attributs?.fortune?.value || 0)
    });
    if (!res) return null;

    return executeMoteur3dRoll({
      actor: this,
      title: capItem.name,
      subtitle: useCap ? `Capacité (${val})` : `Repli sur ${attrKey} (${baseScore})`,
      dieFaces,
      score,
      difficulty: res.dd,
      fortune: res.fortune,
      adversite: res.adversite,
      spendFortune: res.spendFortune,
      bonusFixe: res.bonusFixe,
      soutien: res.soutien,
      autoSuccess: res.autoSuccess,
      tags: extraMuscu ? [`Musculation +${extraMuscu}`] : []
    });
  }

  async rollPNJCapacite(index) {
    const cap = this.system.capacitesPNJ?.[index];
    if (!cap) return null;
    const score = Number(this.system.capacitesScore || 3) + Number(cap.bonus || 0);
    const res = await promptActionRollDialog({
      title: `${cap.nom} — ${this.name}`,
      subtitle: `PNJ : 1d10 + ${score}`,
      score,
      dieFaces: 10,
      defaultDD: 10,
      defaultFortune: Boolean(cap.fortune),
      defaultAdversite: Boolean(cap.adversite),
      fortuneDisponible: Number(this.system.fortune?.value || 0)
    });
    if (!res) return null;
    return executeMoteur3dRoll({
      actor: this,
      title: `${cap.nom} (${this.name})`,
      dieFaces: 10,
      score,
      difficulty: res.dd,
      fortune: res.fortune,
      adversite: res.adversite,
      spendFortune: res.spendFortune,
      bonusFixe: res.bonusFixe,
      soutien: res.soutien,
      autoSuccess: res.autoSuccess
    });
  }

  // Délégations Combat Sol
  rollArme(arme, opts) { return rollArmePersonnage(this, arme, opts); }
  rollMainsNues() { return rollMainsNues(this); }
  openBivouac() { return openBivouacDialog(this); }
  useConsommable(item) { return useConsommable(this, item); }
  useMateriel(item) { return useMateriel(this, item); }
  useActivable(item) { return useActivable(this, item); }
  rollChasseursDePrimes() { return rollChasseursDePrimes(this); }

  // Délégations Combat Spatial
  rollCommandement() { return rollCommandementNavire(this); }
  executeActionDeBord(key) { return executeActionDeBord(this, key); }
  executeManoeuvre(key) { return executeManoeuvreAstronef(this, key); }
  rollModuleArmement(modItem, opts) { return rollModuleArmement(this, modItem, opts); }
  rollTableAvaries() { return rollTableAvaries(this); }
  rollInterscission() { return rollInterscission(this); }
  resetTourVaisseau() { return resetTourVaisseau(this); }
}
