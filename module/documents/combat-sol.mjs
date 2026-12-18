import { ceilDiv, ceilMult, normalizeText, ARME_SOUS_TYPES } from "../config/constants.mjs";
import { BLESSURES_TABLE, ENDOMMAGEMENT_EQUIPEMENT_TABLE, getPrimeChasseurDD } from "../config/rules-config.mjs";
import { getVarianteArme } from "../config/variantes-config.mjs";
import { executeMoteur3dRoll, promptActionRollDialog, postSimpleChatCard } from "./rolls.mjs";

const { DialogV2 } = foundry.applications.api;

/**
 * Retourne la cible unique sélectionnée sur la scène (s'il y en a une).
 */
export function getFirstTarget() {
  const targets = Array.from(game.user?.targets || []);
  return targets[0]?.actor || null;
}

/**
 * Parse un Code de Dégâts (ex: "1d8+3", "1d8", "2d8+4") et y applique un modificateur numérique.
 */
export function adjustDamageFormula(cd, bonus = 0) {
  const clean = String(cd || "1d8").trim().toLowerCase().replace(/\s+/g, "");
  const m = clean.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!m) return bonus ? `${clean} + ${bonus}` : clean;
  const count = Number(m[1]);
  const faces = Number(m[2]);
  const baseBonus = Number(m[3] || 0) + Number(bonus || 0);
  if (baseBonus === 0) return `${count}d${faces}`;
  return baseBonus > 0 ? `${count}d${faces}+${baseBonus}` : `${count}d${faces}${baseBonus}`;
}

/**
 * Fusionne deux Codes de Dégâts (Akimbo ou Armes liées spatiales).
 */
export function combineDamageFormulas(cd1, cd2) {
  const parse = (str) => {
    const m = String(str || "1d8").trim().toLowerCase().replace(/\s+/g, "").match(/^(\d+)d(\d+)([+-]\d+)?$/);
    if (!m) return { count: 1, faces: 8, bonus: 0 };
    return { count: Number(m[1]), faces: Number(m[2]), bonus: Number(m[3] || 0) };
  };
  const a = parse(cd1);
  const b = parse(cd2);
  if (a.faces === b.faces) {
    const count = a.count + b.count;
    const bonus = a.bonus + b.bonus;
    return bonus === 0 ? `${count}d${a.faces}` : (bonus > 0 ? `${count}d${a.faces}+${bonus}` : `${count}d${a.faces}${bonus}`);
  }
  return `${cd1} + ${cd2}`;
}

/**
 * Jet d'attaque d'une arme personnelle (PJ).
 */
