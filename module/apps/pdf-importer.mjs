import { SYSTEM_PATH, SYSTEM_ID } from "../config/constants.mjs";
import { extractPdfPages } from "../importer/pdf-reader.mjs";
import { parseOrigines, parseAntecedents, parseTraits, parseCapacites } from "../importer/parsers/parse-personnage.mjs";
import { parseArmes, parseArmuresEtAccessoires, parseEquipementDivers } from "../importer/parsers/parse-equipement.mjs";
import { parseEquipementVaisseaux, parseVaisseaux } from "../importer/parsers/parse-vaisseaux.mjs";
import { parsePNJ } from "../importer/parsers/parse-pnj.mjs";
import { norm } from "../importer/text-utils.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

export const COMPENDIUM_DEFS = [
  { key: "origines", packName: "bdl-origines", label: "BdL — Origines", docType: "Item", registerAs: ["origines"] },
  { key: "antecedents", packName: "bdl-antecedents", label: "BdL — Antécédents", docType: "Item", registerAs: ["antecedents"] },
  { key: "traits", packName: "bdl-traits", label: "BdL — Traits", docType: "Item", registerAs: ["traits"] },
  { key: "capacites", packName: "bdl-capacites", label: "BdL — Capacités", docType: "Item", registerAs: ["capacites"] },
  { key: "armes", packName: "bdl-armes", label: "BdL — Armes", docType: "Item", registerAs: ["armes"] },
  { key: "armuresAccessoires", packName: "bdl-armures-accessoires", label: "BdL — Armures & Accessoires", docType: "Item", registerAs: ["armures", "accessoires"] },
  { key: "equipementDivers", packName: "bdl-equipement", label: "BdL — Équipement & Consommables", docType: "Item", registerAs: ["activables", "consommables", "materiel", "munitions"] },
  { key: "equipementVaisseaux", packName: "bdl-equipement-vaisseaux", label: "BdL — Moteurs, Modules & Ordinav", docType: "Item", registerAs: ["moteurs", "modules", "logiciels"] },
  { key: "vaisseaux", packName: "bdl-vaisseaux", label: "BdL — Vaisseaux & Véhicules", docType: "Actor", registerAs: ["vaisseaux"] },
  { key: "pnj", packName: "bdl-pnj", label: "BdL — Personnages Non-Joueurs", docType: "Actor", registerAs: ["pnj"] }
];

/**
 * Enregistre automatiquement tous les Compendiums Monde BdL existants auprès du système.
 */
export function registerWorldBdlPacks() {
  if (!game.laBanniere?.registerContentPack) return;
  for (const def of COMPENDIUM_DEFS) {
    const col = `world.${def.packName}`;
    if (game.packs.get(col)) {
      for (const cat of def.registerAs) {
        game.laBanniere.registerContentPack(cat, col);
      }
    }
  }
}

/**
 * Fenêtre ApplicationV2 d'importation des PDF officiels dans les Compendiums Monde.
 */
