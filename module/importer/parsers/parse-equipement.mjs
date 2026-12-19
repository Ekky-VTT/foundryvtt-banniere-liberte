import {
  norm,
  cleanSpaces,
  dehyphenateInline,
  parseFrInt,
  extractBulletDescriptions,
  findPageIndex,
  findTableDataStart,
  getLinesRange,
  toHtmlParagraph
} from "../text-utils.mjs";

const CAPACITE_TOKEN_RE = "(?:Commandement|Esprit\\s+critique|Intimidation|Pilotage|Provocation|Rh[eé]torique|Artillerie|M[eé]decine|Navigation\\s+spatiale|Observation|R[eé]paration|Syst[eè]mes|Acrobatie|Armes\\s+[àa]\\s+distance|Armes\\s+de\\s+m[eê]l[eé]e|Dext[eé]rit[eé]|Fabrication|M[eé]canique|Charme|D[eé]guisement|Discr[eé]tion|Divertissement|Fascination|Marchandage|Armure\\s+l[eé]g[eè]re|Armure\\s+lourde|D[eé]brouille|D[eé]placements?\\s+en\\s+apesanteur|Endurance|Immunit[eé]|Charge|Effort|Escalade|Lancer|Musculation|R[eé]flexes|—)";

/**
 * Regroupe les lignes d'un tableau (à partir de la ligne suivant l'en-tête "Coût (en ¤)")
 * en entrées complètes se terminant par "<Comp.> <Coût|—>".
 */
function mergeTableRows(lines) {
  const start = findTableDataStart(lines);
  if (start < 0) return [];
  const rows = [];
  let buf = [];
  // Fin de ligne : <Comp. 1-2 chiffres non précédé d'un '+'> <Coût en chiffres ou '—'>
  const endTwoNums = /(?:^|[^+])\s(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+|—)$/;

  for (let i = start; i < lines.length; i++) {
    const line = cleanSpaces(lines[i]);
    if (!line || /^\d{1,3}$/.test(line)) continue;
    if (/^[•●▪]/.test(line)) break; // Fin du tableau → descriptions à puces
    if (/^(Variantes|Exemples?\s*:|Remarque|Note\s*:|\*)/i.test(line)) break;
    // Ignore un éventuel en-tête de tableau répété après un saut de page
    if (line.includes("¤") && line.length < 25) { buf = []; continue; }

    buf.push(line);
    const joined = dehyphenateInline(buf.join(" "));
    if (endTwoNums.test(joined)) {
      rows.push(joined);
      buf = [];
    }
  }
  return rows;
}

function findDescription(descMap, name) {
  const key = norm(name);
  if (descMap.has(key)) return descMap.get(key);
  // Essai sans variante entre parenthèses ou "de poche"
  const shortKey = key.replace(/\s*\([^)]*\)/g, "").replace(/\s+de poche$/, "").trim();
  if (descMap.has(shortKey)) return descMap.get(shortKey);
  for (const [k, v] of descMap.entries()) {
    if (key.startsWith(k) || k.startsWith(key)) return v;
  }
  return "";
}

function sliceBetweenHeadings(lines, startRe, endRe) {
  const s = lines.findIndex(l => startRe.test(cleanSpaces(l)));
  if (s < 0) return [];
  const e = endRe ? lines.findIndex((l, idx) => idx > s && endRe.test(cleanSpaces(l))) : -1;
  return lines.slice(s + 1, e > s ? e : undefined);
}

/**
 * Parse les 5 catégories d'armes personnelles + munitions.
 */