export async function rollArmePersonnage(actor, arme, { akimboPartner = null } = {}) {
  const derived = actor.system.derived || {};
  const sousType = arme.system.sousType || "energie";
  const variante = getVarianteArme(arme.system.variante);

  // Capacité & Attribut associés
  let capName = "Armes à distance";
  let attrKey = "maitrise";
  if (sousType === "melee") {
    capName = "Armes de mêlée";
    attrKey = "maitrise";
  } else if (sousType === "jet") {
    capName = "Lancer";
    attrKey = "vigueur";
  }

  const capItem = actor.items.find(i => i.type === "capacite" && normalizeText(i.name) === normalizeText(capName));
  const capVal = Number(capItem?.system?.valeur || 0);
  const useCap = capVal > 0;
  const dieFaces = useCap ? 10 : 6;
  const attr = actor.system.attributs[attrKey];
  const score = useCap ? capVal : Number(attr?.total || 0);

  // Modificateurs automatiques (Report de modificateurs + Traits inclus)
  let defaultFortune = Boolean(attr?.effectiveFortune || capItem?.system?.fortune || actor.hasCapacityFortune?.(capName) || derived.bourrin || variante.fortuneAttaque);
  let defaultAdversite = Boolean(attr?.effectiveAdversite || capItem?.system?.adversite || actor.hasCapacityAdversite?.(capName) || derived.hasAnyBlessure || derived.prudenceExcessive || actor.system.sante?.etats?.immobilise);

  if (variante.adversiteNonCyborg && !actor.system.profil?.estCyborgPartiel && !actor.system.profil?.estCyborgComplet) {
    defaultAdversite = true;
  }
  if ((derived.hasFlingueFetiche || derived.hasLameFetiche) && !arme.system.fetiche) {
    defaultAdversite = true;
  }

  // Vérification tirs avant rechargement (projectiles / explosives)
  if ((sousType === "projectile" || sousType === "explosive") && arme.system.tirsMax > 0 && arme.system.tirsActuels <= 0) {
    ui.notifications.warn(`${arme.name} n'a plus de tirs chargés — rechargez d'abord (1 Geste).`);
    return null;
  }

  // Cible & DD
  const target = getFirstTarget();
  const targetResPhys = target
    ? (target.type === "vaisseau"
      ? Number(target.system.stats?.resistance?.total || 10)
      : Number(target.system.secondaires?.resPhys?.value ?? target.system.secondaires?.resPhys ?? 10))
    : 10;
  const targetEsquive = (target && target.type !== "vaisseau")
    ? Number(target.system.secondaires?.esquive?.value ?? target.system.secondaires?.esquive ?? 0)
    : 0;
  const resPhysAdjusted = Math.max(0, targetResPhys + (variante.resPhysMod || 0));

  const extraFieldsHtml = `
    <div class="bdl-dialog-grid bdl-mt-sm">
      ${target ? `<label>Cible : <strong>${target.name}</strong></label><span class="bdl-hint">Rés. Phys. ${resPhysAdjusted}${targetEsquive ? ` (+${targetEsquive} Esquive)` : ""}</span>` : ""}
      ${targetEsquive > 0 ? `
        <label>Inclure Bonus d'Esquive (+${targetEsquive})</label>
        <input type="checkbox" name="inclureEsquive" checked />
      ` : ""}
      <label>Viser une localisation</label>
      <select name="viserZone">
        <option value="">— Aucune (attaque standard) —</option>
        <option value="brasGauche">Bras gauche</option>
        <option value="brasDroit">Bras droit</option>
        <option value="jambeGauche">Jambe gauche</option>
        <option value="jambeDroite">Jambe droite</option>
        <option value="thorax">Thorax</option>
        <option value="tete">Tête</option>
      </select>
      ${(sousType !== "melee") ? `
        <label>Longue portée</label>
        <input type="checkbox" name="longuePortee" />
      ` : ""}
    </div>
  `;

  const res = await promptActionRollDialog({
    title: akimboPartner ? `Attaque Akimbo — ${arme.name} & ${akimboPartner.name}` : `Attaque — ${arme.name}`,
    subtitle: `${ARME_SOUS_TYPES[sousType] || sousType} · ${useCap ? `${capName} (${capVal})` : `${attrKey} (${score})`} · CD ${arme.system.cd}`,
    score,
    dieFaces,
    defaultDD: target ? resPhysAdjusted + targetEsquive : 10,
    defaultFortune,
    defaultAdversite,
    fortuneDisponible: Number(actor.system.attributs?.fortune?.value || 0),
    allowAutoSuccess: true,
    extraFieldsHtml
  });

  if (!res) return null;

  // Ajustement DD si Esquive décochée
  let finalDD = res.dd;
  if (target && targetEsquive > 0 && res.raw.inclureEsquive !== "on" && finalDD === resPhysAdjusted + targetEsquive) {
    finalDD = resPhysAdjusted;
  }

  // Longue portée -> ▼ sauf Trait Tireur d'élite
  let finalAdversite = res.adversite;
  if (res.raw.longuePortee === "on" && !derived.tireurElite) {
    finalAdversite = true;
  }

  // Décrémenter un tir si arme à chargeur
  if ((sousType === "projectile" || sousType === "explosive") && arme.system.tirsMax > 0) {
    await arme.update({ "system.tirsActuels": Math.max(0, arme.system.tirsActuels - 1) });
  }

  const viserZone = res.raw.viserZone || "";

  // Exécution du jet d'attaque
  const outcome = await executeMoteur3dRoll({
    actor,
    title: akimboPartner ? `Akimbo : ${arme.name} + ${akimboPartner.name}` : `Attaque : ${arme.name}`,
    subtitle: `${useCap ? capName : `Repli ${attrKey}`}${target ? ` → ${target.name}` : ""}${viserZone ? ` · Visée : ${viserZone}` : ""}`,
    dieFaces,
    score,
    difficulty: finalDD,
    fortune: res.fortune,
    adversite: finalAdversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: [
      ARME_SOUS_TYPES[sousType] || sousType,
      arme.system.nonLethal ? "Non létal" : "Létal",
      variante.key ? variante.label : null
    ].filter(Boolean),
    footerHtml: "" // on ajoute les boutons d'action après calcul du DR via un second rendu si succès
  });

  // Viser une partie du corps : Réussite Partielle = Échec !
  let effectiveDR = outcome.dr;
  if (viserZone && outcome.dr.key === "partial") {
    await postSimpleChatCard(actor, `Visée manquée (${arme.name})`, `La visée localisée (<strong>${viserZone}</strong>) requiert au minimum une Réussite Standard : la Réussite Partielle est un <strong>Échec</strong>.`);
    return outcome;
  }

  if (effectiveDR.isSuccess) {
    // Prépare la formule de dégâts complète
    let baseCD = adjustDamageFormula(arme.system.cd, (arme.system.amelioration || 0) + (variante.cdMod || 0));
    if (akimboPartner) {
      const v2 = getVarianteArme(akimboPartner.system.variante);
      const cd2 = adjustDamageFormula(akimboPartner.system.cd, (akimboPartner.system.amelioration || 0) + (v2.cdMod || 0));
      baseCD = combineDamageFormulas(baseCD, cd2);
    }
    if (sousType === "melee" && derived.bonusDegatsMelee) {
      baseCD = adjustDamageFormula(baseCD, derived.bonusDegatsMelee);
    }

    const dmgPayload = encodeURIComponent(JSON.stringify({
      actorId: actor.id,
      targetId: target?.id || "",
      armeName: akimboPartner ? `${arme.name} + ${akimboPartner.name}` : arme.name,
      cd: baseCD,
      multiplier: effectiveDR.multiplier,
      drKey: effectiveDR.key,
      sousType,
      nonLethal: Boolean(arme.system.nonLethal),
      endommage: Boolean(arme.system.endommage),
      mainLourde: Boolean(sousType === "melee" && derived.mainLourde),
      viserZone
    }));

    const btnHtml = `
      <div class="bdl-action-buttons">
        <button type="button" class="bdl-chat-btn bdl-roll-damage" data-payload="${dmgPayload}">
          <i class="fa-solid fa-burst"></i> Lancer les Dégâts (${baseCD} × ${effectiveDR.multiplier})
        </button>
        ${(effectiveDR.key === "major" || effectiveDR.key === "spectacular") && target ? `
        <button type="button" class="bdl-chat-btn bdl-chat-btn-warn bdl-roll-equip-damage" data-target-id="${target.id}">
          <i class="fa-solid fa-wrench"></i> Endommager équipement (1d8)
        </button>` : ""}
      </div>
    `;
    await postSimpleChatCard(actor, `Suite d'attaque — ${arme.name}`, btnHtml);
  }

  return outcome;
}

