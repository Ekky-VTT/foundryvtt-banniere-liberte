import {
  norm,
  cleanSpaces,
  joinHyphenatedText,
  parseFrInt,
  titleCaseFr,
  isAllCapsHeading,
  findPageIndex,
  getLinesRange,
  toHtmlParagraph
} from "../text-utils.mjs";

const ATTRIBUT_MAP = [
  { key: "caractere", re: /\bcaract[eè]re\b/i },
  { key: "discernement", re: /\bdiscernement\b/i },
  { key: "maitrise", re: /\bma[iî]trise\b/i },
  { key: "prestance", re: /\bprestance\b/i },
  { key: "robustesse", re: /\brobustesse\b/i },
  { key: "vigueur", re: /\bvigueur\b/i },
  { key: "fortune", re: /\bfortune\b/i }
];

const SECONDAIRE_MAP = [
  { key: "resPhys", re: /r[eé]sistance\s+physique/i },
  { key: "resMent", re: /r[eé]sistance\s+mentale/i },
  { key: "esquive", re: /bonus\s+d['’]esquive/i },
  { key: "aplomb", re: /\baplomb\b/i },
  { key: "sb", re: /seuil\s+de\s+blessure/i },
  { key: "carrure", re: /\bcarrure\b/i },
  { key: "rapidite", re: /\brapidit[eé]\b/i },
  { key: "pv", re: /points?\s+de\s+vie/i },
  { key: "rdc", re: /r[eé]serve\s+de\s+derni[eè]re\s+chance/i }
];

const CAPACITE_NAMES = [
  "Commandement", "Esprit critique", "Intimidation", "Pilotage", "Provocation", "Rhétorique",
  "Artillerie", "Médecine", "Navigation spatiale", "Observation", "Réparation", "Systèmes",
  "Acrobatie", "Armes à distance", "Armes de mêlée", "Dextérité", "Fabrication", "Mécanique",
  "Charme", "Déguisement", "Discrétion", "Divertissement", "Fascination", "Marchandage",
  "Armure légère", "Armure lourde", "Débrouille", "Déplacements en apesanteur", "Endurance", "Immunité",
  "Charge", "Effort", "Escalade", "Lancer", "Musculation", "Réflexes"
];

/**
 * Infère automatiquement les modificateurs structurés (attributs, secondaires, ▲/▼, budget)
 * depuis la phrase "Effet : ..." d'une Origine, d'un Antécédent ou d'un Trait.
 */
function inferModifiersFromEffectText(effectText, fullText = "") {
  const mods = {
    attributs: { caractere: 0, discernement: 0, maitrise: 0, prestance: 0, robustesse: 0, vigueur: 0, fortune: 0 },
    secondaires: { pv: 0, rdc: 0, carrure: 0, rapidite: 0, resPhys: 0, esquive: 0, resMent: 0, aplomb: 0, sb: 0 },
    fortuneAttributs: [],
    adversiteAttributs: [],
    fortuneCapacites: [],
    adversiteCapacites: [],
    budgetCapacites: 0,
    prime: 0
  };
  const txt = cleanSpaces(effectText || "");
  if (!txt) return mods;

  // Modificateurs chiffrés d'Attributs ("modificateur de +1 à sa Maîtrise", "perd 1 point de Robustesse", "+1 en Vigueur")
  for (const attr of ATTRIBUT_MAP) {
    const patterns = [
      new RegExp(`([+-]\\s*\\d+)\\s+(?:points?\\s+)?(?:[àa]\\s+(?:sa|son|la|le|leur)\\s+|en\\s+)${attr.re.source}`, "i"),
      new RegExp(`${attr.re.source}\\s*([+-]\\s*\\d+)`, "i")
    ];
    for (const re of patterns) {
      const m = txt.match(re);
      if (m) {
        mods.attributs[attr.key] = parseFrInt(m[1], 0);
        break;
      }
    }
  }

  // Modificateurs chiffrés de Secondaires ("+2 à sa Résistance Physique", "Seuil de Blessure +4", "Bonus d'Esquive -2")
  for (const sec of SECONDAIRE_MAP) {
    const patterns = [
      new RegExp(`([+-]\\s*\\d+)\\s+(?:points?\\s+)?(?:[àa]\\s+(?:sa|son|la|le|ses)\\s+)?${sec.re.source}`, "i"),
      new RegExp(`${sec.re.source}[^.;]{0,25}?([+-]\\s*\\d+)`, "i")
    ];
    for (const re of patterns) {
      const m = txt.match(re);
      if (m) {
        mods.secondaires[sec.key] = parseFrInt(m[1], 0);
        break;
      }
    }
  }

  // Budget Capacités à la création ("ne dispose que de 8 points pour acheter des Capacités" / "2 points supplémentaires pour acquérir des Capacités")
  const capOnlyMatch = txt.match(/ne\s+dispose\s+que\s+de\s+(\d+)\s+points?\s+pour\s+(?:acheter|acqu[eé]rir)\s+des\s+capacit[eé]s/i);
  if (capOnlyMatch) {
    mods.budgetCapacites = parseFrInt(capOnlyMatch[1], 10) - 10;
  }
  const capExtraMatch = txt.match(/(\d+)\s+points?\s+suppl[eé]mentaires?\s+pour\s+(?:acheter|acqu[eé]rir)\s+des\s+capacit[eé]s/i);
  if (capExtraMatch) {
    mods.budgetCapacites = parseFrInt(capExtraMatch[1], 0);
  }

  // Prime mentionnée dans le texte (ex: Shâhmârâne 10 000 ¤)
  const primeMatch = (fullText || txt).match(/prime\s+d['’]un\s+montant\s+de\s+([\d\s\u00A0\u2009\u202F]+)\s*¤/i);
  if (primeMatch) {
    mods.prime = parseFrInt(primeMatch[1], 0);
  }

  // Découpe en propositions pour associer ▲ Fortune / ▼ Adversité sans croiser les phrases
  const clauses = txt.split(/[.;]/);
  for (const clause of clauses) {
    const isFort = /d[eé]\s+de\s+fortune/i.test(clause);
    const isAdv = /d[eé]\s+d['’]adversit[eé]/i.test(clause);
    if (!isFort && !isAdv) continue;

    // Attributs ciblés (ex: "sur toute action liée à l'Attribut Vigueur" / "sur ses actions de Prestance")
    if (/(?:attribut|toutes?\s+(?:ses\s+|les\s+)?actions)/i.test(clause)) {
      for (const attr of ATTRIBUT_MAP) {
        if (attr.key === "fortune") continue;
        if (attr.re.test(clause)) {
          if (isFort && !mods.fortuneAttributs.includes(attr.key)) mods.fortuneAttributs.push(attr.key);
          if (isAdv && !mods.adversiteAttributs.includes(attr.key)) mods.adversiteAttributs.push(attr.key);
        }
      }
    }

    // Capacités ciblées (ex: "sur ses Jets de Pilotage", "en Mécanique et Réparation")
    const nClause = norm(clause);
    for (const capName of CAPACITE_NAMES) {
      if (nClause.includes(norm(capName))) {
        if (isFort && !mods.fortuneCapacites.includes(capName)) mods.fortuneCapacites.push(capName);
        if (isAdv && !mods.adversiteCapacites.includes(capName)) mods.adversiteCapacites.push(capName);
      }
    }
  }

  return mods;
}

/**
 * Découpe un ensemble de lignes en blocs { rawTitle, bodyLines } basés sur les titres MAJUSCULES suivis de "Coût :".
 */
function splitCostBlocks(lines) {
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = cleanSpaces(lines[i]);
    if (!isAllCapsHeading(line)) continue;
    // Vérifie qu'une des 3 lignes suivantes commence par "Coût :"
    let costLineIdx = -1;
    for (let j = i + 1; j <= Math.min(lines.length - 1, i + 3); j++) {
      if (/^Co[uû]t\s*:/i.test(cleanSpaces(lines[j]))) {
        costLineIdx = j;
        break;
      }
    }
    if (costLineIdx < 0) continue;

    // Fin du bloc = prochain titre suivi de "Coût :"
    let endIdx = lines.length;
    for (let k = costLineIdx + 1; k < lines.length; k++) {
      if (isAllCapsHeading(lines[k])) {
        let hasCostNext = false;
        for (let m = k + 1; m <= Math.min(lines.length - 1, k + 3); m++) {
          if (/^Co[uû]t\s*:/i.test(cleanSpaces(lines[m]))) { hasCostNext = true; break; }
        }
        if (hasCostNext) { endIdx = k; break; }
      }
    }

    const titleLines = lines.slice(i, costLineIdx);
    const rawTitle = cleanSpaces(titleLines.join(" "));
    const bodyLines = lines.slice(costLineIdx, endIdx).filter(l => !/^\d{1,3}$/.test(cleanSpaces(l)));
    blocks.push({ rawTitle, bodyLines });
    i = endIdx - 1;
  }
  return blocks;
}

function extractEffectSegment(joinedBody) {
  const m = joinedBody.match(/Effets?\s*:\s*(.*)$/i);
  return m ? cleanSpaces(m[1]) : "";
}

function extractGrantedCapacities(effectText) {
  const granted = [];
  const choices = [];
  const nEff = norm(effectText);

  // Cas choix "Capacité X ou Y au rang 1"
  const choiceMatch = effectText.match(/Capacit[eé]\s+([^,;]+?)\s+ou\s+([^,;]+?)\s+au\s+rang\s+1/i);
  if (choiceMatch) {
    const c1 = CAPACITE_NAMES.find(c => norm(choiceMatch[1]).includes(norm(c)));
    const c2 = CAPACITE_NAMES.find(c => norm(choiceMatch[2]).includes(norm(c)));
    if (c1) choices.push(c1);
    if (c2) choices.push(c2);
  }

  for (const cap of CAPACITE_NAMES) {
    if (choices.includes(cap)) continue;
    const nCap = norm(cap);
    if (nEff.includes(nCap) && /au\s+rang\s+1|commence/i.test(effectText)) {
      granted.push(cap);
    }
  }
  return { granted, choices };
}

/**
 * Parse les Origines (chapitre Traits → Origines).
 */
export function parseOrigines(pages) {
  const startPage = findPageIndex(pages, /^Origines$/m, 160);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /^Ant[eé]c[eé]dents$/m, startPage) || (startPage + 5);
  const lines = getLinesRange(pages, startPage, endPage);

  // Démarre au titre "Origines" et coupe avant "Antécédents"
  const startIdx = Math.max(0, lines.findIndex(l => /^Origines$/i.test(l)));
  const cutIdx = lines.findIndex((l, idx) => idx > startIdx && /^Ant[eé]c[eé]dents$/i.test(l));
  const slice = lines.slice(startIdx, cutIdx > startIdx ? cutIdx : undefined);
  const blocks = splitCostBlocks(slice);

  return blocks.map(b => {
    const name = titleCaseFr(b.rawTitle);
    const costLine = b.bodyLines[0] || "";
    const cout = /aucun/i.test(costLine) ? 0 : parseFrInt(costLine, 2);
    const fullText = joinHyphenatedText(b.bodyLines.slice(1));
    const effectText = extractEffectSegment(fullText);
    const modifiers = inferModifiersFromEffectText(effectText, fullText);
    const { granted } = extractGrantedCapacities(effectText);
    const nName = norm(name);

    return {
      name,
      type: "origine",
      img: "icons/svg/aura.svg",
      system: {
        cout,
        estAutomo: nName.includes("automo"),
        estShahmarane: nName.includes("shahmarane"),
        capacitesOffertes: granted,
        modifiers,
        description: toHtmlParagraph(fullText)
      }
    };
  });
}

/**
 * Parse les Antécédents criminels.
 */
export function parseAntecedents(pages) {
  const startPage = findPageIndex(pages, /^Ant[eé]c[eé]dents$/m, 165);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /^Traits\s+positifs$/m, startPage) || (startPage + 6);
  const lines = getLinesRange(pages, startPage, endPage);

  const startIdx = Math.max(0, lines.findIndex(l => /^Ant[eé]c[eé]dents$/i.test(l)));
  const cutIdx = lines.findIndex((l, idx) => idx > startIdx && /^Traits\s+positifs$/i.test(l));
  const slice = lines.slice(startIdx, cutIdx > startIdx ? cutIdx : undefined);
  const blocks = splitCostBlocks(slice);

  return blocks.map(b => {
    const name = titleCaseFr(b.rawTitle);
    const joinedAll = joinHyphenatedText(b.bodyLines);
    const cout = parseFrInt(b.bodyLines[0] || "", 1);
    const primeMatch = joinedAll.match(/Prime\s*:\s*([\d\s\u00A0\u2009\u202F]+)\s*¤/i);
    const prime = primeMatch ? parseFrInt(primeMatch[1], 0) : 0;

    // Retire les en-têtes Coût / Prime du texte descriptif
    const descLines = b.bodyLines.filter(l => !/^(Co[uû]t|Prime)\s*:/i.test(l));
    const fullText = joinHyphenatedText(descLines);
    const effectText = extractEffectSegment(fullText);
    const modifiers = inferModifiersFromEffectText(effectText, fullText);
    const { granted, choices } = extractGrantedCapacities(effectText);

    const budgetMatch = fullText.match(/budget\s+de\s+d[eé]part[^.\d]{0,30}(\d+)\s*¤/i);
    const budgetDepartFixe = budgetMatch ? parseFrInt(budgetMatch[1], 0) : 0;

    return {
      name,
      type: "antecedent",
      img: "icons/svg/skull.svg",
      system: {
        cout,
        prime,
        automoUniquement: /r[eé]serv[eé]\s+aux\s+personnages?\s+automos/i.test(fullText),
        budgetDepartFixe,
        capacitesOffertes: granted,
        capaciteChoix: choices,
        modifiers,
        description: toHtmlParagraph(fullText)
      }
    };
  });
}

/**
 * Parse les Traits positifs et négatifs avec extraction automatique des modificateurs.
 */
export function parseTraits(pages) {
  const posStart = findPageIndex(pages, /Traits\s+positifs/i, 150);
  if (posStart < 0) return [];
  const negStart = findPageIndex(pages, /Traits\s+n[eé]gatifs/i, posStart);
  const capStart = findPageIndex(pages, /Capacit[eé]s\s+li[eé]es\s+au\s+Caract[eè]re/i, negStart > 0 ? negStart : posStart);
  const endPage = capStart > 0 ? capStart : (posStart + 20);

  const lines = getLinesRange(pages, posStart, endPage);
  const idxPos = Math.max(0, lines.findIndex(l => /^Traits\s+positifs$/i.test(l)));
  const idxNeg = lines.findIndex((l, i) => i > idxPos && /^Traits\s+n[eé]gatifs$/i.test(l));
  const idxEnd = lines.findIndex((l, i) => i > Math.max(idxPos, idxNeg) && /^G[eé]n[eé]ralit[eé]s$/i.test(l));

  const posSlice = lines.slice(idxPos, idxNeg > idxPos ? idxNeg : (idxEnd > idxPos ? idxEnd : undefined));
  const negSlice = idxNeg > idxPos ? lines.slice(idxNeg, idxEnd > idxNeg ? idxEnd : undefined) : [];

  const buildTraits = (slice, categorie) => {
    return splitCostBlocks(slice).map(b => {
      const name = titleCaseFr(b.rawTitle);
      const costLine = b.bodyLines[0] || "";
      const rawCout = /automatiquement|aucun/i.test(costLine) ? 0 : parseFrInt(costLine, 0);
      const cout = categorie === "negatif" ? -Math.abs(rawCout) : Math.abs(rawCout);
      const fullText = joinHyphenatedText(b.bodyLines.slice(1));
      const effectText = extractEffectSegment(fullText);
      const modifiers = inferModifiersFromEffectText(effectText, fullText);

      // Paramètre éventuel entre parenthèses dans le titre (ex: "Addiction (substance)")
      const paramMatch = name.match(/\(([^)]+)\)/);
      const parametre = paramMatch ? paramMatch[1] : "";

      return {
        name,
        type: "trait",
        img: categorie === "negatif" ? "icons/svg/downgrade.svg" : "icons/svg/upgrade.svg",
        system: {
          categorie,
          cout,
          parametre,
          cleMecanique: norm(name.replace(/\([^)]*\)/g, "")),
          modifiers,
          description: toHtmlParagraph(fullText)
        }
      };
    });
  };

  return [
    ...buildTraits(posSlice, "positif"),
    ...buildTraits(negSlice, "negatif")
  ];
}

