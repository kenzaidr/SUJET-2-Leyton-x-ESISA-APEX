// Remplace l'API tant que T16 n'est pas prête : mêmes fonctions, mêmes formats de réponse.
// Les fichiers déposés ne sont ni lus ni envoyés. Le rapport est toujours celui d'AquaSense.

import { accorder } from "./dom.js";

const CLE = "sourcir-dossier-";

// Durée simulée de chaque étape, en secondes, et texte affiché quand elle est finie.
const ETAPES = [
  { id: "ingestion", duree: 2, detail: (d) => accorder(d.fichiers.length, "fichier reçu", "fichiers reçus") },
  { id: "comprehension", duree: 3, detail: () => "1 verrou principal identifié" },
  { id: "recherche", duree: 3, detail: () => "96 sources candidates" },
  { id: "classement", duree: 2, detail: () => "10 sources retenues" },
  { id: "redaction", duree: 3, detail: () => "8 citations contrôlées" },
];

// sessionStorage : le dossier survit à un rechargement de la page, pas à la fermeture de l'onglet.
function lire(id) {
  const dossier = JSON.parse(sessionStorage.getItem(CLE + id));
  if (!dossier) throw new Error("Ce dossier n'existe pas ou plus. Déposez-le à nouveau.");
  return dossier;
}

function ecrire(dossier) {
  sessionStorage.setItem(CLE + dossier.dossier_id, JSON.stringify(dossier));
}

async function charger(nom) {
  const reponse = await fetch(`donnees/${nom}.json`);
  if (!reponse.ok) throw new Error(`Le fichier donnees/${nom}.json est introuvable.`);
  return reponse.json();
}

export async function creerDossier({ nomClient, dateDebutTravaux, fichiers }) {
  const dossier = {
    dossier_id: "D001",
    nom_client: nomClient,
    date_debut_travaux: dateDebutTravaux,
    fichiers: fichiers.map((f) => ({ nom: f.name, taille: f.size })),
  };
  ecrire(dossier);
  return dossier;
}

export async function lireDossier(id) {
  return lire(id);
}

export async function lancerAnalyse(id) {
  const dossier = lire(id);
  // Pour montrer une erreur : ouvrir /?panne=recherche. Relancer l'analyse la fait réussir.
  const panne = dossier.lance_a ? null : new URLSearchParams(location.search).get("panne");
  ecrire({ ...dossier, lance_a: Date.now(), panne, rapport: null });
  return lireAnalyse(id);
}

export async function lireAnalyse(id) {
  const dossier = lire(id);
  if (!dossier.lance_a) {
    return { statut: "en_attente", erreur: null, etapes: ETAPES.map((e) => etat(e, "en_attente")) };
  }
  const ecoule = (Date.now() - dossier.lance_a) / 1000;
  let fin = 0;
  let statut = "terminee";
  const etapes = ETAPES.map((etape) => {
    const debut = fin;
    fin += etape.duree;
    if (statut === "erreur" || ecoule < debut) {
      if (statut !== "erreur") statut = "en_cours";
      return etat(etape, "en_attente");
    }
    if (ecoule < fin) {
      statut = "en_cours";
      return etat(etape, "en_cours");
    }
    if (dossier.panne === etape.id) {
      statut = "erreur";
      return etat(etape, "erreur");
    }
    return etat(etape, "terminee", etape.detail(dossier));
  });
  const erreur = statut === "erreur" ? "Panne simulée pour la démonstration." : null;
  return { statut, erreur, etapes };
}

function etat(etape, statut, detail = null) {
  return { id: etape.id, statut, detail };
}

export const lireSources = () => charger("sources");

// Le rapport d'origine, ou la version corrigée par le consultant s'il y en a une.
export async function lireRapport(id) {
  return lire(id).rapport ?? charger("rapport");
}

export async function enregistrerRapport(id, rapport) {
  ecrire({ ...lire(id), rapport });
  return rapport;
}