/**
 * Jet de dégâts d'une arme personnelle (ou mains nues / PNJ).
 */
export async function rollDegatsPersonnage(payload) {
  const actor = game.actors.get(payload.actorId) || null;
  const target = payload.targetId ? game.actors.get(payload.targetId) : getFirstTarget();

  const content = `
    <div class="bdl-dialog-form">
      <p class="bdl-dialog-subtitle">Code de dégâts : <strong>${payload.cd}</strong> · Multiplicateur DR : <strong>×${payload.multiplier}</strong></p>
      <div class="bdl-dialog-toggles">
        <label class="bdl-toggle-chip bdl-chip-fortune">
          <input type="checkbox" name="fortune" />
          <span>▲ Dé de Fortune dégâts (+1d8)</span>
        </label>
        <label class="bdl-toggle-chip bdl-chip-adversite">
          <input type="checkbox" name="adversite" ${payload.endommage ? "checked" : ""} />
          <span>▼ Dé d'Adversité dégâts (-1d8)</span>
        </label>
      </div>
    </div>
  `;

  const choice = await DialogV2.wait({
    window: { title: `Dégâts — ${payload.armeName}`, icon: "fa-solid fa-burst" },
    classes: ["bdl-dialog"],
    content,
    buttons: [
      {
        action: "roll",
        label: "Lancer les Dégâts",
        icon: "fa-solid fa-burst",
        default: true,
        callback: (_e, btn) => {
          const fd = new FormData(btn.form);
          return { fortune: fd.get("fortune") === "on", adversite: fd.get("adversite") === "on" };
        }
      },
      { action: "cancel", label: "Annuler", callback: () => false }
    ],
    rejectClose: false
  });
  if (!choice || typeof choice !== "object") return null;

  let formula = payload.cd;
  if (choice.fortune) formula += " + 1d8[fortune]";
  if (choice.adversite) formula = `max(0, ${formula} - 1d8[adversite])`;

  const roll = new Roll(formula);
  await roll.evaluate();

  let total = Math.max(0, roll.total);
  // Multiplicateur DR (règle des arrondis supérieurs)
  if (payload.multiplier && payload.multiplier !== 1) {
    total = ceilMult(total, payload.multiplier);
  }
  // Trait Main lourde (×1,5 en mêlée)
  if (payload.mainLourde) {
    total = ceilMult(total, 1.5);
  }
  // Mains nues (÷2 si non Poings d'acier)
  if (payload.halfFinal) {
    total = ceilDiv(total, 2);
  }

  const applyData = encodeURIComponent(JSON.stringify({
    targetId: target?.id || "",
    degats: total,
    nonLethal: Boolean(payload.nonLethal),
    viserZone: payload.viserZone || ""
  }));

  const html = `
    <div class="bdl-chat-card bdl-card-damage">
      <div class="bdl-card-header">
        <div class="bdl-card-title">Dégâts — ${payload.armeName}</div>
        <div class="bdl-card-subtitle">${payload.nonLethal ? "Attaque Non Létale" : "Attaque Létale"}${payload.mainLourde ? " · Main lourde ×1,5" : ""}</div>
      </div>
      <div class="bdl-card-body">
        <div class="bdl-result-row">
          <div class="bdl-total-box bdl-total-damage">
            <span class="bdl-total-label">DÉGÂTS</span>
            <span class="bdl-total-value">${total}</span>
          </div>
        </div>
        <div class="bdl-formula-hint">${formula} (brut ${roll.total}) × ${payload.multiplier}</div>
      </div>
      <div class="bdl-card-footer">
        <button type="button" class="bdl-chat-btn bdl-apply-damage" data-payload="${applyData}">
          <i class="fa-solid fa-heart-crack"></i> Appliquer ${total} dégâts${target ? ` à ${target.name}` : " (cible sélectionnée)"}
        </button>
      </div>
    </div>
  `;

  await roll.toMessage({
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
    content: html
  });
  return total;
}

