// T17.2 : suivre les cinq étapes du pipeline, puis ouvrir le rapport.
import { lancerAnalyse, lireAnalyse, lireDossier } from "./api.js";
import { accorder, el, messageErreur } from "./dom.js";

const INTERVALLE_MS = 1000;

const NOMS = {
  ingestion: ["Lecture des documents", "Extraire le texte des fichiers"],
  comprehension: ["Compréhension du projet", "Trouver le sujet, les mots-clés et les verrous"],
  recherche: ["Recherche de sources", "Interroger les bases d'articles et de brevets"],
  classement: ["Classement des sources", "Garder les 10 sources les plus pertinentes"],
  redaction: ["Rédaction et vérification", "Écrire le brouillon et contrôler chaque citation"],
};
const STATUTS = {
  en_attente: "En attente",
  en_cours: "En cours",
  terminee: "Terminé",
  erreur: "Échec",
};
const SYMBOLES = { en_attente: "", en_cours: "", terminee: "✓", erreur: "!" };

export async function ecranSuivi(conteneur, id, signal) {
  const titre = el("h1", {}, "Analyse du dossier");
  const resume = el("p", { class: "chapeau", role: "status" });
  const liste = el("ol", { class: "carte progression" });
  const pied = el("div", { class: "actions" });
  conteneur.append(titre, resume, liste, pied);

  const adresseRapport = `#/dossiers/${encodeURIComponent(id)}/rapport`;
  let vueEnCours = false; // vrai si l'analyse tournait pendant que l'écran était ouvert

  function dessiner(analyse) {
    liste.replaceChildren(
      ...analyse.etapes.map((etape) => {
        const [nom, description] = NOMS[etape.id] ?? [etape.id, ""];
        return el(
          "li",
          { class: etape.statut },
          el("span", { class: "pastille", "aria-hidden": "true" }, SYMBOLES[etape.statut]),
          el(
            "div",
            {},
            el("strong", {}, nom),
            el("span", { class: "discret" }, etape.detail ?? description),
          ),
          el("span", { class: "statut" }, STATUTS[etape.statut]),
        );
      }),
    );
    const finies = analyse.etapes.filter((e) => e.statut === "terminee").length;
    const texte = {
      en_attente: "L'analyse n'a pas encore commencé.",
      en_cours: `${accorder(finies, "étape terminée", "étapes terminées")} sur ${analyse.etapes.length}. Vous pouvez laisser cette page ouverte.`,
      terminee: "L'analyse est terminée, le brouillon est prêt.",
      erreur: "L'analyse s'est arrêtée avant la fin.",
    }[analyse.statut];
    // Ne réécrire que si le texte change, sinon un lecteur d'écran le répète chaque seconde.
    if (resume.textContent !== texte) resume.textContent = texte;
  }

  const bouton = (texte, action) =>
    el("button", { class: "bouton principal", type: "button", onclick: action }, texte);

  async function relancer() {
    pied.replaceChildren();
    try {
      await lancerAnalyse(id);
    } catch (erreur) {
      if (!signal.aborted) pied.replaceChildren(messageErreur(erreur, bouton("Réessayer", relancer)));
      return;
    }
    suivre();
  }

  async function suivre() {
    pied.replaceChildren();
    while (!signal.aborted) {
      let analyse;
      try {
        analyse = await lireAnalyse(id);
      } catch (erreur) {
        if (!signal.aborted) pied.replaceChildren(messageErreur(erreur, bouton("Réessayer", suivre)));
        return;
      }
      if (signal.aborted) return;
      dessiner(analyse);
      if (analyse.statut === "terminee") {
        if (vueEnCours) location.hash = adresseRapport;
        else pied.replaceChildren(el("a", { class: "bouton principal", href: adresseRapport }, "Ouvrir le rapport"));
        return;
      }
      if (analyse.statut === "erreur") {
        const erreur = new Error(analyse.erreur ?? "Une étape a échoué.");
        pied.replaceChildren(messageErreur(erreur, bouton("Relancer l'analyse", relancer)));
        return;
      }
      if (analyse.statut === "en_attente") {
        pied.replaceChildren(bouton("Lancer l'analyse", relancer));
        return;
      }
      vueEnCours = true;
      await new Promise((suite) => setTimeout(suite, INTERVALLE_MS));
    }
  }

  suivre();
  try {
    const dossier = await lireDossier(id);
    titre.textContent = `Analyse du dossier ${dossier.nom_client}`;
  } catch {
    // Le titre reste générique : l'erreur est déjà affichée par suivre().
  }
}