export function parseArmes(pages) {
  const startPage = findPageIndex(pages, /ARMES\s+[ÀA]\s+[ÉE]NERGIE/i, 280);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /ARMURES\s+L[ÉE]G[ÈE]RES/i, startPage) || (startPage + 16);
  const lines = getLinesRange(pages, startPage, endPage);

  const sections = [
    { sousType: "energie", start: /^ARMES\s+[ÀA]\s+[ÉE]NERGIE$/i, end: /^ARMES\s+[ÀA]\s+PROJECTILES$/i, ammo: "aucune" },
    { sousType: "projectile", start: /^ARMES\s+[ÀA]\s+PROJECTILES$/i, end: /^ARMES\s+[ÀA]\s+MUNITIONS\s+EXPLOSIVES$/i, ammo: "chargeur" },
    { sousType: "explosive", start: /^ARMES\s+[ÀA]\s+MUNITIONS\s+EXPLOSIVES$/i, end: /^Armes\s+de\s+Jet$/i, ammo: "explosive" },
    { sousType: "jet", start: /^Armes\s+de\s+Jet$/i, end: /^Armes\s+de\s+M[êe]l[ée]e$/i, ammo: "aucune" },
    { sousType: "melee", start: /^Armes\s+de\s+M[êe]l[ée]e$/i, end: /^Munitions$/i, ammo: "aucune" }
  ];

  const items = [];
  for (const sec of sections) {
    const secLines = sliceBetweenHeadings(lines, sec.start, sec.end);
    if (!secLines.length) continue;
    const descMap = extractBulletDescriptions(secLines);

    // Trouve les lignes contenant un Code de Dégâts ("1d8", "1d8 + 2", "—") suivies de Comp. + Coût (ou —)
    const rows = mergeTableRows(secLines);
    for (const row of rows) {
      // Regex générique : <Nom> <CD ou —> [<Effets...> [<Portée>]] <Comp> <Coût ou —>
      const m = row.match(/^(.+?)\s+(1d8(?:\s*\+\s*(?:\d+|Vigueur))?|—)(?:\s+(.*?))?\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+|—)$/i);
      if (!m) continue;
      const name = cleanSpaces(m[1]);
      if (!name || name.length > 55 || /^(variante|exemple)/i.test(name)) continue;

      const cd = m[2] === "—" ? "0" : cleanSpaces(m[2]).replace(/\s+/g, "");
      let middle = cleanSpaces(m[3] || "");
      const complexite = parseFrInt(m[4], 10);
      const prix = m[5] === "—" ? 0 : parseFrInt(m[5], 0);

      // Extrait la portée éventuelle en fin de la partie centrale ("50 - 100", "min. 300 - 600")
      let porteeMin = 0, porteeMoy = 0, porteeMax = 0;
      const pMatch = middle.match(/(?:min\.?\s*(\d+)\s*[-–/]\s*)?(\d+)\s*[-–/]\s*(\d+)\s*$/i);
      if (pMatch) {
        porteeMin = pMatch[1] ? parseFrInt(pMatch[1], 0) : 0;
        porteeMoy = parseFrInt(pMatch[2], 0);
        porteeMax = parseFrInt(pMatch[3], 0);
        middle = cleanSpaces(middle.slice(0, pMatch.index));
      }

      const effet = middle === "—" ? "" : middle;
      const desc = findDescription(descMap, name);
      const combined = `${effet} ${desc}`;
      const is2M = /\(2M\)|deux\s+mains/i.test(combined) || sec.sousType === "explosive";
      const nonLethal = /non\s+l[eé]tal/i.test(combined);

      // Nombre de tirs avant rechargement (ex: "6 tirs", "10 coups", "3 tirs")
      let tirsMax = 0;
      const tirsMatch = combined.match(/(\d+)\s*(?:tirs?|coups?|balles?|charges?)/i);
      if ((sec.sousType === "projectile" || sec.sousType === "explosive") && tirsMatch) {
        tirsMax = parseFrInt(tirsMatch[1], 0);
      }

      items.push({
        name,
        type: "arme",
        img: sec.sousType === "melee" ? "icons/svg/sword.svg" : "icons/svg/target.svg",
        system: {
          sousType: sec.sousType,
          cd,
          mains: is2M ? "2M" : "1M",
          nonLethal,
          porteeMin,
          porteeMoy,
          porteeMax,
          typeMunition: sec.ammo,
          tirsMax,
          tirsActuels: tirsMax,
          complexite,
          prix,
          effet,
          description: toHtmlParagraph(desc)
        }
      });
    }
  }
  return items;
}

/**
 * Parse les Armures légères, Armures lourdes et Accessoires.
 */