/**
 * Applique des dégâts à un PJ/PNJ (PV → RDC, règle non létale, états & déclenchement Blessure).
 */
export async function applyDegatsPersonnage(targetActor, degats, { nonLethal = false, viserZone = "" } = {}) {
  if (!targetActor) {
    ui.notifications.warn("Sélectionnez une cible (ou un token) pour appliquer les dégâts.");
    return;
  }
  const amount = Math.max(0, Number(degats || 0));
  const curPV = Number(targetActor.system.secondaires?.pv?.value || 0);
  const curRDC = Number(targetActor.system.secondaires?.rdc?.value || 0);
  const sb = Number(targetActor.system.secondaires?.sb?.value ?? targetActor.system.secondaires?.sb ?? 99);

  let newPV = curPV - amount;
  let newRDC = curRDC;
  const updates = {};

  if (newPV < 0) {
    if (nonLethal && curPV > 0) {
      // Une attaque non létale ne peut pas entamer la RDC dans le même tour
      newPV = 0;
    } else {
      const overflow = Math.abs(newPV);
      newRDC = Math.max(0, curRDC - overflow);
    }
  }

  updates["system.secondaires.pv.value"] = newPV;
  updates["system.secondaires.rdc.value"] = newRDC;

  if (newRDC <= 0) {
    updates["system.sante.etats.etatCritique"] = true;
  } else if (newPV < 0) {
    updates["system.sante.etats.inconscient"] = true;
  } else if (newPV === 0) {
    updates["system.sante.etats.horsCombat"] = true;
  }

  await targetActor.update(updates);

  const blessureDeclenchee = Boolean(viserZone) || amount >= sb;
  let extra = "";
  if (newRDC <= 0) {
    extra += `<p class="bdl-alert-danger"><strong>☠ ÉTAT CRITIQUE !</strong> Stabilisation requise en ${targetActor.system.attributs?.robustesse?.total || "Robustesse"} tours max.</p>`;
  } else if (newPV < 0) {
    extra += `<p class="bdl-alert-warn"><strong>Inconscient</strong> (RDC restante : ${newRDC}).</p>`;
  } else if (newPV === 0) {
    extra += `<p class="bdl-alert-warn"><strong>Hors de combat</strong> (reprendra connaissance avec Vigueur PV en fin de combat).</p>`;
  }

  if (viserZone) {
    await applyBlessureLocalisee(targetActor, viserZone);
    extra += `<p class="bdl-alert-danger">Blessure localisée appliquée : <strong>${viserZone}</strong>.</p>`;
  } else if (blessureDeclenchee) {
    extra += `
      <p class="bdl-alert-danger">Dégâts (${amount}) ≥ Seuil de Blessure (${sb}) !</p>
      <button type="button" class="bdl-chat-btn bdl-chat-btn-danger bdl-roll-blessure" data-target-id="${targetActor.id}">
        <i class="fa-solid fa-kit-medical"></i> Tirer une Blessure (1d10)
      </button>
    `;
  }

  await postSimpleChatCard(
    targetActor,
    `Dégâts reçus — ${targetActor.name}`,
    `<p><strong>-${amount} PV</strong> (${curPV} → ${newPV})${newRDC !== curRDC ? ` · RDC ${curRDC} → ${newRDC}` : ""}</p>${extra}`
  );
}

