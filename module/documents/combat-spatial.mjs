import {
  ceilDiv,
  ceilMult,
  normalizeText,
  DEGRES_DISTANCE,
  MODULE_ARMEMENT_TYPES
} from "../config/constants.mjs";
import {
  ACTIONS_DE_BORD,
  MANOEUVRES_ASTRONEF,
  AVARIES_TABLE,
  EQUIPAGES_PNJ,
  EQUIPAGES_EXPERIENCE
} from "../config/rules-config.mjs";
import { executeMoteur3dRoll, promptActionRollDialog, postSimpleChatCard } from "./rolls.mjs";
import { combineDamageFormulas, getFirstTarget } from "./combat-sol.mjs";

const { DialogV2 } = foundry.applications.api;

/**
 * Résout l'exécutant d'une tâche sur un vaisseau (Officier PJ, Équipage PNJ ou Ordinav).
 */
export function resolveShipOperator(vaisseau, { poste = "capitaine", capacite = "Commandement", attribut = "caractere", mode = "auto" } = {}) {
  const eq = vaisseau.system.equipage || {};
  const ordVal = Number(vaisseau.system.stats?.ordinav?.total || 0);
  const ordHS = Number(vaisseau.system.stats?.ordinav?.horsServiceTours || 0) > 0;

  // Mode Ordinav explicite
  if (mode === "ordinav") {
    return {
      source: "ordinav",
      label: `Ordinav (${vaisseau.name})`,
      actor: vaisseau,
      dieFaces: 6,
      score: ordHS ? 0 : ordVal,
      fortune: Boolean(vaisseau.system.derived?.ilosFortuneAttaque && capacite === "Artillerie"),
      adversite: false,
      fortuneDisponible: 0,
      disabled: ordHS
    };
  }

  // Mode Équipage PNJ
  if (mode === "pnj" || eq.type === "pnj") {
    const faction = EQUIPAGES_PNJ[eq.factionPNJ] || EQUIPAGES_PNJ.contrebandiers;
    const exp = EQUIPAGES_EXPERIENCE[eq.experiencePNJ] || EQUIPAGES_EXPERIENCE.standard;
    const baseCap = Number(faction[capacite] ?? 3) + exp.bonus;
    return {
      source: "pnj",
      label: `Équipage ${faction.label} (${capacite})`,
      actor: vaisseau,
      dieFaces: 10,
      score: baseCap,
      fortune: false,
      adversite: false,
      fortuneDisponible: 0,
      disabled: false
    };
  }

  // Mode PJ assigné au poste
  const actorId = eq.postes?.[poste] || eq.postes?.capitaine || "";
  const pj = actorId ? game.actors.get(actorId) : null;
  if (pj && pj.type === "personnage") {
    const capItem = pj.items.find(i => i.type === "capacite" && normalizeText(i.name) === normalizeText(capacite));
    const capVal = Number(capItem?.system?.valeur || 0);
    const useCap = capVal > 0;
    const attr = pj.system.attributs?.[attribut];
    return {
      source: "pj",
      label: `${pj.name} (${useCap ? capacite : attribut})`,
      actor: pj,
      dieFaces: useCap ? 10 : 6,
      score: useCap ? capVal : Number(attr?.total || 0),
      hasCapacity: useCap,
      capacityVal: capVal,
      fortune: Boolean(capItem?.system?.fortune || pj.hasCapacityFortune?.(capacite) || attr?.effectiveFortune),
      adversite: Boolean(capItem?.system?.adversite || pj.hasCapacityAdversite?.(capacite) || attr?.effectiveAdversite),
      fortuneDisponible: Number(pj.system.attributs?.fortune?.value || 0),
      disabled: false
    };
  }

  // Repli sur Ordinav si aucun PJ n'est assigné
  return {
    source: "ordinav",
    label: `Ordinav (repli — aucun officier assigné)`,
    actor: vaisseau,
    dieFaces: 6,
    score: ordHS ? 0 : ordVal,
    fortune: false,
    adversite: false,
    fortuneDisponible: 0,
    disabled: ordHS
  };
}

/**
 * Jet de Commandement du Capitaine (Phase 1 — Navires) → calcule les Actions de Bord du tour.
 */
