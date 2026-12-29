// Remplace l'API tant que T16 n'est pas prête : mêmes fonctions, mêmes formats de réponse.
// Les fichiers déposés ne sont ni lus ni envoyés. Le contenu est toujours celui d'AquaSense.
import { accorder } from "./dom.js";
import { bilanSection, estValidee } from "./rapport.js";

// Étapes du pipeline, dans l'ordre. « partie » : page du site qui affiche le résultat.
// « duree » : temps simulé, en secondes.
const ETAPES = [
  { id: "ingestion", partie: "comprehension", duree: 2, detail: (d) => accorder(d.fichiers.length, "fichier reçu", "fichiers reçus") },
  { id: "comprehension", partie: "comprehension", duree: 3, detail: () => "5 verrous détectés" },
  { id: "recherche", partie: "sources", duree: 3, detail: () => "96 sources candidates" },
  { id: "classement", partie: "sources", duree: 2, detail: () => "10 sources retenues" },
  { id: "redaction", partie: "rapport", duree: 3, detail: () => "8 citations contrôlées" },
];
const PARTIES = ["comprehension", "sources", "rapport"];

// sessionStorage : les dossiers survivent à un rechargement, pas à la fermeture de l'onglet.
const CLE = "sourcir-dossiers";

async function charger(nom) {
  const reponse = await fetch(`donnees/${nom}.json`);
  if (!reponse.ok) throw new Error(`Le fichier donnees/${nom}.json est introuvable.`);
  return reponse.json();
}

async function lireTout() {
  const enregistres = sessionStorage.getItem(CLE);
  if (enregistres) return JSON.parse(enregistres);
  // Premier passage : AquaSense est déjà traité jusqu'au rapport.
  const { aquasense } = await charger("dossiers");
  const comprehension = await charger("comprehension");
  for (const v of comprehension.verrous) v.statut = v.id === "V5" ? "rejete" : "valide";
  comprehension.verrous.at(-1).motif = "choix fournisseur, pas d'incertitude scientifique.";
  const finie = { lance_a: 0, panne: null };
  const parties = { comprehension: finie, sources: finie, rapport: finie };
  return ecrireTout({ D001: { ...aquasense, parties, comprehension, avis: {}, rapport: null } });
}

function ecrireTout(dossiers) {
  sessionStorage.setItem(CLE, JSON.stringify(dossiers));
  return dossiers;
}

async function lire(id) {
  const dossier = (await lireTout())[id];
  if (!dossier) throw new Error("Ce dossier n'existe pas ou plus. Créez-le à nouveau.");
  return dossier;
}

async function modifier(id, changements) {
  const dossier = { ...(await lire(id)), ...changements };
  ecrireTout({ ...(await lireTout()), [id]: dossier });
  return dossier;
}

// --- Dossiers et fichiers ---

export async function listerDossiers() {
  const { autres } = await charger("dossiers");
  const origine = await charger("rapport");
  const ouverts = Object.values(await lireTout()).map((d) => {
    const rapport = d.rapport ?? origine;
    const fait = (partie) => etatPartie(d, partie) === "terminee";
    const bilans = rapport.sections.map((s) => bilanSection(rapport, s));
    let suite = { etape: 2, statut: "analyse_en_cours" };
    if (fait("rapport")) {
      suite = { etape: 4, statut: rapport.sections.every(estValidee) ? "valide" : "brouillon_a_relire" };
    } else if (fait("sources")) suite = { etape: 3, statut: "sources_a_relire" };
    else if (fait("comprehension")) suite = { etape: 2, statut: "verrous_a_valider" };
    return {
      ...d,
      ...suite,
      citations_a_relire: fait("rapport")
        ? bilans.reduce((total, b) => total + b.nonSoutenues + b.aVerifier, 0)
        : 0,
    };
  });
  return [...ouverts, ...autres.map((d) => ({ ...d, exemple: true }))];
}

const decrire = (fichier) => ({
  nom: fichier.name,
  taille: fichier.size,
  type: null,
  pages: null,
  passages: null,
  statut: "a_lire",
  depose_le: new Date().toLocaleDateString("sv"), // AAAA-MM-JJ
});