/**
 * Tire une Blessure sur la table 1d10 et l'applique sur l'acteur.
 */
export async function rollTableBlessures(targetActor) {
  if (!targetActor) return null;
  const roll = new Roll("1d10");
  await roll.evaluate();
  const entry = BLESSURES_TABLE.find(b => roll.total >= b.min && roll.total <= b.max) || BLESSURES_TABLE[0];
  await applyBlessureLocalisee(targetActor, entry.key);

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: targetActor }),
    content: `
      <div class="bdl-chat-card bdl-card-damage">
        <div class="bdl-card-header">
          <div class="bdl-card-title">Blessure localisée — ${targetActor.name}</div>
          <div class="bdl-card-subtitle">Jet 1d10 : ${roll.total}</div>
        </div>
        <div class="bdl-card-body bdl-card-text">
          <p><strong>${entry.label}</strong></p>
          <p>${entry.effet}</p>
        </div>
      </div>
    `
  });
  return entry;
}

/**
 * Incrémente la blessure sur une zone et applique les cumuls réglementaires.
 */
export async function applyBlessureLocalisee(actor, zoneKey) {
  const b = foundry.utils.deepClone(actor.system.sante?.blessures || {});
  b[zoneKey] = Math.min(2, Number(b[zoneKey] || 0) + 1);

  const updates = { [`system.sante.blessures.${zoneKey}`]: b[zoneKey] };
  if (zoneKey === "thorax") updates["system.sante.etats.renverse"] = true;
  if (b.brasGauche >= 1 && b.brasDroit >= 1) updates["system.sante.etats.horsCombat"] = true;
  if (b.jambeGauche >= 1 && b.jambeDroite >= 1) updates["system.sante.etats.immobilise"] = true;
  if (b.thorax >= 2 || b.tete >= 2) updates["system.sante.etats.etatCritique"] = true;

  await actor.update(updates);
}

/**
 * Tire sur la table 1d8 d'Endommagement d'équipement.
 */
export async function rollTableEndommagement(targetActor) {
  const roll = new Roll("1d8");
  await roll.evaluate();
  const entry = ENDOMMAGEMENT_EQUIPEMENT_TABLE.find(e => roll.total >= e.min && roll.total <= e.max) || ENDOMMAGEMENT_EQUIPEMENT_TABLE[0];
  await roll.toMessage({
    speaker: targetActor ? ChatMessage.getSpeaker({ actor: targetActor }) : ChatMessage.getSpeaker(),
    content: `
      <div class="bdl-chat-card">
        <div class="bdl-card-header">
          <div class="bdl-card-title">Endommagement d'équipement${targetActor ? ` — ${targetActor.name}` : ""}</div>
          <div class="bdl-card-subtitle">Jet 1d8 : ${roll.total}</div>
        </div>
        <div class="bdl-card-body bdl-card-text"><p><strong>${entry.label}</strong></p></div>
      </div>
    `
  });
  return entry;
}

/**
 * Jet de mains nues.
 */
export async function rollMainsNues(actor) {
  const derived = actor.system.derived || {};
  const poingsAcier = Boolean(derived.poingsAcier);
  const vig = Number(actor.system.attributs?.vigueur?.total || 0);
  const bonus = vig + Number(derived.bonusDegatsMelee || 0);
  const cd = adjustDamageFormula("1d8", bonus);

  return rollDegatsPersonnage({
    actorId: actor.id,
    targetId: getFirstTarget()?.id || "",
    armeName: poingsAcier ? "Poings d'acier" : "Mains nues",
    cd,
    multiplier: 1,
    sousType: "melee",
    nonLethal: !poingsAcier && !actor.system.profil?.estCyborgComplet,
    halfFinal: !poingsAcier,
    mainLourde: Boolean(derived.mainLourde)
  });
}

