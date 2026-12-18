import { SYSTEM_ID, ceilDiv, ceilMult } from "../config/constants.mjs";

const { DialogV2 } = foundry.applications.api;

/**
 * Calcule le Degré de Réussite (DR) selon le Moteur 3d de La Bannière de la Liberté.
 */
export function evaluateDegreeOfSuccess(roll, difficulty, dieFaces, { poissard = false } = {}) {
  const total = roll.total;
  const dd = Number(difficulty || 0);

  let fortMax = false;
  let advTrigger = false;

  for (const term of roll.dice) {
    const flavor = (term.options?.flavor || "").toLowerCase();
    const res = term.results?.find(r => r.active)?.result ?? term.results?.[0]?.result;
    if (res === undefined) continue;

    if (flavor === "fortune" && res === dieFaces) {
      fortMax = true;
    }
    if (flavor === "adversite" && (res === dieFaces || (poissard && res === 1))) {
      advTrigger = true;
    }
  }

  // Coup du Sort : Fortune max ET Adversité déclenchée simultanément
  if (fortMax && advTrigger) {
    return {
      key: "coupDuSort",
      label: "⚡ Coup du Sort ⚡",
      css: "bdl-dr-twist",
      multiplier: 1,
      isSuccess: true,
      coupDuSort: true
    };
  }

  // Degré de base sans critique
  let base = { key: "standard", label: "Réussite Standard", css: "bdl-dr-standard", multiplier: 1, isSuccess: true };
  if (dd > 0) {
    const halfDD = ceilDiv(dd, 2);
    const majorDD = ceilMult(dd, 1.5);
    if (total < halfDD) {
      base = { key: "failure", label: "Échec", css: "bdl-dr-failure", multiplier: 0, isSuccess: false };
    } else if (total < dd) {
      base = { key: "partial", label: "Réussite Partielle", css: "bdl-dr-partial", multiplier: 0.5, isSuccess: true };
    } else if (total >= majorDD) {
      base = { key: "major", label: "Réussite Majeure", css: "bdl-dr-major", multiplier: 1.5, isSuccess: true };
    }
  }

  // Critiques Moteur 3d :
  // - Dé de fortune = max => Réussite Spectaculaire (×2)
  // - Dé d'adversité = max (ou 1 si Poissard) => Échec Désastreux
  if (fortMax) {
    return {
      key: "spectacular",
      label: "★ Réussite Spectaculaire ★",
      css: "bdl-dr-spectacular",
      multiplier: 2,
      isSuccess: true
    };
  }

  if (advTrigger) {
    return {
      key: "disastrous",
      label: "☠ Échec Désastreux ☠",
      css: "bdl-dr-disastrous",
      multiplier: 0,
      isSuccess: false
    };
  }

  return base;
}

/**
 * Construit la formule Roll Foundry (compatible Dice So Nice) selon le mode Standard ou Marque Noire.
 */
export function buildMoteur3dFormula(dieFaces, score, { fortune = false, adversite = false, modeMarqueNoire = false } = {}) {
  const s = Number(score || 0);
  const baseDie = `1d${dieFaces}`;
  const fortPart = fortune ? ` + 1d${dieFaces}[fortune]` : "";
  const advPart = adversite ? ` - 1d${dieFaces}[adversite]` : "";

  if (!adversite) {
    return s >= 0
      ? `${baseDie}${fortPart} + ${s}`
      : `${baseDie}${fortPart} - ${Math.abs(s)}`;
  }

  if (modeMarqueNoire) {
    const scorePart = s >= 0 ? ` + ${s}` : ` - ${Math.abs(s)}`;
    return `max(0, ${baseDie}${scorePart}${fortPart}${advPart})`;
  }

  // Mode Standard : la part des dés ne descend pas sous 0, puis on ajoute la Valeur
  const scorePart = s >= 0 ? ` + ${s}` : ` - ${Math.abs(s)}`;
  return `max(0, ${baseDie}${fortPart}${advPart})${scorePart}`;
}

/**
 * Ouvre une fenêtre DialogV2 (AppV2 V13–V14) pour paramétrer un Jet d'Action Moteur 3d.
 */
