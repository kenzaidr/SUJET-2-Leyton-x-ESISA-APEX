// Démarrage et navigation. L'adresse décide de l'écran affiché :
//   #/                     dépôt
//   #/dossiers/D001/suivi  progression
//   #/dossiers/D001/rapport
import { MODE_FACTICE } from "./api.js";
import { el } from "./dom.js";
import { ecranDepot } from "./ecran-depot.js";
import { ecranRapport } from "./ecran-rapport.js";
import { ecranSuivi } from "./ecran-suivi.js";

const ecran = document.getElementById("ecran");
const ETAPES = [
  { id: "depot", nom: "Documents" },
  { id: "suivi", nom: "Analyse" },
  { id: "rapport", nom: "Rapport" },
];
const ECRANS = { suivi: ecranSuivi, rapport: ecranRapport };

let adresse = location.hash; // adresse de l'écran affiché
let quitter = null; // arrête ce que l'écran précédent faisait encore

function dessinerNavigation(active, id) {
  const position = ETAPES.findIndex((e) => e.id === active);
  const etapes = ETAPES.map((etape, i) => {
    const contenu = [el("span", { class: "pastille", "aria-hidden": "true" }, String(i + 1)), etape.nom];
    if (i > position) return el("li", { class: "etape a-venir" }, contenu);
    const adresse = etape.id === "depot" ? "#/" : `#/dossiers/${encodeURIComponent(id)}/${etape.id}`;
    const courante = i === position;
    return el(
      "li",
      {},
      el("a", { class: "etape", href: adresse, "aria-current": courante ? "step" : null }, contenu),
    );
  });
  document
    .getElementById("navigation")
    .replaceChildren(el("a", { class: "marque", href: "#/" }, "SourCIR"), el("ol", {}, etapes));
}

function afficher() {
  quitter?.();
  const [, id, nom] = location.hash.match(/^#\/dossiers\/([^/]+)\/(suivi|rapport)$/) ?? [];
  const dossierId = id && decodeURIComponent(id);
  dessinerNavigation(nom ?? "depot", dossierId);
  const arret = new AbortController();
  quitter = () => arret.abort();
  const conteneur = el("div");
  ecran.replaceChildren(conteneur);
  (ECRANS[nom] ?? ecranDepot)(conteneur, dossierId, arret.signal);
  window.scrollTo(0, 0);
}

if (MODE_FACTICE) {
  const bandeau = document.getElementById("bandeau");
  bandeau.textContent =
    "Démonstration : l'analyse est simulée et les sources sont inventées. Vos fichiers ne sont ni lus ni envoyés, et le rapport est toujours celui du client fictif AquaSense.";
  bandeau.hidden = false;
}

// Un écran signale un texte non enregistré avec l'attribut data-modifie.
const nonEnregistre = () => ecran.querySelector("[data-modifie]") !== null;
window.addEventListener("beforeunload", (e) => {
  if (nonEnregistre()) e.preventDefault();
});
window.addEventListener("hashchange", () => {
  if (location.hash === adresse) return;
  if (nonEnregistre() && !confirm("Quitter sans enregistrer vos modifications ?")) {
    history.pushState(null, "", adresse || "#/");
    return;
  }
  adresse = location.hash;
  afficher();
  ecran.focus();
});
afficher();
