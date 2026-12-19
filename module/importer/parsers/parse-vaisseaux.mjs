import {
  norm,
  cleanSpaces,
  dehyphenateInline,
  joinHyphenatedText,
  parseFrInt,
  titleCaseFr,
  isAllCapsHeading,
  extractBulletDescriptions,
  findPageIndex,
  findTableDataStart,
  getLinesRange,
  toHtmlParagraph
} from "../text-utils.mjs";

const UTIL_KEY_MAP = [
  { key: "amplificateur", re: /amplificateur/i },
  { key: "decom", re: /decom/i },
  { key: "camoufleur", re: /camoufleur/i },
  { key: "contreMesures", re: /contre-?mesures/i },
  { key: "generateurSecours", re: /g[eé]n[eé]rateur\s+de\s+secours/i },
  { key: "optimisateurGist", re: /optimisateur/i },
  { key: "pilotageAssiste", re: /pilotage\s+assist[eé]/i },
  { key: "tourelle", re: /tourelle/i },
  { key: "decrypto", re: /crypto/i },
  { key: "extracteur", re: /extracteur/i },
  { key: "gravigrappin", re: /gravigrappin/i },
  { key: "navette", re: /navette/i }
];

function detectUtilKey(name) {
  const f = UTIL_KEY_MAP.find(u => u.re.test(name));
  return f ? f.key : "";
}

function parsePorteesString(text) {
  const out = { contact: "interdit", courte: "interdit", moyenne: "interdit", longue: "interdit" };
  const map = [
    ["contact", /Contact\s*([▲▼])?/i],
    ["courte", /Courte\s*([▲▼])?/i],
    ["moyenne", /Moyenne\s*([▲▼])?/i],
    ["longue", /Longue\s*([▲▼])?/i]
  ];
  for (const [k, re] of map) {
    const m = text.match(re);
    if (m) {
      out[k] = m[1] === "▲" ? "fortune" : (m[1] === "▼" ? "adversite" : "normal");
    }
  }
  return out;
}

/**
 * Parse tout l'équipement des véhicules : Moteurs, Modules d'armement, Modules utilitaires & SE/Logiciels.
 */