export async function rollCommandementNavire(vaisseau) {
  const op = resolveShipOperator(vaisseau, { poste: "capitaine", capacite: "Commandement", attribut: "caractere" });
  const res = await promptActionRollDialog({
    title: `Jet de Commandement — ${vaisseau.name}`,
    subtitle: `${op.label} · DD = Aplomb du commandant ennemi le plus élevé`,
    score: op.score,
    dieFaces: op.dieFaces,
    defaultDD: 10,
    defaultFortune: op.fortune,
    defaultAdversite: op.adversite,
    fortuneDisponible: op.fortuneDisponible
  });
  if (!res) return null;

  const outcome = await executeMoteur3dRoll({
    actor: op.actor,
    title: `Commandement — ${vaisseau.name}`,
    subtitle: op.label,
    dieFaces: op.dieFaces,
    score: op.score,
    difficulty: res.dd,
    fortune: res.fortune,
    adversite: res.adversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: ["Phase 1 : Navire"]
  });

  // Base d'actions = Commandement (ou 1 si le capitaine ne possède pas la Capacité)
  const baseActions = (op.source === "pj" && !op.hasCapacity) ? 1 : Math.max(1, op.score);
  let actions = 0;
  let note = "";

  switch (outcome.dr.key) {
    case "disastrous":
      actions = 0;
      note = "Échec Désastreux : aucune Action de Bord ce tour.";
      break;
    case "failure":
      actions = ceilDiv(baseActions, 2);
      note = "Échec : actions réduites de moitié et subissent ▼ (sauf Trait Discipliné).";
      break;
    case "partial":
      actions = ceilDiv(baseActions, 2);
      note = "Réussite Partielle : actions réduites de moitié.";
      break;
    case "standard":
    case "coupDuSort":
      actions = baseActions;
      break;
    case "major":
      actions = ceilMult(baseActions, 1.5);
      break;
    case "spectacular":
      actions = baseActions * 2;
      break;
  }

  // Si déplacement prévu = Fuir ou Poursuivre -> actions ÷ 2
  const dep = vaisseau.system.combat?.deplacementPrevu || "";
  if (dep === "fuir" || dep === "poursuivre") {
    actions = ceilDiv(actions, 2);
    note += ` (Déplacement « ${dep} » : actions ÷ 2.)`;
  }

  await vaisseau.update({
    "system.combat.actionsBordMax": actions,
    "system.combat.actionsBordRestantes": actions
  });

  await postSimpleChatCard(
    vaisseau,
    `Actions de Bord — ${vaisseau.name}`,
    `<p><strong>${actions} Action(s) de Bord</strong> disponibles pour ce tour.</p>${note ? `<p><em>${note}</em></p>` : ""}`
  );
  return { outcome, actions };
}

/**
 * Exécute une des 13 Actions de Bord (Phase 1 — Navires).
 */