export function parseArmuresEtAccessoires(pages) {
  const startPage = findPageIndex(pages, /ARMURES\s+L[ÉE]G[ÈE]RES/i, 290);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /OBJETS\s+ACTIVABLES/i, startPage) || (startPage + 12);
  const lines = getLinesRange(pages, startPage, endPage);

  const items = [];

  // Armures légères & lourdes
  const armorSections = [
    { cat: "legere", start: /^ARMURES\s+L[ÉE]G[ÈE]RES$/i, end: /^ARMURES\s+LOURDES$/i },
    { cat: "lourde", start: /^ARMURES\s+LOURDES$/i, end: /^ACCESSOIRES$/i }
  ];

  for (const sec of armorSections) {
    const secLines = sliceBetweenHeadings(lines, sec.start, sec.end);
    const descMap = extractBulletDescriptions(secLines);
    const rows = mergeTableRows(secLines);

    for (const row of rows) {
      const m = row.match(/^(.+?)\s+(R[eé]s\.?\s*Phys\.?\s*\+\s*\d+|—)\s+(.*?)\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+)$/i);
      if (!m) continue;
      const name = cleanSpaces(m[1]);
      if (!name || name.length > 50) continue;

      const cp = m[2] === "—" ? 0 : parseFrInt(m[2], 0);
      const effet = m[3] === "—" ? "" : cleanSpaces(m[3]);
      const complexite = parseFrInt(m[4], 10);
      const prix = parseFrInt(m[5], 0);
      const desc = findDescription(descMap, name);
      const combined = `${effet} ${desc}`;

      const rapMatch = effet.match(/Rapidit[eé]\s*([+-]\s*\d+)/i);
      const carMatch = effet.match(/Carrure\s*([+-]\s*\d+)/i);
      const estScaphandre = /scaphandre/i.test(name);
      const isMeca = /automos?\s+et\s+cyborgs?|rev[eê]tement|cuirasse/i.test(combined);

      items.push({
        name,
        type: "armure",
        img: "icons/svg/shield.svg",
        system: {
          categorie: sec.cat,
          cp,
          modRapidite: rapMatch ? parseFrInt(rapMatch[1], 0) : 0,
          modCarrure: carMatch ? parseFrInt(carMatch[1], 0) : 0,
          restriction: isMeca ? "mecanique" : "tous",
          estScaphandre,
          oxygeneActuel: estScaphandre ? 2 : 0,
          oxygeneMax: estScaphandre ? 2 : 0,
          complexite,
          prix,
          effet,
          description: toHtmlParagraph(desc)
        }
      });
    }
  }

  // Accessoires (format tableau : <Nom> <Rés. Phys. + N | —> <Effets | —> <Comp.> <Coût>)
  const accLines = sliceBetweenHeadings(lines, /^ACCESSOIRES$/i, null);
  const accDescMap = extractBulletDescriptions(accLines);
  const accRows = mergeTableRows(accLines);
  for (const row of accRows) {
    const m = row.match(/^(.+?)\s+(R[eé]s\.?\s*Phys\.?\s*\+\s*\d+|—)(?:\s+(.*?))?\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+|—)$/i);
    if (!m) continue;
    const name = cleanSpaces(m[1]);
    if (!name || name.length > 55) continue;
    const cp = m[2] === "—" ? 0 : parseFrInt(m[2], 0);
    const effet = !m[3] || m[3] === "—" ? "" : cleanSpaces(m[3]);
    const complexite = parseFrInt(m[4], 10);
    const prix = m[5] === "—" ? 0 : parseFrInt(m[5], 0);
    const desc = findDescription(accDescMap, name);
    const combined = `${effet} ${desc}`;

    const rapMatch = effet.match(/Rapidit[eé]\s*([+-]\s*\d+)/i);
    const carMatch = effet.match(/Carrure\s*([+-]\s*\d+)/i);
    const estScaphandre = /scaphandre/i.test(name);
    const doubleInventaire = /double\s+(?:donc\s+)?(?:le\s+nombre\s+de\s+|les\s+)cases/i.test(combined);

    items.push({
      name,
      type: "accessoire",
      img: "icons/svg/item-bag.svg",
      system: {
        cp,
        modRapidite: rapMatch ? parseFrInt(rapMatch[1], 0) : 0,
        modCarrure: carMatch ? parseFrInt(carMatch[1], 0) : 0,
        doubleInventaire,
        estScaphandre,
        oxygeneActuel: estScaphandre ? 2 : 0,
        oxygeneMax: estScaphandre ? 2 : 0,
        complexite,
        prix,
        effet,
        description: toHtmlParagraph(desc)
      }
    });
  }

  return items;
}

