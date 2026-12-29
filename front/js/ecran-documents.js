// T17.1 : déposer les documents du client et lancer l'analyse.
// La même page sert à créer un dossier et à compléter un dossier existant.
import {
  MODE_FACTICE,
  ajouterFichiers,
  creerDossier,
  lancerAnalyse,
  lireAnalyse,
  lireDossier,
  retirerFichier,
} from "./api.js";
import { accorder, bouton, dateLisible, el, entete } from "./dom.js";
import { icone } from "./icones.js";
import { boutonLancer, etatPartie } from "./progression.js";

const EXTENSIONS = [".pdf", ".docx"];
const TAILLE_MAX_MO = 50;
const FICHIERS_EXEMPLE = [
  "CDC_AquaSense_capteur_v3.pdf",
  "CR_COPIL_mars_2026.docx",
  "Note_technique_traitement_signal.pdf",
  "Rapport_essais_terrain_secteur_Est.pdf",
];
const PIECES_ATTENDUES = [
  "Objectifs et contexte du projet",
  "Difficultés techniques rencontrées",
  "Résultats d'essais chiffrés",
  "Chronologie des travaux",
  "Personnel affecté et diplômes",
];

function refus(fichier, nomsDeposes) {
  const nom = fichier.name.toLowerCase();
  if (!EXTENSIONS.some((e) => nom.endsWith(e))) return "format non accepté, déposez un PDF ou un Word (.docx)";
  if (fichier.size === 0) return "le fichier est vide";
  if (fichier.size > TAILLE_MAX_MO * 1024 * 1024) return `le fichier dépasse ${TAILLE_MAX_MO} Mo`;
  if (nomsDeposes.includes(fichier.name)) return "un fichier du même nom est déjà déposé";
  return null;
}

function taille(octets) {
  const ko = octets / 1024;
  return ko < 1024
    ? `${Math.max(1, Math.round(ko))} Ko`
    : `${(ko / 1024).toFixed(1).replace(".", ",")} Mo`;
}

// --- Morceaux de page communs ---

// Zone de dépôt. « recevoir » reçoit la liste des fichiers choisis ou glissés.
function zoneDepot(recevoir) {
  const choix = el("input", {
    id: "fichiers",
    class: "invisible",
    type: "file",
    multiple: true,
    accept: EXTENSIONS.join(","),
    onchange: () => {
      const fichiers = [...choix.files];
      choix.value = ""; // permet de choisir à nouveau un fichier retiré
      recevoir(fichiers);
    },
  });
  const zone = el(
    "label",
    {
      class: "zone-depot",
      for: "fichiers",
      ondragover: (e) => {
        e.preventDefault();
        zone.classList.add("survol");
      },
      ondragleave: () => zone.classList.remove("survol"),
      ondrop: (e) => {
        e.preventDefault();
        zone.classList.remove("survol");
        recevoir([...e.dataTransfer.files]);
      },
    },
    el("span", { class: "rond" }, icone("depot", 22, 2)),
    el("strong", {}, "Glissez-déposez vos fichiers ici"),
    el(
      "span",
      { class: "discret" },
      `PDF ou Word (.docx), ${TAILLE_MAX_MO} Mo maximum par fichier · cahier des charges, comptes-rendus, notes techniques, rapports d'essais`,
    ),
    el("span", { class: "btn" }, "Parcourir les fichiers"),
  );
  return [choix, zone];
}

function etatLecture(f) {
  if (f.statut === "sans_texte") {
    return el(
      "span",
      { class: "etat ambre" },
      icone("attention", 14, 2.2),
      el("span", {}, "Scan sans texte", el("small", {}, "Fichier ignoré par l'analyse")),
    );
  }
  if (f.statut === "a_lire") return el("span", { class: "etat" }, "À lire");
  return el(
    "span",
    { class: "etat vert" },
    icone("coche"),
    f.passages === null ? "Lu" : `Lu · ${accorder(f.passages, "passage")}`,
  );
}