export async function executeActionDeBord(vaisseau, actionKey) {
  const def = ACTIONS_DE_BORD.find(a => a.key === actionKey);
  if (!def) return null;

  // Action automatique (Ordre général)
  if (def.auto) {
    await decrementActionDeBord(vaisseau);
    await postSimpleChatCard(vaisseau, `Action de Bord : ${def.label}`, `<p>${def.effet}</p>`);
    return { auto: true };
  }

  const ordHS = Number(vaisseau.system.stats?.ordinav?.horsServiceTours || 0) > 0;
  const opOfficier = resolveShipOperator(vaisseau, { poste: def.poste, capacite: def.capacite, attribut: def.attribut });
  const opOrdinav = resolveShipOperator(vaisseau, { capacite: def.capacite, mode: "ordinav" });

  // DD par défaut intelligent selon l'action
  let defaultDD = 10;
  const target = getFirstTarget();
  const s = vaisseau.system.stats;
  if (actionKey === "optimiserBoucliers") defaultDD = Number(s.bouclier.total || 0) * 3;
  else if (actionKey === "positionDefensive" || actionKey === "positionOffensive") defaultDD = Number(s.maniabilite.total || 12);
  else if (actionKey === "pousserMoteurs") defaultDD = Number(s.rapidite.total || 10);
  else if (actionKey === "reinitialiserOrdinav") defaultDD = Number(s.ordinav.total || 4) * 2;
  else if ((actionKey === "analyser" || actionKey === "piraterBoucliers") && target?.type === "vaisseau") {
    defaultDD = Number(target.system.stats?.brouillage?.total || 12);
  }

  const extraFieldsHtml = `
    <div class="bdl-dialog-grid bdl-mt-sm">
      <label>Exécutant</label>
      <select name="execMode">
        <option value="officier">${opOfficier.label} (1d${opOfficier.dieFaces} + ${opOfficier.score})</option>
        ${!ordHS ? `<option value="ordinav">Ordinav (1d6 + ${opOrdinav.score})</option>` : `<option value="ordinav" disabled>Ordinav (Hors service)</option>`}
      </select>
    </div>
  `;

  const res = await promptActionRollDialog({
    title: `Action de Bord — ${def.label}`,
    subtitle: `${def.effet} (DD suggéré : ${def.ddHint})`,
    score: opOfficier.score,
    dieFaces: opOfficier.dieFaces,
    defaultDD,
    defaultFortune: opOfficier.fortune,
    defaultAdversite: opOfficier.adversite,
    fortuneDisponible: opOfficier.fortuneDisponible,
    extraFieldsHtml
  });
  if (!res) return null;

  const useOrd = res.raw.execMode === "ordinav" && !ordHS;
  const op = useOrd ? opOrdinav : opOfficier;

  await decrementActionDeBord(vaisseau);

  const outcome = await executeMoteur3dRoll({
    actor: op.actor,
    title: `Action de Bord : ${def.label}`,
    subtitle: `${vaisseau.name} · ${op.label}`,
    dieFaces: op.dieFaces,
    score: op.score,
    difficulty: res.dd,
    fortune: res.fortune,
    adversite: res.adversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: ["Action de Bord", def.capacite]
  });

  // Effets automatisés sur réussite Standard+
  if (outcome.dr.isSuccess && outcome.dr.key !== "partial") {
    if (actionKey === "optimiserBoucliers") await vaisseau.update({ "system.combat.boucliersOptimises": true });
    if (actionKey === "positionDefensive") await vaisseau.update({ "system.combat.positionDefensive": true });
    if (actionKey === "positionOffensive") await vaisseau.update({ "system.combat.positionOffensiveCharges": 2 });
    if (actionKey === "pousserMoteurs") await vaisseau.update({ "system.combat.moteursPousses": true });
    if (actionKey === "reinitialiserOrdinav") await vaisseau.update({ "system.stats.ordinav.horsServiceTours": 2 });
    if (actionKey === "piraterBoucliers" && target?.type === "vaisseau") {
      await target.update({ "system.combat.boucliersPirates": true });
    }
    if (actionKey === "interscissionUrgence") {
      await postSimpleChatCard(vaisseau, "Interscission d'urgence", `<p class="bdl-alert-warn">Saut aveugle de 0,1 UA réussi : un <strong>GIST subit automatiquement 1 Avarie</strong>.</p>`);
    }
    if (actionKey === "surcadencerModule") {
      const d6 = new Roll("1d6");
      await d6.evaluate();
      await d6.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: vaisseau }),
        content: `<div class="bdl-chat-card"><div class="bdl-card-header"><div class="bdl-card-title">Risque de surcadencement (1d6)</div></div><div class="bdl-card-body bdl-card-text">${d6.total === 1 ? `<p class="bdl-alert-danger"><strong>1 !</strong> Le module subit 1 Avarie.</p>` : `<p>Résultat ${d6.total} : le module tient le coup (+4 aux jets ce tour).</p>`}</div></div>`
      });
    }
  }

  return outcome;
}

async function decrementActionDeBord(vaisseau) {
  const rest = Number(vaisseau.system.combat?.actionsBordRestantes || 0);
  if (rest > 0) {
    await vaisseau.update({ "system.combat.actionsBordRestantes": rest - 1 });
  }
}

/**
 * Exécute une des 7 Manœuvres d'Astronef individuel (Phase 2).
 */