export async function promptActionRollDialog({
  title,
  subtitle = "",
  score = 0,
  dieFaces = 10,
  defaultDD = 10,
  defaultFortune = false,
  defaultAdversite = false,
  fortuneDisponible = 0,
  allowAutoSuccess = true,
  extraFieldsHtml = ""
}) {
  const canAuto = allowAutoSuccess && defaultDD > 0 && score >= defaultDD && !defaultAdversite;

  const content = `
    <div class="bdl-dialog-form">
      ${subtitle ? `<p class="bdl-dialog-subtitle">${subtitle}</p>` : ""}
      <div class="bdl-dialog-grid">
        <label>Degré de Difficulté (DD)</label>
        <input type="number" name="dd" value="${defaultDD}" min="0" max="60" step="1" />

        <label>Modificateur fixe (±)</label>
        <input type="number" name="bonusFixe" value="0" step="1" />

        <label>Soutien d'Action (+Valeur aidant)</label>
        <input type="number" name="soutien" value="0" min="0" step="1" />
      </div>

      <div class="bdl-dialog-toggles">
        <label class="bdl-toggle-chip bdl-chip-fortune">
          <input type="checkbox" name="fortune" ${defaultFortune ? "checked" : ""} />
          <span>▲ Dé de Fortune (+1d${dieFaces})</span>
        </label>
        ${fortuneDisponible > 0 ? `
        <label class="bdl-toggle-chip bdl-chip-fortune">
          <input type="checkbox" name="spendFortune" />
          <span>Dépenser 1 pt de Fortune (${fortuneDisponible} disp.)</span>
        </label>` : ""}
        <label class="bdl-toggle-chip bdl-chip-adversite">
          <input type="checkbox" name="adversite" ${defaultAdversite ? "checked" : ""} />
          <span>▼ Dé d'Adversité (-1d${dieFaces})</span>
        </label>
      </div>

      ${extraFieldsHtml}

      ${canAuto ? `<div class="bdl-auto-success-banner"><i class="fa-solid fa-circle-check"></i> Réussite Automatique possible (Valeur ${score} ≥ DD ${defaultDD} sans ▼).</div>` : ""}
    </div>
  `;

  const buttons = [
    {
      action: "roll",
      label: `Lancer (1d${dieFaces} + ${score})`,
      icon: "fa-solid fa-dice-d20",
      default: true,
      callback: (_event, button) => extractDialogForm(button.form)
    }
  ];

  if (canAuto) {
    buttons.push({
      action: "auto",
      label: "Réussite Auto",
      icon: "fa-solid fa-bolt",
      callback: (_event, button) => ({ ...extractDialogForm(button.form), autoSuccess: true })
    });
  }

  buttons.push({
    action: "cancel",
    label: "Annuler",
    icon: "fa-solid fa-xmark",
    callback: () => false
  });

  const result = await DialogV2.wait({
    window: { title, icon: "fa-solid fa-dice-d20" },
    classes: ["bdl-dialog"],
    content,
    buttons,
    rejectClose: false
  });
  if (!result || typeof result !== "object") return null;
  return result;
}

function extractDialogForm(form) {
  const fd = new FormData(form);
  const data = {};
  for (const [k, v] of fd.entries()) {
    data[k] = v;
  }
  return {
    dd: Number(fd.get("dd") || 0),
    bonusFixe: Number(fd.get("bonusFixe") || 0),
    soutien: Number(fd.get("soutien") || 0),
    fortune: fd.get("fortune") === "on",
    spendFortune: fd.get("spendFortune") === "on",
    adversite: fd.get("adversite") === "on",
    raw: data
  };
}

/**
 * Exécute un jet Moteur 3d complet et publie une Chat Card propre dans le tchat Foundry.
 */