/**
 * Parse les 36 Capacités groupées par Attribut lié.
 */
export function parseCapacites(pages) {
  const startPage = findPageIndex(pages, /Capacit[eé]s\s+li[eé]es\s+au\s+Caract[eè]re/i, 180);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /Cat[eé]gories\s+de\s+vaisseaux/i, startPage) || (startPage + 25);
  const lines = getLinesRange(pages, startPage, endPage);

  const results = [];
  let currentAttr = "caractere";

  for (let i = 0; i < lines.length; i++) {
    const line = cleanSpaces(lines[i]);

    // Détection changement de section Attribut
    const secMatch = line.match(/^Capacit[eé]s\s+li[eé]es\s+(?:au|[àa]\s+la)\s+(.+)$/i);
    if (secMatch) {
      const found = ATTRIBUT_MAP.find(a => a.re.test(secMatch[1]));
      if (found) currentAttr = found.key;
      continue;
    }

    if (!isAllCapsHeading(line)) continue;
    // Une Capacité est suivie (dans les 5 lignes suivantes, car certaines ont un bloc "Restriction :") de "Capacité Active." ou "Capacité Passive."
    let typeMatch = null;
    for (let j = i + 1; j <= Math.min(lines.length - 1, i + 5); j++) {
      const cand = cleanSpaces(lines[j]);
      if (isAllCapsHeading(cand)) break;
      const tm = cand.match(/^Capacit[eé]\s+(Active|Passive)\b/i);
      if (tm) { typeMatch = tm; break; }
    }
    if (!typeMatch) continue;

    const passif = typeMatch[1].toLowerCase() === "passive";
    const name = titleCaseFr(line);

    let endIdx = lines.length;
    for (let k = i + 2; k < lines.length; k++) {
      if (/^Capacit[eé]s\s+li[eé]es/i.test(lines[k])) { endIdx = k; break; }
      if (isAllCapsHeading(lines[k])) {
        let isNextCap = false;
        for (let m = k + 1; m <= Math.min(lines.length - 1, k + 5); m++) {
          if (isAllCapsHeading(lines[m])) break;
          if (/^Capacit[eé]\s+(Active|Passive)\b/i.test(cleanSpaces(lines[m]))) { isNextCap = true; break; }
        }
        if (isNextCap) { endIdx = k; break; }
      }
    }

    const bodyLines = lines.slice(i + 1, endIdx).filter(l => !/^\d{1,3}$/.test(cleanSpaces(l)));
    const fullText = joinHyphenatedText(bodyLines);

    results.push({
      name,
      type: "capacite",
      img: passif ? "icons/svg/shield.svg" : "icons/svg/dice-target.svg",
      system: {
        valeur: 1,
        attributLie: currentAttr,
        passif,
        fortune: false,
        adversite: false,
        specialisation: "",
        deplombe: false,
        description: toHtmlParagraph(fullText)
      }
    });
    i = endIdx - 1;
  }

  return results;
}