export async function executeManoeuvreAstronef(vaisseau, manoeuvreKey) {
  const def = MANOEUVRES_ASTRONEF.find(m => m.key === manoeuvreKey);
  if (!def) return null;

  if (def.auto) {
    await postSimpleChatCard(vaisseau, `Manœuvre : ${def.label}`, `<p>${def.effet}</p>`);
    return { auto: true };
  }

  const op = resolveShipOperator(vaisseau, { poste: "timonerie", capacite: def.capacite, attribut: def.attribut });
  const target = getFirstTarget();
  let defaultDD = Number(vaisseau.system.stats?.maniabilite?.total || 12);
  if (def.ddType === "rapidite") defaultDD = Number(vaisseau.system.stats?.rapidite?.total || 10);
  if (def.ddType === "rapiditeCible" && target?.type === "vaisseau") {
    defaultDD = Number(target.system.stats?.rapidite?.total || 10);
  }

  const res = await promptActionRollDialog({
    title: `Manœuvre — ${def.label}`,
    subtitle: `${op.label} · ${def.effet}`,
    score: op.score,
    dieFaces: op.dieFaces,
    defaultDD,
    defaultFortune: op.fortune,
    defaultAdversite: op.adversite,
    fortuneDisponible: op.fortuneDisponible
  });
  if (!res) return null;

  const outcome = await executeMoteur3dRoll({
    actor: op.actor,
    title: `Manœuvre : ${def.label}`,
    subtitle: `${vaisseau.name} · ${op.label}`,
    dieFaces: op.dieFaces,
    score: op.score,
    difficulty: res.dd,
    fortune: res.fortune,
    adversite: res.adversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: ["Phase 2 : Astronef"]
  });

  // Une nouvelle manœuvre annule la précédente (sauf Tirs liés)
  if (outcome.dr.isSuccess && outcome.dr.key !== "partial") {
    const updates = {
      "system.combat.manoeuvreActive": def.label,
      "system.combat.positionDefensive": false,
      "system.combat.moteursPousses": false,
      "system.combat.positionOffensiveCharges": 0,
      "system.combat.esquiveCharges": 0
    };
    if (manoeuvreKey === "esquiver") updates["system.combat.esquiveCharges"] = 2;
    if (manoeuvreKey === "defensive") updates["system.combat.positionDefensive"] = true;
    if (manoeuvreKey === "offensive") updates["system.combat.positionOffensiveCharges"] = 2;
    if (manoeuvreKey === "pousserMoteurs") updates["system.combat.moteursPousses"] = true;
    await vaisseau.update(updates);
  }

  return outcome;
}

/**
 * Tir d'un Module d'armement spatial (gère Degré de Distance, Ball./EM/FIHF/FLIP/Part., Armes liées, Munitions).
 */
