import {
  cleanSpaces,
  joinHyphenatedText,
  parseFrInt,
  titleCaseFr,
  isAllCapsHeading,
  findPageIndex,
  getLinesRange,
  toHtmlParagraph
} from "../text-utils.mjs";

const PNJ_CATEGORIES = [
  "Animaux", "Autodroïdes", "Automos", "Citoyens", "Empire Jovien",
  "Hors-la-loi", "Indépendants", "Forces de l’ordre", "Forces de l'ordre", "Solar Union Navy (SUN)"
];

/**
 * Parse les mini-fiches PNJ du chapitre "Personnages non joueurs" (p. 343–354).
 */
export function parsePNJ(pages) {
  const startPage = findPageIndex(pages, /Personnages\s+non\s+joueurs/i, 330);
  if (startPage < 0) return [];
  const endPage = findPageIndex(pages, /[ÉE]quipages\s+exp[eé]riment[eé]s/i, startPage) || (startPage + 14);

  const actors = [];
  let currentCategory = "Hors-la-loi";

  for (let p = startPage; p <= endPage; p++) {
    const lines = pages[p - 1].lines || [];
    const text = pages[p - 1].text || "";

    // Détection catégorie en cours
    for (const cat of PNJ_CATEGORIES) {
      if (lines.some(l => cleanSpaces(l).toLowerCase() === cat.toLowerCase())) {
        currentCategory = cat;
      }
    }

    // Sur chaque page, on repère les titres MAJUSCULES (noms PNJ) et les blocs "Attributs : 1d6 + X"
    const names = [];
    for (let i = 0; i < lines.length; i++) {
      const l = cleanSpaces(lines[i]);
      if (isAllCapsHeading(l) && !/^(ATTRIBUTS|CAPACIT|CARRURE|RAPIDIT)/i.test(l)) {
        // Description = lignes jusqu'au prochain titre MAJUSCULE ou "Attributs :"
        const descBuf = [];
        for (let j = i + 1; j < lines.length; j++) {
          const lj = cleanSpaces(lines[j]);
          if (isAllCapsHeading(lj) || /^Attributs\s*:/i.test(lj)) break;
          descBuf.push(lj);
        }
        names.push({ name: titleCaseFr(l), description: joinHyphenatedText(descBuf) });
      }
    }

    // Découpe les statblocks par "Attributs : 1d6 + X"
    const statStarts = [];
    for (let i = 0; i < lines.length; i++) {
      if (/^Attributs\s*:\s*1d6/i.test(cleanSpaces(lines[i]))) statStarts.push(i);
    }

    for (let idx = 0; idx < statStarts.length; idx++) {
      const s = statStarts[idx];
      const e = idx + 1 < statStarts.length ? statStarts[idx + 1] : lines.length;
      const block = lines.slice(s, e).map(cleanSpaces);
      const blockText = block.join("\n");

      const meta = names[idx] || { name: `${currentCategory} #${idx + 1}`, description: "" };
      const attrScore = parseFrInt((blockText.match(/Attributs\s*:\s*1d6\s*\+\s*(\d+)/i) || [])[1], 2);
      const capScore = parseFrInt((blockText.match(/Capacit[eé]s\s*:\s*1d10\s*\+\s*(\d+)/i) || [])[1], 3);

      // Liste des capacités maîtrisées (puces "• Nom (+X) ▲/▼")
      const capacitesPNJ = [];
      for (const l of block) {
        const cm = l.match(/^[•●▪]\s*(.+)$/);
        if (!cm) continue;
        const rawCap = cleanSpaces(cm[1]);
        const bonusM = rawCap.match(/\(([+-]\d+)\)/);
        const nom = cleanSpaces(rawCap.replace(/\([+-]\d+\)/g, "").replace(/[▲▼]/g, ""));
        capacitesPNJ.push({
          nom,
          bonus: bonusM ? parseFrInt(bonusM[1], 0) : 0,
          fortune: rawCap.includes("▲"),
          adversite: rawCap.includes("▼")
        });
      }

      const grab = (re, def = 0) => {
        const m = blockText.match(new RegExp(`${re.source}[\\s\\n:]*([+-]?\\s*\\d+)`, "i"));
        return m ? parseFrInt(m[1], def) : def;
      };

      const carrure = grab(/Carrure/, 8);
      const rapidite = grab(/Rapidit[eé]/, 8);
      const resPhys = grab(/R[eé]s\.?\s*Phys\.?/, 10);
      const esquive = grab(/Esquive/, 0);
      const resMent = grab(/R[eé]s\.?\s*Ment\.?/, 8);
      const aplomb = grab(/Aplomb/, 8);
      const sb = grab(/Seuil\s+de\s+Blessure/, 5);
      const pv = grab(/Points?\s+de\s+Vie/, 12);
      const rdc = grab(/Derni[eè]re\s+Chance/, 3);
      const fortune = grab(/D[eé]s?\s+de\s+fortune/, 1);

      // Équipement notable + extraction auto d'armes "Nom (1d8 + X[, non létal])"
      const eqIdx = block.findIndex(l => /^[ÉE]quipement\s+notable|Armes?\s+typiques?/i.test(l));
      const eqText = eqIdx >= 0 ? joinHyphenatedText(block.slice(eqIdx)).replace(/^[^:]+:\s*/, "") : "";
      const armesPNJ = [];
      for (const am of eqText.matchAll(/([^,.;]+?)\s*\((1d8(?:\s*\+\s*\d+)?)([^)]*)\)/gi)) {
        armesPNJ.push({
          nom: cleanSpaces(am[1]),
          cd: cleanSpaces(am[2]).replace(/\s+/g, ""),
          nonLethal: /non\s+l[eé]tal/i.test(am[3] || ""),
          portee: "",
          effet: cleanSpaces((am[3] || "").replace(/,?\s*non\s+l[eé]tal/i, ""))
        });
      }

      actors.push({
        name: meta.name,
        type: "pnj",
        img: "icons/svg/mystery-man.svg",
        system: {
          categorie: currentCategory,
          description: toHtmlParagraph(meta.description),
          attributsScore: attrScore,
          capacitesScore: capScore,
          fortune: { value: fortune, max: fortune },
          secondaires: {
            pv: { value: pv, max: pv },
            rdc: { value: rdc, max: rdc },
            carrure,
            rapidite,
            resPhys,
            esquive,
            resMent,
            aplomb,
            sb
          },
          capacitesPNJ,
          armesPNJ,
          equipementNotable: toHtmlParagraph(eqText)
        }
      });
    }
  }

  return actors;
}