export function parseEquipementVaisseaux(pages) {
  const startPage = findPageIndex(pages, /G[ÉE]N[ÉE]RATEURS\s+D['’]INTERSCISSION/i, 315);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /Personnages\s+non\s+joueurs/i, startPage) || (startPage + 12);
  const lines = getLinesRange(pages, startPage, endPage);

  const items = [];
  const sliceBetween = (re1, re2) => {
    const s = lines.findIndex(l => re1.test(l));
    if (s < 0) return [];
    const e = re2 ? lines.findIndex((l, i) => i > s && re2.test(l)) : -1;
    return lines.slice(s + 1, e > s ? e : undefined);
  };

  // 1. GIST
  const gistLines = sliceBetween(/^G[ÉE]N[ÉE]RATEURS\s+D['’]INTERSCISSION/i, /^MOTEURS\s+PLAN[ÉE]TAIRES$/i);
  {
    const start = Math.max(0, findTableDataStart(gistLines));
    let buf = [];
    for (let i = start; i < gistLines.length; i++) {
      const l = gistLines[i];
      if (/^\d{1,3}$/.test(l)) continue;
      buf.push(l);
      const j = dehyphenateInline(buf.join(" "));
      const m = j.match(/^(GIST\s+\S+)\s+(.*?)\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+)$/i);
      if (m) {
        const name = cleanSpaces(m[1]);
        const eff = m[2] === "—" ? "" : cleanSpaces(m[2]);
        items.push({
          name,
          type: "moteur",
          img: "icons/svg/atom.svg",
          system: {
            sousType: "gist",
            tech: "aucune",
            role: "principal",
            rapidite: 0,
            bouclier: 0,
            rechargeHeures: /18\s*heures/i.test(eff) ? 18 : 24,
            avariesMax: /avarie\s+suppl[eé]mentaire/i.test(eff) ? 2 : 1,
            complexite: parseFrInt(m[3], 14),
            prix: parseFrInt(m[4], 0),
            effet: eff
          }
        });
        buf = [];
      }
    }
  }

  // 2. Moteurs planétaires, Long-courriers, Spatioréacteurs
  const motorSpecs = [
    { sousType: "planetaire", start: /^MOTEURS\s+PLAN[ÉE]TAIRES$/i, end: /^MOTEURS\s+LONG-COURRIERS$/i },
    { sousType: "longCourrier", start: /^MOTEURS\s+LONG-COURRIERS$/i, end: /^SPATIOR[ÉE]ACTEURS$/i },
    { sousType: "spatioreacteur", start: /^SPATIOR[ÉE]ACTEURS$/i, end: /^(Variantes\s+de\s+moteurs|MODULES\s+D['’]ARMEMENT)$/i }
  ];
  for (const ms of motorSpecs) {
    const sl = sliceBetween(ms.start, ms.end);
    const start = Math.max(0, findTableDataStart(sl));
    let buf = [];
    for (let i = start; i < sl.length; i++) {
      const l = sl[i];
      if (/^\d{1,3}$/.test(l)) continue;
      if (/^(Exemple|Le\s+nombre|Une\s+subtilit)/i.test(l)) break;
      buf.push(l);
      const j = dehyphenateInline(buf.join(" "));
      const m = j.match(/^(.+?)\s+(\d{1,2})\s+\+\s*(\d{1,2})\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+)$/);
      if (m) {
        const name = cleanSpaces(m[1]);
        const tech = /antimati/i.test(name) ? "antimatiere" : (/h[eé]lium/i.test(name) ? "helium3" : "aucune");
        const role = /secondaire/i.test(name) ? "secondaire" : "principal";
        items.push({
          name,
          type: "moteur",
          img: "icons/svg/wing.svg",
          system: {
            sousType: ms.sousType,
            tech,
            role,
            rapidite: parseFrInt(m[2], 0),
            bouclier: parseFrInt(m[3], 0),
            complexite: parseFrInt(m[4], 14),
            prix: parseFrInt(m[5], 0)
          }
        });
        buf = [];
      }
    }
  }

  // 3. Modules d'armement
  const armLines = sliceBetween(/^MODULES\s+D['’]ARMEMENT$/i, /^MODULES\s+UTILITAIRES$/i);
  {
    const start = Math.max(0, findTableDataStart(armLines));
    let buf = [];
    for (let i = start; i < armLines.length; i++) {
      const l = armLines[i];
      if (/^[•●▪]/.test(l)) break;
      if (/^\d{1,3}$/.test(l)) continue;
      if (l.includes("¤") && l.length < 25) { buf = []; continue; }
      buf.push(l);
      const j = dehyphenateInline(buf.join(" "));
      const m = j.match(/^(.+?)\s+(Ball\.|EM|FIHF|FLIP|Part\.)\s+([A-Z,\s]+?)\s+(1d8(?:\s*\+\s*\d+)?|—)\s+((?:Contact|Courte|Moyenne|Longue)[^0-9]*?)\s+(\d{1,2})\s+(\d+(?:\s*\([^)]+\))?|—)\s+([\d\s\u00A0\u2009\u202F]+)$/i);
      if (m) {
        const name = cleanSpaces(m[1]);
        const typeKey = norm(m[2]).replace(".", "");
        const catsRaw = m[3].toUpperCase();
        const categoriesAutorisees = [];
        if (catsRaw.includes("AI")) categoriesAutorisees.push("astronef");
        if (/\bN\b/.test(catsRaw)) categoriesAutorisees.push("navire");
        if (catsRaw.includes("VP")) categoriesAutorisees.push("planetaire");
        const cd = m[4] === "—" ? "0" : cleanSpaces(m[4]).replace(/\s+/g, "");
        const portees = parsePorteesString(m[5]);
        const munMax = m[7] === "—" ? 0 : parseFrInt(m[7], 0);

        items.push({
          name,
          type: "moduleArmement",
          img: "icons/svg/explosion.svg",
          system: {
            typeArme: typeKey,
            categoriesAutorisees: categoriesAutorisees.length ? categoriesAutorisees : ["navire", "astronef"],
            cd,
            portees,
            munitions: munMax,
            munitionsMax: munMax,
            complexite: parseFrInt(m[6], 14),
            prix: parseFrInt(m[8], 0)
          }
        });
        buf = [];
      }
    }
  }

  // 4. Modules utilitaires
  const utilLines = sliceBetween(/^MODULES\s+UTILITAIRES$/i, /Am[eé]liorations\s+d['’]ordinav/i);
  const utilDescMap = extractBulletDescriptions(utilLines);
  {
    const start = Math.max(0, findTableDataStart(utilLines));
    let buf = [];
    for (let i = start; i < utilLines.length; i++) {
      const l = utilLines[i];
      if (/^[•●▪]/.test(l)) break;
      if (/^\d{1,3}$/.test(l)) continue;
      buf.push(l);
      const j = dehyphenateInline(buf.join(" "));
      const m = j.match(/^(.+?)\s+(Action|Automatique)\s+(.*?)\s+(\d{1,2})\s+([\d\s\u00A0\u2009\u202F]+)$/i);
      if (m) {
        const name = cleanSpaces(m[1]);
        const desc = utilDescMap.get(norm(name)) || "";
        items.push({
          name,
          type: "moduleUtilitaire",
          img: "icons/svg/gears.svg",
          system: {
            activation: m[2].toLowerCase() === "automatique" ? "automatique" : "action",
            cleMecanique: detectUtilKey(name),
            restrictions: m[3] === "—" ? "" : cleanSpaces(m[3]),
            complexite: parseFrInt(m[4], 14),
            prix: parseFrInt(m[5], 0),
            description: toHtmlParagraph(desc)
          }
        });
        buf = [];
      }
    }
  }

  // 5. Systèmes d'exploitation (IANOS, ILOS, RAMSES, FREEBOOT)
  const seLines = sliceBetween(/^Syst[eè]mes\s+d['’]exploitation$/i, null);
  const seDescMap = extractBulletDescriptions(seLines);
  const seSpecs = [
    { name: "IANOS", cle: "ianos", modOrd: 0, modBr: 0, fort: false },
    { name: "ILOS", cle: "ilos", modOrd: -1, modBr: 0, fort: true },
    { name: "RAMSES", cle: "ramses", modOrd: 1, modBr: -6, fort: false },
    { name: "FREEBOOT", cle: "freeboot", modOrd: -1, modBr: 6, fort: false }
  ];
  for (const s of seSpecs) {
    items.push({
      name: s.name,
      type: "logicielOrdinav",
      img: "icons/svg/clockwork.svg",
      system: {
        sousType: "se",
        cleMecanique: s.cle,
        modOrdinav: s.modOrd,
        modBrouillage: s.modBr,
        fortuneAttaqueOrdinav: s.fort,
        actif: true,
        description: toHtmlParagraph(seDescMap.get(norm(s.name)) || "")
      }
    });
  }

  return items;
}

/**
 * Parse les ~48 fiches de Vaisseaux & Véhicules (1 modèle par page, p. 242–289)
 * et y embarque automatiquement leurs Moteurs et Modules correspondants.
 */
export function parseVaisseaux(pages, shipEquipCatalog = []) {
  const startPage = findPageIndex(pages, /Mod[eè]les\s+d['’]astronefs\s+individuels/i, 225);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /Combat\s+spatial/i, startPage + 5) || (startPage + 55);

  const equipByName = new Map();
  for (const it of shipEquipCatalog) equipByName.set(norm(it.name), it);

  const findEquip = (rawName, expectedType) => {
    const n = norm(rawName);
    if (equipByName.has(n)) return foundry.utils.deepClone(equipByName.get(n));
    for (const [k, v] of equipByName.entries()) {
      if (v.type === expectedType && (n.includes(k) || k.includes(n))) {
        return foundry.utils.deepClone(v);
      }
    }
    return null;
  };

  const actors = [];
  let currentCat = "astronef";

  for (let p = startPage; p < endPage; p++) {
    const page = pages[p - 1];
    const lines = page.lines || [];
    const text = page.text || "";

    if (/Mod[eè]les\s+de\s+navires/i.test(text)) currentCat = "navire";
    else if (/V[eé]hicules\s+plan[eé]taires/i.test(text) && p > startPage + 30) currentCat = "planetaire";
    else if (/\bSatellite\s+automatis[eé]|Train\s+spatial/i.test(text) && p > startPage + 35) currentCat = "autre";

    // Une fiche de vaisseau contient toujours Maniabilité + Résistance + Seuil d'Avarie
    if (!(/Maniabilit/i.test(text) && /R[eé]sistance/i.test(text) && /Seuil\s+d['’]Avarie/i.test(text))) continue;

    // Nom du vaisseau = première ligne MAJUSCULES significative de la page
    const titleIdx = lines.findIndex(l => isAllCapsHeading(l) && !/^(CARACT|MODULES|MOTEURS|POINTS|DERNI)/i.test(cleanSpaces(l)));
    if (titleIdx < 0) continue;
    const name = titleCaseFr(lines[titleIdx]);
    const role = cleanSpaces(lines[titleIdx + 1] || "");

    const constrMatch = text.match(/Constructeurs?\s*:\s*([^\n]+)/i);
    const constructeur = constrMatch ? cleanSpaces(constrMatch[1]) : "";
    const coutMatch = text.match(/Co[uû]t\s*:\s*([\d\s\u00A0\u2009\u202F]+)\s*¤/i);
    const cout = coutMatch ? parseFrInt(coutMatch[1], 0) : 0;
    const placesMatch = text.match(/places?\s+[àa]\s+bord\s*:\s*(\d+)/i);
    const hangarsMatch = text.match(/Hangars?\s*\([^)]*\)\s*:\s*(\d+)/i);
    const trainMatch = text.match(/Train\s+d['’]atterrissage\s*:\s*(Oui|Non)/i);

    // Taille de navire déduite du rôle
    let taille = "moyenne";
    let caleMax = 2000;
    if (/tr[eè]s\s+petite/i.test(role)) { taille = "tresPetite"; caleMax = 100; }
    else if (/petite/i.test(role)) { taille = "petite"; caleMax = 250; }
    else if (/tr[eè]s\s+grande/i.test(role)) { taille = "tresGrande"; caleMax = 50000; }
    else if (/grande/i.test(role)) { taille = "grande"; caleMax = 20000; }
    else if (currentCat !== "navire") caleMax = 0;

    // Extraction des 7 caractéristiques
    const grabStat = (re, fallback = 0) => {
      const m = text.match(new RegExp(`${re.source}[\\s\\n:]*([+-]?\\s*\\d+)`, "i"));
      return m ? parseFrInt(m[1], fallback) : fallback;
    };
    const maniabilite = grabStat(/maniabilit[eé]?/, 12);
    const resistance = grabStat(/r[eé]sistance/, 14);
    const seuilAvarie = grabStat(/seuil\s+d['’]avarie/, 8);
    const ordinav = grabStat(/ordinav/, 3);

    // Points de Structure & Dernière Chance : maximum des deux frises numériques
    // (gère aussi bien les frises verticales ligne par ligne qu'horizontales sur une ligne "10 9 8 ... 0")
    const numRuns = [];
    let curRun = [];
    const flushRun = () => {
      if (curRun.length >= 4) numRuns.push(curRun);
      curRun = [];
    };
    for (const rawL of lines) {
      const cl = cleanSpaces(rawL);
      if (/^(?:\d{1,2}\s+){3,}\d{1,2}$/.test(cl)) {
        flushRun();
        numRuns.push(cl.split(/\s+/).map(n => parseInt(n, 10)));
      } else if (/^\d{1,2}$/.test(cl)) {
        curRun.push(parseInt(cl, 10));
      } else if (cl !== "..." && cl !== "....") {
        flushRun();
      }
    }
    flushRun();
    const psMax = numRuns[0] ? Math.max(...numRuns[0]) : 16;
    const rdcMax = numRuns[1] ? Math.max(...numRuns[1]) : 4;

    // Description = paragraphes entre Constructeur et Coût
    const cIdx = lines.findIndex(l => /^Constructeurs?\s*:/i.test(l));
    const costIdx = lines.findIndex((l, idx) => idx > Math.max(titleIdx, cIdx) && /^Co[uû]t\s*:/i.test(l));
    const descLines = (cIdx >= 0 && costIdx > cIdx) ? lines.slice(cIdx + 1, costIdx) : [];
    const description = toHtmlParagraph(joinHyphenatedText(descLines));

    // Extraction des Modules & Moteurs embarqués
    const embeddedItems = [];
    let moduleSlots = 0;
    let engineSlots = 0;

    const pushShipModule = (slotNum, modName, tail) => {
      moduleSlots = Math.max(moduleSlots, slotNum);
      const cleanMod = cleanSpaces(modName);
      if (!cleanMod || cleanMod === "—" || cleanMod.length <= 1) return;
      const isWeapon = /^CD/i.test(tail);
      const found = findEquip(cleanMod, isWeapon ? "moduleArmement" : "moduleUtilitaire");
      if (found) {
        found.name = cleanMod;
        found.system.installe = true;
        if (isWeapon) found.system.cd = tail.replace(/^CD\s*:\s*/i, "").replace(/\s+/g, "");
        embeddedItems.push(found);
      } else {
        embeddedItems.push(isWeapon
          ? { name: cleanMod, type: "moduleArmement", img: "icons/svg/explosion.svg", system: { cd: tail.replace(/^CD\s*:\s*/i, "").replace(/\s+/g, ""), installe: true } }
          : { name: cleanMod, type: "moduleUtilitaire", img: "icons/svg/gears.svg", system: { cleMecanique: detectUtilKey(cleanMod), installe: true } }
        );
      }
    };

    // Lignes modules numérotées (inline "1 Mitrailleuse ... CD : 1d8 + 3" OU éclaté "1" puis "Mitrailleuse ... CD : 1d8 + 3")
    for (let i = 0; i < lines.length; i++) {
      const l = cleanSpaces(lines[i]);
      const modInline = l.match(/^(\d{1,2})\s+(.+?)\s+(CD\s*:\s*1d8(?:\s*\+\s*\d+)?|—)$/i);
      if (modInline) {
        pushShipModule(parseInt(modInline[1], 10), modInline[2], modInline[3]);
        continue;
      }

      if (/^\d{1,2}$/.test(l) && i + 1 < lines.length) {
        const nextL = cleanSpaces(lines[i + 1]);
        const modSplit = nextL.match(/^(.+?)\s+(CD\s*:\s*1d8(?:\s*\+\s*\d+)?|—)$/i);
        if (modSplit && !/^(Points|Derni|Maniabilit|R[eé]sistance|Bouclier|Seuil|Ordinav|Brouillage|Rapidit)/i.test(modSplit[1])) {
          pushShipModule(parseInt(l, 10), modSplit[1], modSplit[2]);
          i += 1;
          continue;
        }
      }

      // Lignes moteurs (ex: "Spatioréacteur expérimental (Buccaneer) Rapidité : 4" ou "GIST civil")
      const motMatch = l.match(/^((?:Spatior[eé]acteur|Moteur|R[eé]acteur|GIST)[^:]+?)(?:\s+Rapidit[eé]\s*:\s*(\d+))?$/i);
      if (motMatch && i > titleIdx + 3) {
        engineSlots += 1;
        const motName = cleanSpaces(motMatch[1]);
        const printedRap = motMatch[2] ? parseFrInt(motMatch[2], null) : null;
        const found = findEquip(motName, "moteur");
        if (found) {
          found.name = motName;
          found.system.installe = true;
          if (printedRap !== null) found.system.rapidite = printedRap;
          embeddedItems.push(found);
        } else {
          embeddedItems.push({
            name: motName,
            type: "moteur",
            img: /gist/i.test(motName) ? "icons/svg/atom.svg" : "icons/svg/wing.svg",
            system: {
              sousType: /gist/i.test(motName) ? "gist" : (currentCat === "astronef" ? "spatioreacteur" : "longCourrier"),
              rapidite: printedRap ?? 0,
              bouclier: /gist/i.test(motName) ? 0 : (currentCat === "astronef" ? 1 : 2),
              installe: true
            }
          });
        }
      }
    }

    actors.push({
      name,
      type: "vaisseau",
      img: currentCat === "navire" ? "icons/svg/anchor.svg" : "icons/svg/wing.svg",
      system: {
        categorie: currentCat,
        taille,
        modele: name,
        role,
        constructeur,
        cout,
        description,
        trainAtterrissage: trainMatch ? trainMatch[1].toLowerCase() === "oui" : true,
        places: placesMatch ? parseFrInt(placesMatch[1], 1) : 1,
        hangars: hangarsMatch ? parseFrInt(hangarsMatch[1], 0) : 0,
        caleMax,
        moduleSlots: Math.max(moduleSlots, embeddedItems.filter(x => x.type !== "moteur").length, 2),
        engineSlots: Math.max(engineSlots, embeddedItems.filter(x => x.type === "moteur").length, 1),
        secondaires: {
          pv: { value: psMax, max: psMax },
          rdc: { value: rdcMax, max: rdcMax }
        },
        stats: {
          maniabilite: { base: maniabilite },
          resistance: { base: resistance },
          seuilAvarie: { base: seuilAvarie },
          ordinav: { base: ordinav }
        }
      },
      items: embeddedItems
    });
  }

  return actors;
}