export async function rollModuleArmement(vaisseau, moduleItem, { linkedModule = null } = {}) {
  if (moduleItem.system.etat === "detruit") {
    ui.notifications.error(`${moduleItem.name} est détruit !`);
    return null;
  }

  const typeArme = moduleItem.system.typeArme || "fihf";
  const typeDef = MODULE_ARMEMENT_TYPES[typeArme] || MODULE_ARMEMENT_TYPES.fihf;
  const target = getFirstTarget();
  const isNavireTireur = vaisseau.system.categorie === "navire";
  const targetCat = target?.type === "vaisseau" ? target.system.categorie : "navire";

  // Vérif munitions balistiques
  if (typeArme === "ball" && moduleItem.system.munitionsMax > 0 && moduleItem.system.munitions <= 0) {
    ui.notifications.warn(`${moduleItem.name} n'a plus de munitions balistiques !`);
    return null;
  }

  const opOfficier = resolveShipOperator(vaisseau, {
    poste: isNavireTireur ? "artillerie" : "timonerie",
    capacite: "Artillerie",
    attribut: "discernement"
  });
  const opOrdinav = resolveShipOperator(vaisseau, { capacite: "Artillerie", mode: "ordinav" });
  const ordHS = Number(vaisseau.system.stats?.ordinav?.horsServiceTours || 0) > 0;

  // Calcul DD cible selon type d'arme (Part. ignore boucliers, Ball. double boucliers)
  const computeTargetDD = () => {
    if (!target || target.type !== "vaisseau") return 14;
    const res = Number(target.system.stats?.resistance?.total || 10);
    const bouclier = target.system.combat?.boucliersPirates ? 0 : Number(target.system.stats?.bouclier?.total || 0);
    if (typeArme === "part") return res;
    if (typeArme === "ball") return res + bouclier * 2;
    return res + bouclier;
  };

  const portees = moduleItem.system.portees || {};
  const distOptions = ["contact", "courte", "moyenne", "longue"].map(k => {
    const mod = portees[k] || "normal";
    const badge = mod === "fortune" ? " (▲)" : (mod === "adversite" ? " (▼)" : (mod === "interdit" ? " [HORS PORTÉE]" : ""));
    return `<option value="${k}" ${mod === "interdit" ? "disabled" : ""}>${DEGRES_DISTANCE[k].label}${badge}</option>`;
  }).join("");

  const hasOffensiveCharge = Number(vaisseau.system.combat?.positionOffensiveCharges || 0) > 0;

  const extraFieldsHtml = `
    <div class="bdl-dialog-grid bdl-mt-sm">
      <label>Degré de Distance</label>
      <select name="distance">${distOptions}</select>
      <label>Type de cible</label>
      <select name="targetCat">
        <option value="navire" ${targetCat === "navire" ? "selected" : ""}>Navire</option>
        <option value="astronef" ${targetCat === "astronef" ? "selected" : ""}>Astronef individuel / Véhicule</option>
      </select>
      ${isNavireTireur ? `
        <label>Exécutant</label>
        <select name="execMode">
          <option value="officier">${opOfficier.label} (1d${opOfficier.dieFaces} + ${opOfficier.score})</option>
          ${!ordHS ? `<option value="ordinav">Ordinav (1d6 + ${opOrdinav.score})</option>` : `<option value="ordinav" disabled>Ordinav (HS)</option>`}
        </select>
      ` : ""}
    </div>
  `;

  const res = await promptActionRollDialog({
    title: linkedModule ? `Tirs liés — ${moduleItem.name} + ${linkedModule.name}` : `Tir spatial — ${moduleItem.name}`,
    subtitle: `${typeDef.label} · CD ${moduleItem.system.cd}`,
    score: opOfficier.score,
    dieFaces: opOfficier.dieFaces,
    defaultDD: computeTargetDD(),
    defaultFortune: Boolean(opOfficier.fortune || hasOffensiveCharge),
    defaultAdversite: Boolean(opOfficier.adversite || moduleItem.system.etat === "endommage"),
    fortuneDisponible: opOfficier.fortuneDisponible,
    extraFieldsHtml
  });
  if (!res) return null;

  const distKey = res.raw.distance || "moyenne";
  const chosenCat = res.raw.targetCat || targetCat;
  const distMod = portees[distKey] || "normal";

  let finalFortune = res.fortune;
  let finalAdversite = res.adversite;

  // Règles FIHF vs Navire et FLIP vs Astronef : toujours ▼ et pas de ▲ de portée
  if ((typeArme === "fihf" && chosenCat === "navire") || (typeArme === "flip" && chosenCat === "astronef")) {
    finalAdversite = true;
  } else {
    if (distMod === "fortune") finalFortune = true;
    if (distMod === "adversite") finalAdversite = true;
  }

  const useOrd = isNavireTireur && res.raw.execMode === "ordinav" && !ordHS;
  const op = useOrd ? opOrdinav : opOfficier;
  if (useOrd && opOrdinav.fortune) finalFortune = true;

  // Consomme 1 charge Position/Manœuvre offensive, 1 Action de bord (navire), 1 munition (balistique)
  if (hasOffensiveCharge) {
    await vaisseau.update({ "system.combat.positionOffensiveCharges": Math.max(0, Number(vaisseau.system.combat.positionOffensiveCharges) - 1) });
  }
  if (isNavireTireur) await decrementActionDeBord(vaisseau);
  if (typeArme === "ball" && moduleItem.system.munitionsMax > 0) {
    await moduleItem.update({ "system.munitions": Math.max(0, moduleItem.system.munitions - 1) });
  }

  const outcome = await executeMoteur3dRoll({
    actor: op.actor,
    title: linkedModule ? `Tirs liés : ${moduleItem.name} + ${linkedModule.name}` : `Tir : ${moduleItem.name}`,
    subtitle: `${vaisseau.name} (${DEGRES_DISTANCE[distKey]?.label || distKey})${target ? ` → ${target.name}` : ""}`,
    dieFaces: op.dieFaces,
    score: op.score,
    difficulty: res.dd,
    fortune: finalFortune,
    adversite: finalAdversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: [typeDef.short, DEGRES_DISTANCE[distKey]?.label]
  });

  if (outcome.dr.isSuccess) {
    // Cas Arme EM : 0 PS, Ordinav cible HS 2 tours & Brouillage ÷ 2 sur Standard+
    if (typeArme === "em") {
      if (outcome.dr.key !== "partial") {
        const emData = encodeURIComponent(JSON.stringify({ targetId: target?.id || "", degats: 0, isEM: true }));
        await postSimpleChatCard(
          vaisseau,
          `Impact Électromagnétique (${moduleItem.name})`,
          `<p>Ordinav cible <strong>hors service 2 tours</strong> et <strong>Brouillage ÷ 2</strong>.</p>
           <button type="button" class="bdl-chat-btn bdl-apply-ship-damage" data-payload="${emData}">
             <i class="fa-solid fa-bolt"></i> Appliquer l'effet EM${target ? ` sur ${target.name}` : ""}
           </button>`
        );
      }
      return outcome;
    }

    const cd = linkedModule ? combineDamageFormulas(moduleItem.system.cd, linkedModule.system.cd) : moduleItem.system.cd;
    const dmgRoll = new Roll(cd);
    await dmgRoll.evaluate();
    const totalDmg = ceilMult(dmgRoll.total, outcome.dr.multiplier);

    const payload = encodeURIComponent(JSON.stringify({
      targetId: target?.id || "",
      degats: totalDmg,
      isBallistique: typeArme === "ball",
      isEM: false
    }));

    await dmgRoll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: vaisseau }),
      content: `
        <div class="bdl-chat-card bdl-card-damage">
          <div class="bdl-card-header">
            <div class="bdl-card-title">Dégâts spatiaux — ${moduleItem.name}</div>
            <div class="bdl-card-subtitle">${cd} (brut ${dmgRoll.total}) × ${outcome.dr.multiplier}${typeArme === "ball" ? " · Balistique (Seuil d'Avarie ÷2)" : ""}</div>
          </div>
          <div class="bdl-card-body">
            <div class="bdl-result-row">
              <div class="bdl-total-box bdl-total-damage">
                <span class="bdl-total-label">STRUCTURE</span>
                <span class="bdl-total-value">${totalDmg}</span>
              </div>
            </div>
          </div>
          <div class="bdl-card-footer">
            <button type="button" class="bdl-chat-btn bdl-apply-ship-damage" data-payload="${payload}">
              <i class="fa-solid fa-explosion"></i> Appliquer ${totalDmg} PS${target ? ` à ${target.name}` : ""}
            </button>
          </div>
        </div>
      `
    });
  }

  return outcome;
}