export async function executeMoteur3dRoll({
  actor,
  title,
  subtitle = "",
  dieFaces = 10,
  score = 0,
  difficulty = 0,
  fortune = false,
  adversite = false,
  spendFortune = false,
  bonusFixe = 0,
  soutien = 0,
  autoSuccess = false,
  footerHtml = "",
  tags = []
}) {
  const hasFortune = Boolean(fortune || spendFortune);
  const hasAdversite = Boolean(adversite);
  const totalScore = Number(score || 0) + Number(bonusFixe || 0) + Number(soutien || 0);
  const dd = Number(difficulty || 0);

  // Dépense de 1 point de Fortune si demandée
  if (spendFortune && actor) {
    const currentFort = actor.type === "pnj"
      ? Number(actor.system.fortune?.value || 0)
      : Number(actor.system.attributs?.fortune?.value || 0);
    if (currentFort > 0) {
      const path = actor.type === "pnj" ? "system.fortune.value" : "system.attributs.fortune.value";
      await actor.update({ [path]: currentFort - 1 });
    }
  }

  // Cas Réussite Automatique (sans lancer de dés)
  if (autoSuccess && !hasAdversite && dd > 0 && totalScore >= dd) {
    const dr = { key: "standard", label: "Réussite Standard (Automatique)", css: "bdl-dr-standard", multiplier: 1, isSuccess: true };
    const html = renderActionChatCard({
      title,
      subtitle,
      formulaText: `Valeur ${totalScore} ≥ DD ${dd}`,
      total: totalScore,
      dd,
      dr,
      tags: [...tags, "Réussite Auto"],
      footerHtml
    });
    await ChatMessage.create({
      speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
      content: html
    });
    return { roll: null, dr, total: totalScore };
  }

  const modeMarqueNoire = Boolean(game.settings.get(SYSTEM_ID, "modeMarqueNoire"));
  const poissard = Boolean(actor?.system?.derived?.poissard);
  const formula = buildMoteur3dFormula(dieFaces, totalScore, {
    fortune: hasFortune,
    adversite: hasAdversite,
    modeMarqueNoire
  });

  const roll = new Roll(formula);
  await roll.evaluate();

  const dr = evaluateDegreeOfSuccess(roll, dd, dieFaces, { poissard });

  const diceChips = roll.dice.map(d => {
    const fl = (d.options?.flavor || "base").toLowerCase();
    const val = d.results?.[0]?.result ?? 0;
    const cls = fl === "fortune" ? "bdl-die-fortune" : (fl === "adversite" ? "bdl-die-adversite" : "bdl-die-base");
    const sym = fl === "fortune" ? "▲" : (fl === "adversite" ? "▼" : "");
    return `<span class="bdl-die-chip ${cls}">${sym}d${d.faces}: <strong>${val}</strong></span>`;
  }).join("");

  const allTags = [...tags];
  if (modeMarqueNoire && hasAdversite) allTags.push("Marque Noire");
  if (spendFortune) allTags.push("-1 Fortune");
  if (soutien > 0) allTags.push(`Soutien +${soutien}`);
  if (bonusFixe !== 0) allTags.push(`Mod ${bonusFixe > 0 ? "+" : ""}${bonusFixe}`);

  const html = renderActionChatCard({
    title,
    subtitle,
    formulaText: formula,
    diceChips,
    total: roll.total,
    dd,
    dr,
    tags: allTags,
    footerHtml
  });

  await roll.toMessage({
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
    content: html
  });

  return { roll, dr, total: roll.total };
}

/**
 * Rendu HTML standardisé des cartes de tchat ATHOS.
 */
export function renderActionChatCard({
  title,
  subtitle = "",
  formulaText = "",
  diceChips = "",
  total,
  dd = 0,
  dr = null,
  tags = [],
  footerHtml = ""
}) {
  const tagsHtml = tags.length
    ? `<div class="bdl-card-tags">${tags.map(t => `<span class="bdl-tag">${t}</span>`).join("")}</div>`
    : "";

  return `
    <div class="bdl-chat-card">
      <div class="bdl-card-header">
        <div class="bdl-card-title">${title}</div>
        ${subtitle ? `<div class="bdl-card-subtitle">${subtitle}</div>` : ""}
      </div>
      ${tagsHtml}
      <div class="bdl-card-body">
        ${diceChips ? `<div class="bdl-dice-row">${diceChips}</div>` : ""}
        <div class="bdl-result-row">
          <div class="bdl-total-box">
            <span class="bdl-total-label">TOTAL</span>
            <span class="bdl-total-value">${total}</span>
          </div>
          ${dd > 0 ? `<div class="bdl-dd-box"><span class="bdl-dd-label">DD</span><span class="bdl-dd-value">${dd}</span></div>` : ""}
        </div>
        ${formulaText ? `<div class="bdl-formula-hint">${formulaText}</div>` : ""}
        ${dr ? `<div class="bdl-dr-banner ${dr.css}">${dr.label}</div>` : ""}
      </div>
      ${footerHtml ? `<div class="bdl-card-footer">${footerHtml}</div>` : ""}
    </div>
  `;
}

/**
 * Raccourci pour publier un message simple thématisé ATHOS.
 */
export async function postSimpleChatCard(actor, title, bodyHtml, { whisperGM = false } = {}) {
  const content = `
    <div class="bdl-chat-card">
      <div class="bdl-card-header">
        <div class="bdl-card-title">${title}</div>
      </div>
      <div class="bdl-card-body bdl-card-text">${bodyHtml}</div>
    </div>
  `;
  const msgData = {
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
    content
  };
  if (whisperGM) {
    msgData.whisper = ChatMessage.getWhisperRecipients("GM").map(u => u.id);
  }
  return ChatMessage.create(msgData);
}