/**
 * Bivouac (30 minutes — 5 options réglementaires).
 */
export async function openBivouacDialog(actor) {
  const content = `
    <div class="bdl-dialog-form">
      <p class="bdl-dialog-subtitle">Bivouac (30 min) — met fin aux effets temporaires. Choisissez 1 activité :</p>
      <div class="bdl-radio-list">
        <label><input type="radio" name="choix" value="pv" checked /> <strong>Repos (PV)</strong> : regagne 1d8 + 2 PV${actor.system.derived?.metabolisme ? " (+2 Métabolisme)" : ""}</label>
        <label><input type="radio" name="choix" value="fortune" /> <strong>Repos (Fortune)</strong> : récupère 1 dé de Fortune</label>
        <label><input type="radio" name="choix" value="action" /> <strong>Action de bivouac</strong> : 1 Action (Médecine, Réparation...) avec ▲</label>
        <label><input type="radio" name="choix" value="soins" /> <strong>Recevoir des soins</strong> d'un autre personnage</label>
        <label><input type="radio" name="choix" value="garde" /> <strong>Monter la garde</strong> (évite ▲ d'embuscade)</label>
      </div>
    </div>
  `;

  const choix = await DialogV2.wait({
    window: { title: `Bivouac — ${actor.name}`, icon: "fa-solid fa-campground" },
    classes: ["bdl-dialog"],
    content,
    buttons: [
      {
        action: "confirm",
        label: "Effectuer le Bivouac",
        icon: "fa-solid fa-check",
        default: true,
        callback: (_e, btn) => new FormData(btn.form).get("choix")
      },
      { action: "cancel", label: "Annuler", callback: () => false }
    ],
    rejectClose: false
  });
  if (!choix || choix === "cancel" || choix === "close") return;

  // Fin des états/toggles temporaires
  await actor.update({
    "system.sante.defenseTotale": false,
    "system.sante.prudenceExcessiveActive": false,
    "system.sante.temporiser": false
  });

  if (choix === "pv") {
    const bonusMetab = actor.system.derived?.metabolisme ? 2 : 0;
    const roll = new Roll(`1d8 + ${2 + bonusMetab}`);
    await roll.evaluate();
    let gain = roll.total;
    const malRayons = actor.system.sante?.maladies?.malDesRayons && actor.system.sante.maladies.malDesRayons !== "aucune";
    if (malRayons) gain = ceilDiv(gain, 2);

    const cur = Number(actor.system.secondaires.pv.value || 0);
    const max = Number(actor.system.secondaires.pv.max || 20);
    const next = Math.min(max, cur + gain);
    await actor.update({ "system.secondaires.pv.value": next });
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="bdl-chat-card"><div class="bdl-card-header"><div class="bdl-card-title">Bivouac — Repos (PV)</div></div><div class="bdl-card-body bdl-card-text"><p><strong>+${gain} PV</strong> (${cur} → ${next} / ${max})${malRayons ? " <em>(Mal des rayons ÷2)</em>" : ""}</p></div></div>`
    });
  } else if (choix === "fortune") {
    const cur = Number(actor.system.attributs.fortune.value || 0);
    const max = Number(actor.system.attributs.fortune.total || actor.system.attributs.fortune.max || 0);
    const next = Math.min(max, cur + 1);
    await actor.update({ "system.attributs.fortune.value": next });
    await postSimpleChatCard(actor, "Bivouac — Repos (Fortune)", `<p>Récupère <strong>1 dé de Fortune</strong> (${cur} → ${next} / ${max}).</p>`);
  } else if (choix === "action") {
    await postSimpleChatCard(actor, "Bivouac — Action", `<p>${actor.name} entreprend une Action pendant le bivouac avec un <strong>Dé de Fortune ▲</strong>.</p>`);
  } else if (choix === "soins") {
    await postSimpleChatCard(actor, "Bivouac — Soins", `<p>${actor.name} reçoit des soins médicaux ou de réparation.</p>`);
  } else if (choix === "garde") {
    await postSimpleChatCard(actor, "Bivouac — Garde", `<p>${actor.name} monte la garde durant le bivouac.</p>`);
  }
}

/**
 * Utilisation propre d'un consommable (sans bug de double déduction) + Toxicité & Pouvoir Addictogène.
 */
export async function useConsommable(actor, item) {
  const charges = Number(item.system.charges || 0);
  if (charges <= 0) {
    ui.notifications.warn(`${item.name} n'a plus de charges.`);
    return;
  }

  let body = `<p>${actor.name} consomme <strong>${item.name}</strong>.</p>`;
  if (item.system.effet) body += `<p><em>${item.system.effet}</em></p>`;

  // Soin PV éventuel
  if (item.system.soinPV) {
    const roll = new Roll(item.system.soinPV);
    await roll.evaluate();
    let gain = roll.total;
    if (actor.system.derived?.metabolisme) gain += 2;
    if (actor.system.sante?.maladies?.malDesRayons && actor.system.sante.maladies.malDesRayons !== "aucune") {
      gain = ceilDiv(gain, 2);
    }
    const cur = Number(actor.system.secondaires.pv.value || 0);
    const max = Number(actor.system.secondaires.pv.max || 20);
    const next = Math.min(max, cur + gain);
    await actor.update({ "system.secondaires.pv.value": next });
    body += `<p>Soin : <strong>+${gain} PV</strong> (${cur} → ${next}/${max})</p>`;
  }

  // Toxicité
  if (Number(item.system.toxicite || 0) > 0 && !actor.system.profil?.estAutomo && !actor.system.profil?.estCyborgComplet) {
    body += `<p class="bdl-alert-warn">Toxicité : Jet d'<strong>Immunité</strong> (ou Robustesse) <strong>DD ${item.system.toxicite}</strong> requis.</p>`;
  }

  // Pouvoir Addictogène
  if (Number(item.system.pouvoirAddictogene || 0) > 0 && !actor.system.profil?.estAutomo) {
    const ddAddict = Number(actor.system.secondaires?.resMent?.value || 8) * 2;
    body += `<p class="bdl-alert-warn">Pouvoir Addictogène (${item.system.pouvoirAddictogene}) : Jet MJ <code>1d10 + ${item.system.pouvoirAddictogene}</code> vs <strong>DD ${ddAddict}</strong> (Rés. Ment. × 2).</p>`;
  }

  // Décrémentation unique et sûre
  if (charges > 1) {
    await item.update({ "system.charges": charges - 1 });
  } else if (Number(item.system.quantite || 1) > 1) {
    await item.update({
      "system.quantite": Number(item.system.quantite) - 1,
      "system.charges": Number(item.system.chargesMax || 1)
    });
  } else {
    await item.delete();
  }

  await postSimpleChatCard(actor, `Consommable — ${item.name}`, body);
}

