// Présentation d'une source, commune aux pages Sources et Rapport.
import { dateLisible, el } from "./dom.js";

const TYPES = {
  article: "Article",
  preprint: "Prépublication",
  conference: "Conférence",
  these: "Thèse",
  chapitre: "Chapitre",
  livre: "Livre",
  brevet: "Brevet",
};
const BASES = {
  openalex: "OpenAlex",
  semantic_scholar: "Semantic Scholar",
  arxiv: "arXiv",
  hal: "HAL",
  epo: "EPO (brevets)",
  lens: "Lens (brevets)",
};

export const nomBase = (source) => BASES[source.origine] ?? source.origine ?? "Autre";

export function etiquetteType(source) {
  const classe = source.type === "brevet" ? "brevet" : "article";
  return el("span", { class: classe }, TYPES[source.type] ?? "Source");
}

export function identite(source) {
  const auteurs = source.auteurs?.join(", ");
  const deposant = source.type === "brevet" && auteurs ? `Déposant : ${auteurs}` : auteurs;
  return [deposant, source.annee, source.revue].filter(Boolean).join(" · ");
}

// Alerte si la source est postérieure à l'année de début des travaux, sinon null.
export function alerteDate(source, dateDebut) {
  if (!source.annee || source.annee <= Number(dateDebut.slice(0, 4))) return null;
  return el(
    "p",
    { class: "alerte ambre" },
    `Publiée en ${source.annee}, après le début des travaux (${dateLisible(dateDebut)}) : elle ne décrit pas l'état de l'art de départ.`,
  );
}
