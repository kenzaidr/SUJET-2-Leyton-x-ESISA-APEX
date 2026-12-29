// Panneau de droite : la source d'une citation, ou la liste des citations à relire.
import { dateLisible, el, lienExterne } from "./dom.js";
import { etatCitation } from "./rapport.js";

export const VERDICTS = {
  soutenue: { texte: "La source soutient la phrase", compte: ["soutenue"], signe: "" },
  verifiee: { texte: "Vérifiée par le consultant", compte: ["vérifiée par le consultant", "vérifiées par le consultant"], signe: "" },
  a_verifier: { texte: "À vérifier", compte: ["à vérifier", "à vérifier"], signe: "?" },
  non_soutenue: { texte: "Non soutenue par la source", compte: ["non soutenue"], signe: "!" },
};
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
  epo: "Office européen des brevets",
  lens: "Lens",
};

export function etiquettes(source) {
  return el(
    "p",
    { class: "etiquettes" },
    el("span", {}, TYPES[source.type] ?? "Source"),
    source.origine ? el("span", {}, BASES[source.origine] ?? source.origine) : null,
    el("span", {}, `Pertinence ${source.score.toFixed(2).replace(".", ",")}`),
  );
}

export function identite(source) {
  return [source.auteurs?.join(", "), source.annee].filter(Boolean).join(", ");
}

// Alerte si la source est postérieure à l'année de début des travaux, sinon null.
export function alerteDate(source, dateDebut) {
  if (!source.annee || source.annee <= Number(dateDebut.slice(0, 4))) return null;
  return el(
    "p",
    { class: "alerte attention" },
    `Publiée en ${source.annee}, après le début des travaux (${dateLisible(dateDebut)}) : elle ne décrit pas l'état de l'art de départ.`,
  );
}

function bouton(texte, action, principal = false) {
  const classe = principal ? "bouton principal" : "bouton";
  return el("button", { class: classe, type: "button", onclick: action }, texte);
}

// actions : { precedente, suivante, fermer, verifier(oui ou non), ou null si c'est impossible }
export function detailCitation(citation, source, dateDebut, actions) {
  const etat = etatCitation(citation);
  const accord = {
    soutenue: null,
    verifiee: bouton("Annuler ma vérification", () => actions.verifier(false)),
    a_verifier: bouton("Marquer comme vérifiée", () => actions.verifier(true), true),
    non_soutenue: bouton("Marquer comme vérifiée", () => actions.verifier(true)),
  }[etat];
  return [
    el(
      "div",
      { class: "tete-panneau" },
      el("h2", {}, `Source [${citation.numero}]`),
      bouton("Précédente", actions.precedente),
      bouton("Suivante", actions.suivante),
      bouton("Fermer", actions.fermer),
    ),
    el(
      "div",
      { class: `verdict ${etat}` },
      el("strong", {}, VERDICTS[etat].texte),
      etat === "verifiee"
        ? el("p", {}, `Contrôle automatique : ${VERDICTS[citation.statut].texte.toLowerCase()}. ${citation.explication}`)
        : el("p", {}, citation.explication),
    ),
    el("h3", {}, "Phrase du rapport"),
    el("p", { class: "phrase" }, citation.phrase),
    el("h3", {}, `Passage de la source, ${citation.emplacement}`),
    el("blockquote", {}, citation.passage),
    accord && actions.verifier && el("div", {}, accord),
    ...(source
      ? [
          el("h3", {}, source.titre),
          el("p", { class: "discret" }, identite(source)),
          etiquettes(source),
          alerteDate(source, dateDebut),
          source.limite ? el("p", {}, el("strong", {}, "Ce qu'elle ne résout pas : "), source.limite) : null,
          el("p", {}, lienExterne(source.url, "Ouvrir la source originale")),
        ]
      : [el("p", { class: "alerte erreur" }, "Cette source ne figure pas dans les sources retenues.")]),
  ].filter(Boolean);
}

export function citationsARelire(citations, choisir) {
  const aTraiter = citations.filter((c) => VERDICTS[etatCitation(c)].signe);
  const lignes = aTraiter.map((c) =>
    el(
      "li",
      {},
      el(
        "button",
        { type: "button", onclick: () => choisir(c.id) },
        el("span", { class: `verdict-court ${c.statut}` }, `[${c.numero}] ${VERDICTS[c.statut].texte}`),
        el("span", {}, c.phrase),
      ),
    ),
  );
  return [
    el("h2", {}, "Citations à relire"),
    lignes.length
      ? el("ul", { class: "a-relire" }, lignes)
      : el("p", {}, "Aucune : toutes les citations sont soutenues ou vérifiées."),
    el("p", { class: "discret" }, "Cliquez sur une citation du rapport pour voir le passage d'origine."),
  ];
}