/**
 * Utilisation d'un Matériel / Matière première (décrémente 1 usage, sauf si illimité).
 */
export async function useMateriel(actor, item) {
  const illimite = Boolean(item.system.illimite);
  const usages = Number(item.system.usages || 0);
  const usagesMax = Number(item.system.usagesMax || 1);
  const quantite = Number(item.system.quantite || 1);

  if (!illimite && usages <= 0) {
    ui.notifications.warn(`${item.name} n'a plus d'utilisations disponibles (0 / ${usagesMax}).`);
    return;
  }

  let statusText = "Utilisation illimitée";
  if (!illimite) {
    const nextUsages = usages - 1;
    if (nextUsages <= 0 && quantite > 1) {
      await item.update({
        "system.quantite": quantite - 1,
        "system.usages": usagesMax
      });
      statusText = `1 unité consommée (reste ${quantite - 1} × ${usagesMax} usages).`;
    } else {
      await item.update({ "system.usages": nextUsages });
      statusText = nextUsages > 0
        ? `Usages restants : <strong>${nextUsages} / ${usagesMax}</strong>.`
        : `<span class="bdl-alert-warn">Épuisé (0 / ${usagesMax})</span>.`;
    }
  }

  const capHint = item.system.capaciteLiee ? `<p>Capacité associée : <strong>${item.system.capaciteLiee}</strong></p>` : "";
  await postSimpleChatCard(
    actor,
    `Matériel — ${item.name}`,
    `<p>${actor.name} utilise <strong>${item.name}</strong>.</p>${capHint}<p>${statusText}</p>`
  );
}

/**
 * Activation d'un Objet activable (DD = ddActivation || ceil(complexite / 2)).
 */