/**
 * Applique des dégâts à un Vaisseau (PS → RDC, EM, Seuil d'Avarie & bouton Table d'Avaries 1d10).
 */
export async function applyDegatsVaisseau(targetVaisseau, degats, { isBallistique = false, isEM = false } = {}) {
  if (!targetVaisseau || targetVaisseau.type !== "vaisseau") {
    ui.notifications.warn("Sélectionnez un vaisseau cible pour appliquer les dégâts spatiaux.");
    return;
  }

  if (isEM) {
    await targetVaisseau.update({ "system.stats.ordinav.horsServiceTours": 2 });
    await postSimpleChatCard(targetVaisseau, `Ordinav HS — ${targetVaisseau.name}`, `<p class="bdl-alert-warn">Impulsion EM : <strong>Ordinav hors service 2 tours</strong> et <strong>Brouillage ÷ 2</strong>.</p>`);
    return;
  }

  const amount = Math.max(0, Number(degats || 0));
  const curPS = Number(targetVaisseau.system.secondaires.pv.value || 0);
  const curRDC = Number(targetVaisseau.system.secondaires.rdc.value || 0);
  let seuil = Number(targetVaisseau.system.stats.seuilAvarie.total || 10);
  if (isBallistique) seuil = ceilDiv(seuil, 2);

  let newPS = curPS - amount;
  let newRDC = curRDC;
  const updates = {};

  if (newPS < 0) {
    newRDC = Math.max(0, curRDC - Math.abs(newPS));
    newPS = 0;
  }
  updates["system.secondaires.pv.value"] = newPS;
  updates["system.secondaires.rdc.value"] = newRDC;
  if (newPS === 0) updates["system.combat.horsCombat"] = true;
  if (newRDC === 0) updates["system.combat.enPerdition"] = true;

  await targetVaisseau.update(updates);

  let extra = "";
  if (newRDC === 0) extra += `<p class="bdl-alert-danger"><strong>☠ VAISSEAU EN PERDITION !</strong> Évacuation d'urgence en capsules !</p>`;
  else if (newPS === 0) extra += `<p class="bdl-alert-warn"><strong>Vaisseau Hors de Combat</strong> (0 PS).</p>`;

  if (amount >= seuil) {
    extra += `
      <p class="bdl-alert-danger">Dégâts (${amount}) ≥ Seuil d'Avarie (${seuil}) !</p>
      <button type="button" class="bdl-chat-btn bdl-chat-btn-danger bdl-roll-avarie" data-target-id="${targetVaisseau.id}">
        <i class="fa-solid fa-triangle-exclamation"></i> Tirer une Avarie (1d10)
      </button>
    `;
  }

  await postSimpleChatCard(
    targetVaisseau,
    `Dégâts de Structure — ${targetVaisseau.name}`,
    `<p><strong>-${amount} PS</strong> (${curPS} → ${newPS})${newRDC !== curRDC ? ` · RDC ${curRDC} → ${newRDC}` : ""}</p>${extra}`
  );
}

