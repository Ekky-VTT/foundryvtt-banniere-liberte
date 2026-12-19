/**
 * Extracteur PDF 100 % client-side (navigateur Foundry VTT V13–V14).
 * Charge PDF.js (local vendor/pdf.min.mjs si présent pour un usage 100 % hors-ligne,
 * sinon ESM jsDelivr) et reconstruit les lignes en préservant l'ordre du flux PDF
 * (évite le mélange horizontal des blocs multi-colonnes comme les fiches PNJ).
 */

import { SYSTEM_PATH, SYSTEM_ID } from "../config/constants.mjs";

const PDFJS_CDN_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const PDFJS_CDN_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
const LOCAL_VENDOR_URL = `${SYSTEM_PATH}/vendor/pdf.min.mjs`;
const LOCAL_VENDOR_WORKER = `${SYSTEM_PATH}/vendor/pdf.worker.min.mjs`;

let cachedPdfJs = null;

async function loadPdfJs() {
  if (cachedPdfJs) return cachedPdfJs;

  // 1. Version locale optionnelle (mode 100 % hors-ligne si l'utilisateur a déposé vendor/pdf.min.mjs)
  try {
    const localMod = await import(`/${LOCAL_VENDOR_URL}`);
    if (localMod?.getDocument) {
      localMod.GlobalWorkerOptions.workerSrc = `/${LOCAL_VENDOR_WORKER}`;
      cachedPdfJs = localMod;
      return cachedPdfJs;
    }
  } catch (_e) {
    // Pas de build local, on tente le CDN ESM
  }

  // 2. Version CDN ESM officielle pdfjs-dist
  try {
    const cdnMod = await import(PDFJS_CDN_URL);
    if (cdnMod?.getDocument) {
      cdnMod.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
      cachedPdfJs = cdnMod;
      return cachedPdfJs;
    }
  } catch (err) {
    console.warn(`${SYSTEM_ID} | PDF.js indisponible (hors-ligne ?) :`, err);
  }
  return null;
}

/**
 * Reconstruit les lignes d'une page PDF.js en respectant l'ordre du flux InDesign :
 * deux fragments consécutifs ne sont fusionnés sur la même ligne que s'ils partagent
 * la même ordonnée Y (à tolérance près) et avancent vers la droite (x >= prevX).
 * Cela préserve les lignes de tableaux tout en évitant de mélanger les blocs côte à côte
 * (ex. : les 3 statblocks PNJ par page).
 */
function reconstructLinesFromPdfJsItems(items) {
  const lines = [];
  const Y_TOLERANCE = 3.5;

  let curY = null;
  let curEndX = null;
  let curParts = [];

  const flushLine = () => {
    if (!curParts.length) return;
    let line = "";
    let prevEnd = null;
    for (const p of curParts) {
      if (prevEnd !== null) {
        const gap = p.x - prevEnd;
        if (gap > 2.0 && !line.endsWith(" ") && !p.str.startsWith(" ")) {
          line += " ";
        }
      }
      line += p.str;
      prevEnd = p.x + p.w;
    }
    const trimmed = line.replace(/[\u00A0\u2009\u202F]/g, " ").replace(/\s+/g, " ").trim();
    if (trimmed) lines.push(trimmed);
    curParts = [];
    curY = null;
    curEndX = null;
  };

  for (const it of items) {
    const str = String(it.str || "");
    const x = Number(it.transform?.[4] ?? 0);
    const y = Number(it.transform?.[5] ?? 0);
    const w = Number(it.width ?? 0);

    if (!str) {
      if (it.hasEOL) flushLine();
      continue;
    }

    const sameRow = curY !== null && Math.abs(y - curY) <= Y_TOLERANCE && x >= (curEndX - 4);
    if (!sameRow) {
      flushLine();
      curY = y;
    }

    curParts.push({ x, w, str });
    curEndX = Math.max(curEndX ?? x, x + w);

    if (it.hasEOL) flushLine();
  }
  flushLine();
  return lines;
}

/**
 * Extrait toutes les pages d'un fichier PDF (ArrayBuffer) sous forme de :
 * [{ pageNumber: 1, lines: string[], text: string }, ...]
 */
export async function extractPdfPages(arrayBuffer, onProgress = null) {
  const pdfjs = await loadPdfJs();
  if (!pdfjs) {
    throw new Error(
      `Impossible de charger PDF.js (connexion requise au premier import, ou déposez pdf.min.mjs & pdf.worker.min.mjs dans ${SYSTEM_PATH}/vendor/).`
    );
  }

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;
  const pages = [];

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const lines = reconstructLinesFromPdfJsItems(content.items);
    pages.push({
      pageNumber: p,
      lines,
      text: lines.join("\n")
    });
    if (onProgress && (p % 10 === 0 || p === numPages)) {
      onProgress(p, numPages);
    }
  }

  return {
    numPages,
    pages,
    engine: "pdfjs"
  };
}