export async function creerDossier({ nomClient, dateDebutTravaux, fichiers }) {
  const dossiers = await lireTout();
  const id = `D${100 + Object.keys(dossiers).length}`;
  const dossier = {
    dossier_id: id,
    nom_client: nomClient,
    projet: null,
    dispositif: "CIR",
    domaine: null,
    cree_le: new Date().toLocaleDateString("sv"),
    date_debut_travaux: dateDebutTravaux,
    consultant: "C. Roche",
    fichiers: fichiers.map(decrire),
    couverture: null,
    parties: {},
    comprehension: null,
    avis: {},
    rapport: null,
  };
  ecrireTout({ ...dossiers, [id]: dossier });
  return dossier;
}

export const lireDossier = lire;

export async function ajouterFichiers(id, fichiers) {
  const dossier = await lire(id);
  return modifier(id, { fichiers: [...dossier.fichiers, ...fichiers.map(decrire)] });
}

export async function retirerFichier(id, nom) {
  const dossier = await lire(id);
  return modifier(id, { fichiers: dossier.fichiers.filter((f) => f.nom !== nom) });
}

// --- Analyse simulée ---

// Relancer une partie efface les résultats des parties suivantes, qui en dépendent.
export async function lancerAnalyse(id, partie) {
  const dossier = await lire(id);
  // Pour montrer une erreur : ouvrir /?panne=recherche. Relancer fait réussir l'étape.
  const demandee = new URLSearchParams(location.search).get("panne");
  const panne = dossier.parties[partie] ? null : demandee;
  const avant = PARTIES.slice(0, PARTIES.indexOf(partie));
  const parties = Object.fromEntries(avant.map((p) => [p, dossier.parties[p]]));
  parties[partie] = { lance_a: Date.now(), panne };
  const changements = { parties, rapport: null };
  if (partie === "comprehension") {
    changements.comprehension = null;
    changements.avis = {};
    changements.fichiers = dossier.fichiers.map((f) => (f.statut === "a_lire" ? { ...f, statut: "lu" } : f));
  }
  await modifier(id, changements);
  return lireAnalyse(id);
}

function etapesDe(dossier) {
  return PARTIES.flatMap((partie) => {
    const lancement = dossier.parties[partie];
    const ecoule = lancement ? (Date.now() - lancement.lance_a) / 1000 : -1;
    let debut = 0;
    let arret = false;
    return ETAPES.filter((e) => e.partie === partie).map((etape) => {
      const fin = debut + etape.duree;
      let statut = "en_attente";
      if (!arret && ecoule >= fin) statut = lancement.panne === etape.id ? "erreur" : "terminee";
      else if (!arret && ecoule >= debut) statut = "en_cours";
      arret ||= statut === "erreur";
      debut = fin;
      return { id: etape.id, statut, detail: statut === "terminee" ? etape.detail(dossier) : null };
    });
  });
}

function etatPartie(dossier, partie) {
  const derniere = ETAPES.findLast((e) => e.partie === partie).id;
  return etapesDe(dossier).find((e) => e.id === derniere).statut;
}

export async function lireAnalyse(id) {
  const etapes = etapesDe(await lire(id));
  const erreur = etapes.some((e) => e.statut === "erreur") ? "Panne simulée pour la démonstration." : null;
  return { etapes, erreur };
}

// --- Résultats, puis corrections du consultant ---

export async function lireComprehension(id) {
  return (await lire(id)).comprehension ?? charger("comprehension");
}

export async function enregistrerComprehension(id, comprehension) {
  return (await modifier(id, { comprehension })).comprehension;
}

export async function lireSources(id) {
  const { avis } = await lire(id);
  const reponse = await charger("sources");
  return { ...reponse, sources: reponse.sources.map((s) => ({ ...s, avis: avis[s.source_id] ?? null })) };
}

export async function noterSource(id, sourceId, avis) {
  const dossier = await lire(id);
  await modifier(id, { avis: { ...dossier.avis, [sourceId]: avis } });
  return { source_id: sourceId, avis };
}

export async function lireRapport(id) {
  return (await lire(id)).rapport ?? charger("rapport");
}

export async function enregistrerRapport(id, rapport) {
  return (await modifier(id, { rapport })).rapport;
}

export const lireEvaluation = () => charger("evaluation");