function tableFichiers(fichiers, retirer) {
  const pages = fichiers.reduce((n, f) => n + (f.pages ?? 0), 0);
  const passages = fichiers.reduce((n, f) => n + (f.passages ?? 0), 0);
  return el(
    "section",
    { class: "carte grand", "aria-labelledby": "titre-fichiers" },
    el(
      "div",
      { class: "barre" },
      el("h2", { id: "titre-fichiers" }, "Fichiers déposés ", el("span", { class: "nombre" }, `· ${fichiers.length}`)),
      pages
        ? el("span", { class: "discret" }, `${pages} pages · ${passages.toLocaleString("fr-FR")} passages indexés`)
        : null,
    ),
    fichiers.length
      ? el(
          "div",
          { class: "defile" },
          el(
            "table",
            { class: "fichiers" },
            el(
              "thead",
              {},
              el(
                "tr",
                {},
                ["Fichier", "Type détecté", "Pages", "État de lecture"].map((t) => el("th", { scope: "col" }, t)),
                el("th", { scope: "col" }, el("span", { class: "invisible" }, "Actions")),
              ),
            ),
            el(
              "tbody",
              {},
              fichiers.map((f) => {
                const pdf = f.nom.toLowerCase().endsWith(".pdf");
                return el(
                  "tr",
                  {},
                  el(
                    "td",
                    {},
                    el(
                      "div",
                      { class: "fichier" },
                      el("span", { class: `format ${pdf ? "pdf" : "doc"}`, "aria-hidden": "true" }, pdf ? "PDF" : "DOC"),
                      el(
                        "span",
                        {},
                        el("strong", {}, f.nom),
                        el("small", {}, `${taille(f.taille)}${f.depose_le ? ` · déposé le ${dateLisible(f.depose_le, "short")}` : ""}`),
                      ),
                    ),
                  ),
                  el("td", {}, f.type ?? "Non déterminé"),
                  el("td", { class: "chiffres" }, f.pages === null ? "—" : String(f.pages)),
                  el("td", {}, etatLecture(f)),
                  el(
                    "td",
                    {},
                    bouton(icone("croix", 14, 2.2), () => retirer(f), {
                      class: "btn carre sans-bord",
                      "aria-label": `Retirer ${f.nom}`,
                      title: "Retirer",
                    }),
                  ),
                );
              }),
            ),
          ),
        )
      : el("p", { class: "aucun" }, "Aucun fichier pour l'instant."),
  );
}

function couverture(pieces) {
  const dessins = { present: "coche", partiel: "partiel", absent: "cercle" };
  const lignes = pieces ?? PIECES_ATTENDUES.map((piece) => ({ piece, statut: "absent", detail: null }));
  return el(
    "aside",
    { class: "carte petit-cote", "aria-labelledby": "titre-couverture" },
    el("h2", { id: "titre-couverture" }, "Couverture du dossier"),
    el("p", { class: "discret" }, "Pièces attendues pour rédiger un rapport CIR complet."),
    el(
      "ul",
      { class: "pieces" },
      lignes.map((p) =>
        el(
          "li",
          { class: p.statut },
          icone(dessins[p.statut], 16, p.statut === "present" ? 2.5 : 2.2),
          el("span", {}, p.piece, p.detail ? el("span", { class: "discret" }, ` — ${p.detail}`) : null),
        ),
      ),
    ),
    pieces ? null : el("p", { class: "discret" }, "À vérifier vous-même : l'analyse ne l'a pas encore évaluée."),
    el(
      "p",
      { class: "note" },
      MODE_FACTICE
        ? "En démonstration, vos fichiers restent dans ce navigateur."
        : "Utilisez uniquement des dossiers fictifs : aucune donnée client réelle.",
    ),
  );
}

// --- Page ---

export function ecranDocuments(zone, page) {
  return page.id ? dossierExistant(zone, page) : nouveauDossier(zone, page);
}

const TEXTE =
  "Déposez les pièces techniques du client. L'outil en extrait le texte, puis s'en sert pour identifier le projet et ses verrous.";

