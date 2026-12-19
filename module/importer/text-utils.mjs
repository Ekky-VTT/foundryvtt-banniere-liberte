/**
 * Utilitaires génériques de nettoyage de texte PDF et d'extraction structurelle.
 * Aucun contenu narratif protégé du livre ne figure dans ce fichier.
 */

export function norm(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, "'")
    .replace(/[\u00A0\u2009\u202F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanSpaces(str) {
  return String(str || "")
    .replace(/[\u00A0\u2009\u202F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Recolle les mots coupés par une césure en fin de ligne ("caractéris-\ntiques").
 */
export function joinHyphenatedText(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = String(lines[i] || "").replace(/[\u00A0\u2009\u202F]/g, " ").trim();
    if (!line) continue;
    if (out.length && out[out.length - 1].endsWith("-") && !out[out.length - 1].endsWith(" -")) {
      out[out.length - 1] = out[out.length - 1].slice(0, -1) + line;
    } else {
      out.push(line);
    }
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Parse un nombre français pouvant contenir des espaces fines (ex: "10 000" → 10000).
 */
export function parseFrInt(str, fallback = 0) {
  if (str === undefined || str === null) return fallback;
  const cleaned = String(str).replace(/[\s\u00A0\u2009\u202F¤]/g, "").replace(",", ".");
  const m = cleaned.match(/-?\d+/);
  return m ? parseInt(m[0], 10) : fallback;
}

/**
 * Convertit un titre tout en majuscules en casse Titre française propre.
 */
export function titleCaseFr(str) {
  const s = cleanSpaces(str);
  if (!s) return "";
  const lower = s.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Détecte une ligne titre entièrement en majuscules (ex: "CYTHÉRÉEN", "FLIBUSTE SPATIALE", "À LA VIE, À LA MORT").
 */
export function isAllCapsHeading(line) {
  const t = cleanSpaces(line);
  if (t.length < 2 || t.length > 55) return false;
  if (/^\d+$/.test(t)) return false;
  if (/^(PAGE|FIG\.|EXEMPLE|NOTE|EFFET|COÛT|PRIME)\b/i.test(t)) return false;
  // Doit contenir au moins 2 lettres et aucune minuscule (sauf contenu entre parenthèses)
  const main = t.replace(/\([^)]*\)/g, "").trim();
  const letters = main.replace(/[^A-Za-zÀ-ÖØ-öø-ÿŒœ]/g, "");
  if (letters.length < 2) return false;
  return main === main.toUpperCase() && !/[a-zà-öø-ÿœ]/.test(main);
}

/**
 * Extrait un dictionnaire { nomNormalisé → description } à partir des paragraphes à puces "• Nom : description".
 */
export function extractBulletDescriptions(lines) {
  const map = new Map();
  let currentKey = null;
  let buffer = [];

  const flush = () => {
    if (currentKey && buffer.length) {
      map.set(currentKey, joinHyphenatedText(buffer));
    }
    currentKey = null;
    buffer = [];
  };

  for (const raw of lines) {
    const line = cleanSpaces(raw);
    if (!line || /^(\d{1,3}|===== PAGE \d+ =====)$/.test(line)) continue;
    const m = line.match(/^[•●▪]\s*([^:]{2,65})\s*:\s*(.*)$/);
    if (m) {
      flush();
      currentKey = norm(m[1]);
      if (m[2]) buffer.push(m[2]);
    } else if (isAllCapsHeading(line)) {
      flush();
    } else if (currentKey) {
      buffer.push(line);
    }
  }
  flush();
  return map;
}

/**
 * Trouve l'index de la première page (1-based) contenant une regex donnée (en partant optionnellement de minPage).
 */
export function findPageIndex(pages, regex, minPage = 1, maxPage = pages.length) {
  const start = Math.max(1, minPage);
  const end = Math.min(pages.length, maxPage);
  for (let p = start; p <= end; p++) {
    if (regex.test(pages[p - 1].text)) return p;
  }
  return -1;
}

/**
 * Retourne toutes les lignes nettoyées d'un intervalle de pages [startPage, endPage] (1-based inclus).
 */
export function getLinesRange(pages, startPage, endPage) {
  const out = [];
  const s = Math.max(1, startPage);
  const e = Math.min(pages.length, endPage);
  for (let p = s; p <= e; p++) {
    const pageLines = pages[p - 1].lines || [];
    for (const l of pageLines) {
      const cleaned = cleanSpaces(l);
      if (cleaned) out.push(cleaned);
    }
  }
  return out;
}

/**
 * Recolle une césure résiduelle à l'intérieur d'une ligne fusionnée ("informa- tique" → "informatique")
 * sans toucher aux tirets entourés d'espaces ("30 - 60") ni aux mots composés avec majuscule ("Cam-O-Drone").
 */
export function dehyphenateInline(str) {
  return cleanSpaces(str).replace(/([A-Za-zÀ-ÖØ-öø-ÿ])-\s+([a-zà-öø-ÿ])/g, "$1$2");
}

/**
 * Localise l'index de la première ligne de données d'un tableau dans une tranche de section,
 * juste après l'en-tête de colonne se terminant par "Coût (en ¤)" (même si éclaté sur plusieurs lignes).
 */
export function findTableDataStart(lines) {
  for (let i = 0; i < lines.length; i++) {
    const l = cleanSpaces(lines[i]);
    if (!l.includes("¤")) continue;
    const ctx = cleanSpaces(lines.slice(Math.max(0, i - 5), i + 1).join(" "));
    if (/o[uû]t\s*\(\s*en\s*¤/i.test(ctx)) {
      let start = i + 1;
      if (start < lines.length && cleanSpaces(lines[start]) === ")") start++;
      return start;
    }
  }
  return -1;
}

/**
 * Encapsule du texte en paragraphe HTML sûr.
 */
export function toHtmlParagraph(text) {
  const t = cleanSpaces(text);
  if (!t) return "";
  const escaped = t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<p>${escaped}</p>`;
}