export class BdlPdfImporterApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "bdl-pdf-importer-app",
    classes: ["bdl", "bdl-sheet", "bdl-importer-app"],
    position: { width: 760, height: 680 },
    window: {
      title: "Importateur PDF — La Bannière de la Liberté",
      icon: "fa-solid fa-file-pdf",
      resizable: true
    },
    actions: {
      analyzePdf: BdlPdfImporterApp.#onAnalyzePdf,
      toggleCategory: BdlPdfImporterApp.#onToggleCategory,
      selectAll: BdlPdfImporterApp.#onSelectAll,
      runImport: BdlPdfImporterApp.#onRunImport
    }
  };

  static PARTS = {
    main: {
      template: `${SYSTEM_PATH}/templates/apps/pdf-importer.html`,
      scrollable: [".bdl-scroll"]
    }
  };

  constructor(options = {}) {
    super(options);
    this.importState = {
      file: null,
      fileName: "",
      busy: false,
      progressPct: 0,
      progressLabel: "",
      analyzed: false,
      mode: "merge", // merge | replace
      parsed: null,
      selectedKeys: COMPENDIUM_DEFS.map(d => d.key),
      logs: []
    };
  }

  _log(msg) {
    this.importState.logs.push(msg);
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const st = this.importState;
    const categories = COMPENDIUM_DEFS.map(def => ({
      ...def,
      count: st.parsed ? (st.parsed[def.key]?.length || 0) : 0,
      selected: st.selectedKeys.includes(def.key)
    }));
    const totalSelectedDocs = categories
      .filter(c => c.selected)
      .reduce((sum, c) => sum + c.count, 0);

    return {
      ...context,
      st,
      categories,
      totalSelectedDocs,
      disableAnalyze: st.busy || !st.fileName,
      disableImport: st.busy || !st.analyzed || totalSelectedDocs === 0
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    root.querySelector("#bdl-pdf-file-input")?.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0] || null;
      this.importState.file = f;
      this.importState.fileName = f ? f.name : "";
      this.importState.analyzed = false;
      this.importState.parsed = null;
      this.render();
    });
    root.querySelector("#bdl-import-mode")?.addEventListener("change", (ev) => {
      this.importState.mode = ev.target.value;
    });
  }

  static async #onAnalyzePdf() {
    if (!this.importState.file) {
      ui.notifications.warn("Sélectionnez d'abord votre fichier PDF officiel.");
      return;
    }
    this.importState.busy = true;
    this.importState.progressPct = 5;
    this.importState.progressLabel = "Chargement du fichier PDF...";
    this.importState.logs = [];
    this.render();

    try {
      const buffer = await this.importState.file.arrayBuffer();
      const { numPages, pages } = await extractPdfPages(buffer, (cur, total) => {
        this.importState.progressPct = Math.round((cur / total) * 75);
        this.importState.progressLabel = `Extraction du texte : page ${cur} / ${total}...`;
        this.render();
      });

      this._log(`PDF lu (${numPages} pages). Analyse structurelle des chapitres...`);
      this.importState.progressPct = 82;
      this.importState.progressLabel = "Analyse des règles, équipements, vaisseaux et PNJ...";
      this.render();

      const origines = parseOrigines(pages);
      const antecedents = parseAntecedents(pages);
      const traits = parseTraits(pages);
      const capacites = parseCapacites(pages);
      const armes = parseArmes(pages);
      const armuresAccessoires = parseArmuresEtAccessoires(pages);
      const equipementDivers = parseEquipementDivers(pages);
      const equipementVaisseaux = parseEquipementVaisseaux(pages);
      const vaisseaux = parseVaisseaux(pages, equipementVaisseaux);
      const pnj = parsePNJ(pages);

      this.importState.parsed = {
        origines,
        antecedents,
        traits,
        capacites,
        armes,
        armuresAccessoires,
        equipementDivers,
        equipementVaisseaux,
        vaisseaux,
        pnj
      };
      this.importState.analyzed = true;
      this.importState.progressPct = 100;
      this.importState.progressLabel = "Analyse terminée ! Vérifiez les catégories ci-dessous puis lancez l'import.";

      const totalFound = Object.values(this.importState.parsed).reduce((s, arr) => s + arr.length, 0);
      this._log(`Analyse terminée : ${totalFound} documents détectés prêts à importer.`);
    } catch (err) {
      console.error(`${SYSTEM_ID} | Erreur analyse PDF :`, err);
      this._log(`ERREUR : ${err.message}`);
      ui.notifications.error(`Erreur lors de la lecture du PDF : ${err.message}`);
    } finally {
      this.importState.busy = false;
      this.render();
    }
  }

  static #onToggleCategory(_event, target) {
    const key = target.dataset.key;
    if (this.importState.selectedKeys.includes(key)) {
      this.importState.selectedKeys = this.importState.selectedKeys.filter(k => k !== key);
    } else {
      this.importState.selectedKeys.push(key);
    }
    this.render();
  }

  static #onSelectAll() {
    if (this.importState.selectedKeys.length === COMPENDIUM_DEFS.length) {
      this.importState.selectedKeys = [];
    } else {
      this.importState.selectedKeys = COMPENDIUM_DEFS.map(d => d.key);
    }
    this.render();
  }

  static async #onRunImport() {
    if (!game.user.isGM) {
      ui.notifications.error("Seul le Meneur de Jeu peut créer et remplir les Compendiums.");
      return;
    }
    if (!this.importState.parsed) return;

    this.importState.busy = true;
    this.importState.progressPct = 0;
    this.importState.progressLabel = "Préparation des Compendiums Monde...";
    this.render();

    try {
      // Dossier Compendium dédié (best-effort)
      let folder = null;
      try {
        folder = game.folders.find(f => f.type === "Compendium" && f.name === "La Bannière de la Liberté");
        if (!folder) {
          folder = await Folder.create({ name: "La Bannière de la Liberté", type: "Compendium", color: "#0c4a6e" });
        }
      } catch (_folderErr) {
        folder = null;
      }

      const selectedDefs = COMPENDIUM_DEFS.filter(d => this.importState.selectedKeys.includes(d.key));
      const CompendiumCls = foundry.documents?.collections?.CompendiumCollection ?? CompendiumCollection;
      let done = 0;

      for (const def of selectedDefs) {
        const docsData = this.importState.parsed[def.key] || [];
        if (!docsData.length) {
          done++;
          continue;
        }

        this.importState.progressLabel = `Import : ${def.label} (${docsData.length} entrées)...`;
        this.importState.progressPct = Math.round((done / selectedDefs.length) * 100);
        this.render();

        const colId = `world.${def.packName}`;
        let pack = game.packs.get(colId);
        if (!pack) {
          pack = await CompendiumCls.createCompendium({
            label: def.label,
            name: def.packName,
            type: def.docType
          });
          if (folder && pack?.setFolder) {
            await pack.setFolder(folder.id);
          }
        }

        const wasLocked = pack.locked;
        if (wasLocked) await pack.configure({ locked: false });

        const DocCls = def.docType === "Actor" ? Actor : Item;

        if (this.importState.mode === "replace") {
          const existing = await pack.getDocuments();
          if (existing.length) {
            await DocCls.deleteDocuments(existing.map(d => d.id), { pack: colId });
          }
          await DocCls.createDocuments(docsData, { pack: colId });
          this._log(`✓ ${def.label} : ${docsData.length} documents importés (remplacement).`);
        } else {
          // Mode fusion : évite les doublons par nom normalisé
          const index = await pack.getIndex();
          const existingByName = new Map(index.map(e => [norm(e.name), e._id]));
          const toCreate = [];
          const toUpdate = [];

          for (const entry of docsData) {
            const existId = existingByName.get(norm(entry.name));
            if (existId) {
              toUpdate.push({
                _id: existId,
                name: entry.name,
                img: entry.img,
                system: entry.system
              });
            } else {
              toCreate.push(entry);
            }
          }
          if (toCreate.length) await DocCls.createDocuments(toCreate, { pack: colId });
          if (toUpdate.length) await DocCls.updateDocuments(toUpdate, { pack: colId });
          this._log(`✓ ${def.label} : ${toCreate.length} créés, ${toUpdate.length} mis à jour.`);
        }

        if (wasLocked) await pack.configure({ locked: true });
        done++;
      }

      registerWorldBdlPacks();
      this.importState.progressPct = 100;
      this.importState.progressLabel = "Importation terminée avec succès !";
      ui.notifications.info("Importation PDF terminée ! Les Compendiums sont prêts et reliés au système.");
    } catch (err) {
      console.error(`${SYSTEM_ID} | Erreur import compendiums :`, err);
      this._log(`ERREUR IMPORT : ${err.message}`);
      ui.notifications.error(`Erreur lors de l'import : ${err.message}`);
    } finally {
      this.importState.busy = false;
      this.render();
    }
  }
}
