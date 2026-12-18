import { normalizeText } from "./constants.mjs";
import { ORIGINES_PRESETS, ANTECEDENTS_PRESETS } from "./creation-config.mjs";

/**
 * Résout la liste dédupliquée des Items disponibles pour un type donné.
 * Priorité :
 *  1. Packs enregistrés via game.laBanniere.registerContentPack + tous les packs Item installés
 *  2. Items créés dans le monde (game.items) si absents des packs (zéro doublon)
 *  3. Préréglages mécaniques intégrés (uniquement pour origine/antecedent si absents)
 */
export async function resolveAvailableItems(type, category = "") {
  const results = [];
  const seen = new Set();

  // 1. Compendiums (prioritaires)
  const candidatePacks = new Set(game.laBanniere?.getRegisteredPacks(category) || []);
  for (const pack of game.packs) {
    if (pack.documentName === "Item") candidatePacks.add(pack.collection);
  }

  for (const col of candidatePacks) {
    const pack = game.packs.get(col);
    if (!pack) continue;
    const index = await pack.getIndex({ fields: ["system"] });
    for (const entry of index) {
      if (entry.type !== type) continue;
      const key = normalizeText(entry.name);
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        uid: `pack:${col}:${entry._id}`,
        source: "pack",
        sourceLabel: "Compendium",
        pack: col,
        id: entry._id,
        name: entry.name,
        img: entry.img || "icons/svg/item-bag.svg",
        system: entry.system || {}
      });
    }
  }

  // 2. Items du monde (sans doublon par rapport aux compendiums)
  for (const it of game.items.filter(i => i.type === type)) {
    const key = normalizeText(it.name);
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({
      uid: `world:${it.id}`,
      source: "world",
      sourceLabel: "Monde",
      pack: "",
      id: it.id,
      name: it.name,
      img: it.img || "icons/svg/item-bag.svg",
      system: foundry.utils.deepClone(it.system)
    });
  }

  // 3. Préréglages mécaniques minimaux (fallback sans prose)
  if (type === "origine") {
    for (const [idx, o] of ORIGINES_PRESETS.entries()) {
      const key = normalizeText(o.name);
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        uid: `preset:origine:${idx}`,
        source: "preset",
        sourceLabel: "Règles de base",
        pack: "",
        id: `preset-o-${idx}`,
        name: o.name,
        img: "icons/svg/aura.svg",
        system: foundry.utils.deepClone(o)
      });
    }
  } else if (type === "antecedent") {
    for (const [idx, a] of ANTECEDENTS_PRESETS.entries()) {
      const key = normalizeText(a.name);
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        uid: `preset:antecedent:${idx}`,
        source: "preset",
        sourceLabel: "Règles de base",
        pack: "",
        id: `preset-a-${idx}`,
        name: a.name,
        img: "icons/svg/skull.svg",
        system: foundry.utils.deepClone(a)
      });
    }
  }

  return results.sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/**
 * Convertit une entrée résolue en objet Item prêt pour createEmbeddedDocuments.
 */
export async function toEmbeddedItemData(entry, type) {
  if (entry.source === "pack") {
    const doc = await game.packs.get(entry.pack)?.getDocument(entry.id);
    if (doc) return doc.toObject();
  }
  if (entry.source === "world") {
    const doc = game.items.get(entry.id);
    if (doc) return doc.toObject();
  }
  return {
    name: entry.name,
    type,
    img: entry.img,
    system: foundry.utils.deepClone(entry.system || {})
  };
}