function nouveauDossier(zone, page) {
  let fichiers = [];
  const nom = el("input", { id: "nom", required: true, maxlength: "120", autocomplete: "off" });
  const date = el("input", {
    id: "date",
    type: "date",
    required: true,
    max: new Date().toLocaleDateString("sv"), // AAAA-MM-JJ
    "aria-describedby": "aide-date",
  });
  const liste = el("div", { class: "colonnes" });
  const analyser = el(
    "button",
    { class: "btn principal", type: "submit", form: "formulaire" },
    "Analyser le projet",
    icone("fleche"),
  );

  function recevoir(nouveaux) {
    page.effacerErreur();
    const refuses = [];
    for (const fichier of nouveaux) {
      const raison = refus(fichier, fichiers.map((f) => f.name));
      if (raison) refuses.push(`${fichier.name} : ${raison}.`);
      else fichiers.push(fichier);
    }
    if (refuses.length) page.signaler(new Error(refuses.join("\n")));
    dessiner();
  }

  function dessiner() {
    const lignes = fichiers.map((f) => ({
      nom: f.name,
      taille: f.size,
      type: null,
      pages: null,
      passages: null,
      statut: "a_lire",
    }));
    const retirer = ({ nom: retire }) => {
      fichiers = fichiers.filter((f) => f.name !== retire);
      dessiner();
    };
    liste.replaceChildren(tableFichiers(lignes, retirer), couverture(null));
  }

  async function envoyer(evenement) {
    evenement.preventDefault();
    if (!nom.value.trim()) return page.signaler(new Error("Indiquez le nom du client."));
    if (!fichiers.length) {
      return page.signaler(new Error("Déposez au moins un document avant de lancer l'analyse."));
    }
    page.effacerErreur();
    analyser.disabled = true;
    try {
      const dossier = await creerDossier({
        nomClient: nom.value.trim(),
        dateDebutTravaux: date.value,
        fichiers,
      });
      await lancerAnalyse(dossier.dossier_id, "comprehension");
      page.aller("comprehension", dossier.dossier_id);
    } catch (erreur) {
      analyser.disabled = false;
      page.signaler(erreur);
    }
  }

  function remplirExemple() {
    nom.value = "AquaSense";
    date.value = "2026-01-05";
    fichiers = FICHIERS_EXEMPLE.map((f) => new File(["Document fictif"], f));
    page.effacerErreur();
    dessiner();
  }

  dessiner();
  zone.append(
    entete({
      dossier: { nom_client: "Nouveau dossier" },
      etape: 1,
      titre: "Dépôt des documents",
      texte: TEXTE,
      actions: [MODE_FACTICE ? bouton("Remplir avec l'exemple AquaSense", remplirExemple) : null, analyser],
    }),
    el(
      "form",
      { id: "formulaire", class: "carte identite", onsubmit: envoyer },
      el("div", { class: "champ" }, el("label", { for: "nom" }, "Nom du client"), nom),
      el("div", { class: "champ" }, el("label", { for: "date" }, "Date de début des travaux"), date),
      el(
        "p",
        { id: "aide-date", class: "discret" },
        "L'état de l'art se juge à cette date : les sources publiées après ne comptent pas.",
      ),
    ),
    ...zoneDepot(recevoir),
    liste,
  );
}

async function dossierExistant(zone, page) {
  let [dossier, analyse] = await Promise.all([lireDossier(page.id), lireAnalyse(page.id)]);
  if (page.signal.aborted) return;
  const haut = el("div");
  const liste = el("div", { class: "colonnes" });

  function dessiner() {
    const etat = etatPartie(analyse, "comprehension");
    const jamaisLancee = etat === "en_attente";
    const adresse = `#/dossiers/${encodeURIComponent(page.id)}/comprehension`;
    haut.replaceChildren(
      entete({
        dossier,
        etape: 1,
        titre: "Dépôt des documents",
        texte: `${TEXTE} Travaux commencés le ${dateLisible(dossier.date_debut_travaux)}.`,
        actions: jamaisLancee
          ? [boutonLancer(page.id, "comprehension", "Analyser le projet", { page })]
          : [
              boutonLancer(page.id, "comprehension", "Relancer l'analyse", {
                principal: false,
                avertir: "Relancer l'analyse efface la compréhension, les sources et le rapport, avec vos corrections. Continuer ?",
                page,
              }),
              el("a", { class: "btn principal", href: adresse }, "Voir la compréhension", icone("fleche")),
            ],
      }),
    );
    liste.replaceChildren(tableFichiers(dossier.fichiers, retirer), couverture(dossier.couverture));
  }

  async function changer(action) {
    page.effacerErreur();
    try {
      dossier = await action();
    } catch (erreur) {
      page.signaler(erreur);
      return;
    }
    if (page.signal.aborted) return;
    dessiner();
    page.rafraichir();
  }

  const retirer = (f) => {
    if (confirm(`Retirer ${f.nom} du dossier ?`)) changer(() => retirerFichier(page.id, f.nom));
  };

  async function recevoir(nouveaux) {
    const acceptes = [];
    const refuses = [];
    for (const fichier of nouveaux) {
      const noms = [...dossier.fichiers.map((f) => f.nom), ...acceptes.map((f) => f.name)];
      const raison = refus(fichier, noms);
      if (raison) refuses.push(`${fichier.name} : ${raison}.`);
      else acceptes.push(fichier);
    }
    if (acceptes.length) await changer(() => ajouterFichiers(page.id, acceptes));
    if (refuses.length) page.signaler(new Error(refuses.join("\n")));
  }

  dessiner();
  zone.append(haut, ...zoneDepot(recevoir), liste);
}
