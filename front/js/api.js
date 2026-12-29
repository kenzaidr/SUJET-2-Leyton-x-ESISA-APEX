// Point d'entrée unique vers les données. Les écrans appellent ces fonctions sans savoir
// si la réponse vient de l'API ou des fausses données.
import { API_URL } from "./config.js";
import * as factice from "./api-factice.js";

export const MODE_FACTICE = API_URL === null;

async function appeler(methode, chemin, corps) {
  const options = { method: methode };
  if (corps instanceof FormData) options.body = corps;
  else if (corps !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(corps);
  }
  let reponse;
  try {
    reponse = await fetch(API_URL + chemin, options);
  } catch {
    throw new Error("L'API ne répond pas. Vérifiez qu'elle est démarrée, puis réessayez.");
  }
  if (!reponse.ok) {
    // FastAPI décrit ses erreurs dans le champ "detail".
    const erreur = await reponse.json().catch(() => null);
    const detail = typeof erreur?.detail === "string" ? erreur.detail : null;
    throw new Error(detail ?? `L'API a répondu avec une erreur ${reponse.status}.`);
  }
  return reponse.json();
}

const chemin = (id, suite = "") => `/dossiers/${encodeURIComponent(id)}${suite}`;

function formulaire(champs, fichiers) {
  const corps = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) corps.append(nom, valeur);
  for (const fichier of fichiers) corps.append("fichiers", fichier);
  return corps;
}

const reelle = {
  listerDossiers: () => appeler("GET", "/dossiers"),
  creerDossier: ({ nomClient, dateDebutTravaux, fichiers }) =>
    appeler(
      "POST",
      "/dossiers",
      formulaire({ nom_client: nomClient, date_debut_travaux: dateDebutTravaux }, fichiers),
    ),
  lireDossier: (id) => appeler("GET", chemin(id)),
  ajouterFichiers: (id, fichiers) => appeler("POST", chemin(id, "/fichiers"), formulaire({}, fichiers)),
  retirerFichier: (id, nom) => appeler("DELETE", chemin(id, `/fichiers/${encodeURIComponent(nom)}`)),
  lancerAnalyse: (id, etape) => appeler("POST", chemin(id, "/analyse"), { etape }),
  lireAnalyse: (id) => appeler("GET", chemin(id, "/analyse")),
  lireComprehension: (id) => appeler("GET", chemin(id, "/comprehension")),
  enregistrerComprehension: (id, corps) => appeler("PUT", chemin(id, "/comprehension"), corps),
  lireSources: (id) => appeler("GET", chemin(id, "/sources")),
  noterSource: (id, sourceId, avis) =>
    appeler("PUT", chemin(id, "/avis"), { source_id: sourceId, avis }),
  lireRapport: (id) => appeler("GET", chemin(id, "/rapport")),
  enregistrerRapport: (id, rapport) => appeler("PUT", chemin(id, "/rapport"), rapport),
  lireEvaluation: () => appeler("GET", "/evaluation"),
};

export const {
  listerDossiers,
  creerDossier,
  lireDossier,
  ajouterFichiers,
  retirerFichier,
  lancerAnalyse,
  lireAnalyse,
  lireComprehension,
  enregistrerComprehension,
  lireSources,
  noterSource,
  lireRapport,
  enregistrerRapport,
  lireEvaluation,
} = MODE_FACTICE ? factice : reelle;
