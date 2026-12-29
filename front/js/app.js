// Démarrage et navigation. L'adresse décide de l'écran affiché :
//   #/                              liste des dossiers
//   #/nouveau                       nouveau dossier
//   #/dossiers/D001/documents       ou comprehension, sources, rapport
//   #/evaluation
import { MODE_FACTICE } from "./api.js";
import { el, messageErreur } from "./dom.js";
import { ecranComprehension } from "./ecran-comprehension.js";
import { ecranDocuments } from "./ecran-documents.js";
import { ecranDossiers } from "./ecran-dossiers.js";
import { ecranEvaluation } from "./ecran-evaluation.js";
import { ecranRapport } from "./ecran-rapport.js";
import { ecranSources } from "./ecran-sources.js";
import { dessinerNavigation } from "./navigation.js";

const ecran = document.getElementById("ecran");
const ECRANS = {
  dossiers: ["Dossiers", ecranDossiers],
  nouveau: ["Nouveau dossier", ecranDocuments],
  evaluation: ["Évaluation du modèle", ecranEvaluation],
  documents: ["Documents", ecranDocuments],
  comprehension: ["Compréhension", ecranComprehension],
  sources: ["Sources", ecranSources],
  rapport: ["Rapport", ecranRapport],
};

let adresse = location.hash; // adresse de l'écran affiché
let quitter = null; // arrête ce que l'écran précédent faisait encore

function lireAdresse() {
  const [, id, nom] =
    location.hash.match(/^#\/dossiers\/([^/]+)\/(documents|comprehension|sources|rapport)$/) ?? [];
  if (id) return { id: decodeURIComponent(id), nom };
  if (location.hash === "#/nouveau") return { nom: "nouveau" };
  if (location.hash === "#/evaluation") return { nom: "evaluation" };
  return { nom: "dossiers" };
}

// Chaque écran reçoit sa zone et un objet « page » :
//   id : dossier ouvert        signal : prévient que l'écran est quitté
//   rafraichir() : redessine la colonne de gauche      aller(étape) : change de page
//   signaler(erreur) : affiche une erreur en haut
async function afficher() {
  quitter?.();
  const arret = new AbortController();
  quitter = () => arret.abort();
  const { id, nom } = lireAdresse();
  const [titre, dessiner] = ECRANS[nom];
  document.title = `${titre} – SourCIR`;

  const erreurs = el("div", { "aria-live": "assertive" });
  const zone = el("div", { class: "page" });
  const page = {
    id,
    nom,
    signal: arret.signal,
    rafraichir: () => dessinerNavigation({ id, nom }),
    aller: (etape, dossierId = id) => {
      location.hash = `#/dossiers/${encodeURIComponent(dossierId)}/${etape}`;
    },
    signaler: (erreur) => {
      if (arret.signal.aborted) return;
      erreurs.replaceChildren(messageErreur(erreur));
      erreurs.scrollIntoView({ block: "nearest" });
    },
    effacerErreur: () => erreurs.replaceChildren(),
  };
  ecran.replaceChildren(erreurs, zone);
  window.scrollTo(0, 0);
  page.rafraichir();
  try {
    await dessiner(zone, page);
  } catch (erreur) {
    page.signaler(erreur);
  }
}

if (MODE_FACTICE) {
  const bandeau = document.getElementById("bandeau");
  bandeau.textContent =
    "Démonstration : analyse simulée, sources et chiffres inventés. Vos fichiers ne sont ni lus ni envoyés, et le contenu est toujours celui du client fictif AquaSense.";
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
  ecran.focus({ preventScroll: true });
});
afficher();