/**
 * Parse Munitions, Objets activables, Consommables, Matériel et Carburants.
 */
export function parseEquipementDivers(pages) {
  const items = [];

  // 1. Munitions (p. 313)
  const munPage = findPageIndex(pages, /^Munitions$/m, 290);
  if (munPage > 0) {
    const munLines = getLinesRange(pages, munPage, munPage + 1);
    const rows = mergeTableRows(sliceBetweenHeadings(munLines, /^Munitions$/i, /^ARMURES/i));
    for (const row of rows) {
      const m = row.match(/^(Chargeur|Munition\s+explosive)\s+(.*?)\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+)$/i);
      if (!m) continue;
      const name = cleanSpaces(m[1]);
      items.push({
        name,
        type: "munition",
        img: "icons/svg/bullseye.svg",
        system: {
          typeMunition: /explosiv/i.test(name) ? "explosive" : "chargeur",
          quantite: 5,
          complexite: parseFrInt(m[3], 14),
          prix: parseFrInt(m[4], 20),
          effet: cleanSpaces(m[2])
        }
      });
    }
  }

  // 2. Activables, Consommables, Matériel, Carburants
  const startPage = findPageIndex(pages, /OBJETS\s+ACTIVABLES/i, 305);
  if (startPage < 0) return items;
  const endPage = findPageIndex(pages, /G[ÉE]N[ÉE]RATEURS\s+D['’]INTERSCISSION/i, startPage) || (startPage + 14);
  const lines = getLinesRange(pages, startPage, endPage);

  // Activables
  const actLines = sliceBetweenHeadings(lines, /^OBJETS\s+ACTIVABLES$/i, /^CONSOMMABLES$/i);
  const actDescMap = extractBulletDescriptions(actLines);
  const actRowRe = new RegExp(`^(.+?)\\s+(${CAPACITE_TOKEN_RE})(?:\\s+(.*?))?\\s+(\\d{1,2})\\s+([\\d\\s\\u00A0\\u2009\\u202F]+|—)$`, "i");
  for (const row of mergeTableRows(actLines)) {
    const m = row.match(actRowRe);
    if (!m) continue;
    const name = cleanSpaces(m[1]);
    const cap = m[2] === "—" ? "Systèmes" : cleanSpaces(m[2]);
    const effet = !m[3] || m[3] === "—" ? "" : cleanSpaces(m[3]);
    const desc = findDescription(actDescMap, name);
    const carMatch = `${effet} ${desc}`.match(/Carrure\s*\+\s*(\d+)/i);
    items.push({
      name,
      type: "activable",
      img: "icons/svg/lightning.svg",
      system: {
        capaciteLiee: cap,
        complexite: parseFrInt(m[4], 12),
        prix: m[5] === "—" ? 0 : parseFrInt(m[5], 0),
        modCarrure: carMatch ? parseFrInt(carMatch[1], 0) : 0,
        effet,
        description: toHtmlParagraph(desc)
      }
    });
  }

  // Consommables (<Nom> <Effets> <Tox.|—> <Pouv. Addict.|—> <Usages|—> <Comp.> <Coût>)
  const conLines = sliceBetweenHeadings(lines, /^CONSOMMABLES$/i, /^MAT[ÉE]RIEL$/i);
  const conDescMap = extractBulletDescriptions(conLines);
  for (const row of mergeTableRows(conLines)) {
    const m = row.match(/^(.+?)\s+(\d+|—)\s+(\d+|—)\s+(\d+|—)\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+|—)$/);
    if (!m) continue;
    const left = cleanSpaces(m[1]);
    let name = left, effet = "";
    // Cherche la clé de description correspondante en préfixe (en priorité la plus longue)
    const keys = [...conDescMap.keys()].sort((a, b) => b.length - a.length);
    for (const key of keys) {
      if (norm(left).startsWith(key)) {
        // Inclut un éventuel suffixe "(bouteille)" ou "(verre)" dans le nom
        const rest = left.slice(key.length).trim();
        const parenM = rest.match(/^(\([^)]+\))\s*(.*)$/);
        if (parenM) {
          name = cleanSpaces(`${left.slice(0, key.length)} ${parenM[1]}`);
          effet = cleanSpaces(parenM[2]);
        } else {
          name = left.slice(0, key.length).trim();
          effet = rest;
        }
        break;
      }
    }
    const desc = findDescription(conDescMap, name);
    const usages = m[4] === "—" ? 1 : parseFrInt(m[4], 1);
    items.push({
      name,
      type: "consommable",
      img: "icons/svg/regen.svg",
      system: {
        toxicite: m[2] === "—" ? 0 : parseFrInt(m[2], 0),
        pouvoirAddictogene: m[3] === "—" ? 0 : parseFrInt(m[3], 0),
        complexite: parseFrInt(m[5], 8),
        prix: m[6] === "—" ? 0 : parseFrInt(m[6], 0),
        charges: usages,
        chargesMax: usages,
        effet: effet === "—" ? "" : effet,
        description: toHtmlParagraph(desc)
      }
    });
  }

  // Matériel
  const matLines = sliceBetweenHeadings(lines, /^MAT[ÉE]RIEL$/i, /^CARBURANTS$/i);
  const matDescMap = extractBulletDescriptions(matLines);
  const matRowRe = new RegExp(`^(.+?)\\s+(${CAPACITE_TOKEN_RE})\\s+(\\d+)\\s+(\\d{1,2})\\s+([\\d\\s\\u00A0\\u2009\\u202F]+|—)$`, "i");
  for (const row of mergeTableRows(matLines)) {
    const m = row.match(matRowRe);
    if (!m) continue;
    const name = cleanSpaces(m[1]);
    const usages = parseFrInt(m[3], 3);
    const desc = findDescription(matDescMap, name);
    items.push({
      name,
      type: "materiel",
      img: "icons/svg/chest.svg",
      system: {
        capaciteLiee: cleanSpaces(m[2]),
        estMatierePremiere: /mati[eè]res?\s+premi[eè]res?/i.test(name),
        usages,
        usagesMax: usages,
        complexite: parseFrInt(m[4], 10),
        prix: m[5] === "—" ? 0 : parseFrInt(m[5], 0),
        description: toHtmlParagraph(desc)
      }
    });
  }

  // Carburants
  const carbLines = sliceBetweenHeadings(lines, /^CARBURANTS$/i, /^(ESPACE\s+DE\s+STOCKAGE|CARGAISON)/i);
  const carbStart = Math.max(0, findTableDataStart(carbLines));
  for (let i = carbStart; i < carbLines.length; i++) {
    const line = cleanSpaces(carbLines[i]);
    const m = line.match(/^((?:Deut[eé]rium|H[eé]lium\s*3)[^¤]+?)\s+(—|Une\s+fois\s+par\s+an\.?|Tous\s+les\s+\d+\s+ans\.?)\s+([\d\s\u00A0\u2009\u202F]+)$/i);
    if (!m) continue;
    const name = cleanSpaces(m[1]);
    items.push({
      name,
      type: "cargaison",
      img: "icons/svg/barrel.svg",
      system: {
        sousType: "carburant",
        typeCarburant: /deut/i.test(name) ? "deuterium" : "helium3",
        gabarit: "caisse",
        espaceUnitaire: 10,
        quantite: 1,
        prixUnitaire: parseFrInt(m[3], 0),
        description: m[2] === "—" ? "" : toHtmlParagraph(`Remplacement : ${cleanSpaces(m[2])}`)
      }
    });
  }

  return items;
}