/**
 * Table d'Avaries spatiales (1d10) avec application automatique sur le vaisseau.
 */
export async function rollTableAvaries(vaisseau) {
  if (!vaisseau || vaisseau.type !== "vaisseau") return null;
  const roll = new Roll("1d10");
  await roll.evaluate();
  const entry = AVARIES_TABLE.find(a => roll.total >= a.min && roll.total <= a.max) || AVARIES_TABLE[0];

  let detail = entry.effet;
  const modules = vaisseau.items.filter(i => (i.type === "moduleArmement" || i.type === "moduleUtilitaire") && i.system.installe && i.system.etat !== "detruit");
  const moteurs = vaisseau.items.filter(i => i.type === "moteur" && i.system.sousType !== "gist" && i.system.installe && i.system.etat !== "hs");
  const gists = vaisseau.items.filter(i => i.type === "moteur" && i.system.sousType === "gist" && i.system.installe && i.system.etat !== "hs");

  if (entry.key === "moduleEndommage" && modules.length) {
    const picked = modules[Math.floor(Math.random() * modules.length)];
    const nextState = picked.system.etat === "endommage" ? "detruit" : "endommage";
    await picked.update({ "system.etat": nextState });
    detail = `Module touché : <strong>${picked.name}</strong> → <strong>${nextState === "detruit" ? "DÉTRUIT" : "Endommagé (▼)"}</strong>.`;
  } else if (entry.key === "moduleDetruit" && modules.length) {
    const picked = modules[Math.floor(Math.random() * modules.length)];
    await picked.update({ "system.etat": "detruit" });
    detail = `Module détruit : <strong>${picked.name}</strong>.`;
  } else if (entry.key === "moteurHS" && moteurs.length) {
    const picked = moteurs[Math.floor(Math.random() * moteurs.length)];
    await picked.update({ "system.etat": "hs" });
    detail = `Moteur hors service : <strong>${picked.name}</strong> (-${picked.system.rapidite} Rapidité, -${picked.system.bouclier} Bouclier).`;
  } else if (entry.key === "gistEndommage" && gists.length) {
    const picked = gists[0];
    const nextAv = Number(picked.system.avariesSubies || 0) + 1;
    const isHS = nextAv > Number(picked.system.avariesMax || 1);
    await picked.update({
      "system.avariesSubies": nextAv,
      "system.etat": isHS ? "hs" : "endommage"
    });
    detail = `GIST touché : <strong>${picked.name}</strong> → <strong>${isHS ? "HORS SERVICE" : "Endommagé (▼ interscissions)"}</strong>.`;
  } else if (entry.key === "brecheCoque") {
    const nextB = Math.min(2, Number(vaisseau.system.combat?.brechesCoque || 0) + 1);
    const updates = { "system.combat.brechesCoque": nextB };
    if (nextB >= 2) updates["system.combat.horsCombat"] = true;
    await vaisseau.update(updates);
    detail = nextB >= 2
      ? `<strong>2e Brèche dans la coque !</strong> Le vaisseau est immédiatement <strong>Hors de Combat</strong>.`
      : `<strong>Brèche dans la coque !</strong> Résistance ÷ 2 et Seuil d'Avarie ÷ 2.`;
  }

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: vaisseau }),
    content: `
      <div class="bdl-chat-card bdl-card-damage">
        <div class="bdl-card-header">
          <div class="bdl-card-title">Avarie — ${vaisseau.name}</div>
          <div class="bdl-card-subtitle">Table d'Avaries (1d10) : ${roll.total} — ${entry.label}</div>
        </div>
        <div class="bdl-card-body bdl-card-text"><p>${detail}</p></div>
      </div>
    `
  });
  return entry;
}

