// Colonne de gauche : pages générales, puis les quatre étapes du dossier ouvert.
import { MODE_FACTICE, lireAnalyse, lireComprehension, lireDossier, lireRapport, lireSources } from "./api.js";
import { accorder, el } from "./dom.js";
import { icone } from "./icones.js";
import { etatPartie } from "./progression.js";
import { bilanSection, estValidee } from "./rapport.js";

const nav = document.getElementById("navigation");
const CLE_DERNIER = "sourcir-dernier-dossier";
let demande = 0; // numéro du dernier dessin demandé : une réponse plus ancienne est ignorée

// Texte affiché sous chaque étape, et si elle est terminée pour le consultant.
async function etatsEtapes(id, dossier) {
  const analyse = await lireAnalyse(id);
  const partie = (nom) => etatPartie(analyse, nom);
  const enAttente = { en_attente: "—", en_cours: "Analyse en cours", erreur: "Analyse interrompue" };

  const etats = {
    documents: { fait: partie("comprehension") === "terminee", texte: accorder(dossier.fichiers.length, "fichier") },
    comprehension: { fait: false, texte: enAttente[partie("comprehension")] },
    sources: { fait: false, texte: enAttente[partie("sources")] },
    rapport: { fait: false, texte: enAttente[partie("rapport")] },
  };
  if (partie("comprehension") === "terminee") {
    const { verrous } = await lireComprehension(id);
    const aRevoir = verrous.filter((v) => v.statut === "a_revoir").length;
    const valides = verrous.filter((v) => v.statut === "valide").length;
    etats.comprehension = {
      fait: !aRevoir,
      texte: aRevoir ? `${accorder(aRevoir, "verrou")} à revoir` : accorder(valides, "verrou validé", "verrous validés"),
    };
  }
  if (partie("sources") === "terminee") {
    const { sources } = await lireSources(id);
    const annotees = sources.filter((s) => s.avis !== null).length;
    etats.sources = {
      fait: partie("rapport") === "terminee",
      texte: `${sources.length} retenues${annotees ? ` · ${accorder(annotees, "annotée")}` : ""}`,
    };
  }
  if (partie("rapport") === "terminee") {
    const rapport = await lireRapport(id);
    const bilans = rapport.sections.map((s) => bilanSection(rapport, s));
    const reste = bilans.reduce((n, b) => n + b.nonSoutenues + b.aVerifier + b.aCompleter, 0);
    const valide = rapport.sections.every(estValidee);
    etats.rapport = {
      fait: valide,
      texte: valide ? "Validé" : `Brouillon${reste ? ` · ${reste} à traiter` : ""}`,
    };
  }
  return etats;
}

const ETAPES = [
  ["documents", "Documents"],
  ["comprehension", "Compréhension"],
  ["sources", "Sources"],
  ["rapport", "Rapport"],
];

function lienPage(adresse, nom, dessin, active) {
  return el(
    "a",
    { class: `lien-page ${active ? "active" : ""}`, href: adresse, "aria-current": active ? "page" : null },
    icone(dessin, 16, 2),
    nom,
  );
}

function blocDossier(id, dossier, etats, page) {
  const annee = dossier.date_debut_travaux.slice(0, 4);
  return el(
    "div",
    { class: "groupe" },
    el("span", { class: "titre-groupe" }, page.id ? "Dossier" : "Dernier dossier ouvert"),
    el(
      "div",
      { class: "carte-dossier" },
      el("strong", {}, dossier.nom_client),
      el("span", {}, [`${dossier.dispositif} ${annee}`, dossier.projet].filter(Boolean).join(" · ")),
    ),
    el(
      "ol",
      {},
      ETAPES.map(([cle, nom], i) => {
        const active = page.id && page.nom === cle;
        const { fait, texte } = etats[cle];
        return el(
          "li",
          {},
          el(
            "a",
            {
              class: `etape ${active ? "active" : ""} ${fait ? "faite" : ""}`,
              href: `#/dossiers/${encodeURIComponent(id)}/${cle}`,
              "aria-current": active ? "page" : null,
            },
            el("span", { class: "pastille" }, fait && !active ? icone("coche", 12, 3) : String(i + 1)),
            el("span", {}, el("strong", {}, nom), el("small", {}, texte)),
          ),
        );
      }),
    ),
  );
}

export async function dessinerNavigation(page) {
  const numero = ++demande;
  const id = page.id ?? sessionStorage.getItem(CLE_DERNIER) ?? (MODE_FACTICE ? "D001" : null);
  let bloc = null;
  if (id && page.nom !== "nouveau") {
    try {
      const dossier = await lireDossier(id);
      bloc = blocDossier(id, dossier, await etatsEtapes(id, dossier), page);
      sessionStorage.setItem(CLE_DERNIER, id);
    } catch {
      // Dossier introuvable ou API arrêtée : la page centrale affiche déjà l'erreur.
    }
  }
  if (numero !== demande) return;
  nav.replaceChildren(
    ...[
      el(
        "a",
        { class: "marque", href: "#/" },
        el("span", { class: "logo" }, icone("document", 16, 2.2)),
        el("span", {}, el("strong", {}, "SourCIR"), el("small", {}, "Assistant CIR")),
      ),
      el(
        "div",
        { class: "groupe" },
        el("span", { class: "titre-groupe" }, "Espace de travail"),
        lienPage("#/", "Dossiers", "dossier", page.nom === "dossiers" || page.nom === "nouveau"),
        lienPage("#/evaluation", "Évaluation du modèle", "graphique", page.nom === "evaluation"),
      ),
      bloc,
      el(
        "div",
        { class: "profil" },
        el("span", { class: "initiales", "aria-hidden": "true" }, "CR"),
        el("span", {}, el("strong", {}, "Camille Roche"), el("small", {}, "Consultante innovation")),
      ),
    ].filter(Boolean),
  );
}