export async function useActivable(actor, item) {
  const capName = item.system.capaciteLiee || "Systèmes";
  const attrKey = item.system.attributRepli || "discernement";
  const dd = Number(item.system.ddActivation || 0) > 0
    ? Number(item.system.ddActivation)
    : ceilDiv(item.system.complexite || 10, 2);

  const capItem = actor.items.find(i => i.type === "capacite" && normalizeText(i.name) === normalizeText(capName));
  const capVal = Number(capItem?.system?.valeur || 0);
  const useCap = capVal > 0;
  const dieFaces = useCap ? 10 : 6;
  const score = useCap ? capVal : Number(actor.system.attributs?.[attrKey]?.total || 0);

  const res = await promptActionRollDialog({
    title: `Activer — ${item.name}`,
    subtitle: `${useCap ? capName : attrKey} · DD ${dd}${item.system.tempsRecharge ? ` · Recharge : ${item.system.tempsRecharge}` : ""}`,
    score,
    dieFaces,
    defaultDD: dd,
    defaultFortune: Boolean(capItem?.system?.fortune || actor.hasCapacityFortune?.(capName) || actor.system.attributs?.[attrKey]?.effectiveFortune),
    defaultAdversite: Boolean(capItem?.system?.adversite || actor.hasCapacityAdversite?.(capName) || actor.system.attributs?.[attrKey]?.effectiveAdversite || item.system.endommage),
    fortuneDisponible: Number(actor.system.attributs?.fortune?.value || 0)
  });
  if (!res) return null;

  return executeMoteur3dRoll({
    actor,
    title: `Objet activable : ${item.name}`,
    subtitle: item.system.effet || "",
    dieFaces,
    score,
    difficulty: res.dd,
    fortune: res.fortune,
    adversite: res.adversite,
    spendFortune: res.spendFortune,
    bonusFixe: res.bonusFixe,
    soutien: res.soutien,
    autoSuccess: res.autoSuccess,
    tags: [item.system.tempsRecharge ? `Recharge ${item.system.tempsRecharge}` : null].filter(Boolean)
  });
}

/**
 * Jet d'alerte Chasseurs de primes selon la Prime du personnage (1d10 ou 2d10 en Union Solaire).
 */
export async function rollChasseursDePrimes(actor) {
  const prime = Number(actor.system.prime || 0);
  const dd = getPrimeChasseurDD(prime);
  const choice = await DialogV2.wait({
    window: { title: `Chasseurs de primes — ${actor.name}`, icon: "fa-solid fa-crosshairs" },
    classes: ["bdl-dialog"],
    content: `
      <div class="bdl-dialog-form">
        <p>Prime actuelle : <strong>${prime.toLocaleString("fr-FR")} ¤</strong> → <strong>DD ${dd}</strong></p>
        <div class="bdl-dialog-grid">
          <label>Territoire de l'Union Solaire (2d10)</label>
          <input type="checkbox" name="unionSolaire" checked />
          <label>Malus de répétition (-1 par jour)</label>
          <input type="number" name="repMod" value="0" min="0" step="1" />
        </div>
      </div>
    `,
    buttons: [
      {
        action: "roll",
        label: "Tester l'alerte",
        icon: "fa-solid fa-crosshairs",
        default: true,
        callback: (_e, btn) => {
          const fd = new FormData(btn.form);
          return { unionSolaire: fd.get("unionSolaire") === "on", repMod: Number(fd.get("repMod") || 0) };
        }
      },
      { action: "cancel", label: "Annuler", callback: () => false }
    ],
    rejectClose: false
  });
  if (!choice || typeof choice !== "object") return null;

  const finalDD = Math.max(1, dd - choice.repMod);
  const formula = choice.unionSolaire ? "2d10" : "1d10";
  const roll = new Roll(formula);
  await roll.evaluate();
  const alerted = roll.total >= finalDD;

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="bdl-chat-card">
        <div class="bdl-card-header">
          <div class="bdl-card-title">Alerte Chasseurs de Primes — ${actor.name}</div>
          <div class="bdl-card-subtitle">Prime ${prime.toLocaleString("fr-FR")} ¤ · ${formula} vs DD ${finalDD}</div>
        </div>
        <div class="bdl-card-body">
          <div class="bdl-dr-banner ${alerted ? "bdl-dr-failure" : "bdl-dr-standard"}">
            ${alerted ? `⚠ REPÉRÉ (${roll.total} ≥ ${finalDD}) : Chasseurs de primes alertés !` : `✓ DISCRET (${roll.total} < ${finalDD})`}
          </div>
        </div>
      </div>
    `
  });
  return { roll, alerted };
}