/**
 * Préparation d'une Interscission spatiotemporelle (Navigation spatiale DD 10 / 12 + 4 astéroïdes).
 */
export async function rollInterscission(vaisseau) {
  const op = resolveShipOperator(vaisseau, { poste: "capitaine", capacite: "Navigation spatiale", attribut: "discernement" });
  const gist = vaisseau.items.find(i => i.type === "moteur" && i.system.sousType === "gist" && i.system.installe && i.system.etat !== "hs");
  if (!gist) {
    ui.notifications.warn(`${vaisseau.name} ne dispose d'aucun GIST opérationnel.`);
    return null;
  }

  const res = await promptActionRollDialog({
    title: `Interscission — ${vaisseau.name}`,
    subtitle: `${op.label} · Espace vide : DD 10 · Planète/station : DD 12 · Astéroïdes : +4`,
    score: op.score,
    dieFaces: op.dieFaces,
    defaultDD: 12,
    defaultFortune: op.fortune,
    defaultAdversite: Boolean(op.adversite || gist.system.etat === "endommage"),
    fortuneDisponible: op.fortuneDisponible
  });
  if (!res) return null;

  await gist.update({ "system.gistPret": false });

  return executeMoteur3dRoll({
    actor: op.actor,
    title: `Interscission — ${vaisseau.name}`,
    subtitle: `GIST : ${gist.name} (recharge ${gist.system.rechargeHeures} h)`,
    dieFaces: op.dieFaces,
    score: op.score,
    difficulty: res.dd,
    fortune: res.fortune,
    adversite: res.adversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: ["Navigation spatiale", "GIST"]
  });
}

/**
 * Réinitialise les effets temporaires de fin de tour d'un vaisseau.
 */
export async function resetTourVaisseau(vaisseau) {
  const ordTours = Number(vaisseau.system.stats?.ordinav?.horsServiceTours || 0);
  await vaisseau.update({
    "system.combat.positionDefensive": false,
    "system.combat.boucliersOptimises": false,
    "system.combat.moteursPousses": false,
    "system.combat.boucliersPirates": false,
    "system.combat.positionOffensiveCharges": 0,
    "system.combat.esquiveCharges": 0,
    "system.combat.deplacementPrevu": "",
    "system.combat.actionsBordRestantes": 0,
    "system.stats.ordinav.horsServiceTours": Math.max(0, ordTours - 1)
  });
  ui.notifications.info(`Effets temporaires du tour réinitialisés pour ${vaisseau.name}.`);
}
