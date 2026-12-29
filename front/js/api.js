// Point d'entrée unique vers les données. Les écrans appellent ces fonctions
// sans savoir si la réponse vient de l'API ou des fausses données.
import { API_URL } from "./config.js";
import * as factice from "./api-factice.js";

export const MODE_FACTICE = API_URL === null;

async function appeler(chemin, options) {
  let reponse;
  try {
    reponse = await fetch(API_URL + chemin, options);
  } catch {
    throw new Error("L'API ne répond pas. Vérifiez qu'elle est démarrée, puis réessayez.");
  }
  if (!reponse.ok) {
    // FastAPI décrit ses erreurs dans le champ "detail".
    const corps = await reponse.json().catch(() => null);
    const detail = typeof corps?.detail === "string" ? corps.detail : null;
    throw new Error(detail ?? `L'API a répondu avec une erreur ${reponse.status}.`);
  }
  return reponse.json();
}

const chemin = (id, suite = "") => `/dossiers/${encodeURIComponent(id)}${suite}`;

const reelle = {
  creerDossier({ nomClient, dateDebutTravaux, fichiers }) {
    const corps = new FormData();
    corps.append("nom_client", nomClient);
    corps.append("date_debut_travaux", dateDebutTravaux);
    for (const fichier of fichiers) corps.append("fichiers", fichier);
    return appeler("/dossiers", { method: "POST", body: corps });
  },
  lireDossier: (id) => appeler(chemin(id)),
  lancerAnalyse: (id) => appeler(chemin(id, "/analyse"), { method: "POST" }),
  lireAnalyse: (id) => appeler(chemin(id, "/analyse")),
  lireSources: (id) => appeler(chemin(id, "/sources")),
  lireRapport: (id) => appeler(chemin(id, "/rapport")),
  enregistrerRapport: (id, rapport) =>
    appeler(chemin(id, "/rapport"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rapport),
    }),
};

export const {
  creerDossier,
  lireDossier,
  lancerAnalyse,
  lireAnalyse,
  lireSources,
  lireRapport,
  enregistrerRapport,
} = MODE_FACTICE ? factice : reelle;
