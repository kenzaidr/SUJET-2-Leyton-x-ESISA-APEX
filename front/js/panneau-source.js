// Panneau de droite du rapport : la source d'une citation, et ce que le consultant peut en faire.
import { bouton, decimal, el, voirOriginal } from "./dom.js";
import { icone } from "./icones.js";
import { etatCitation } from "./rapport.js";
import { alerteDate, etiquetteType, identite, nomBase } from "./source.js";

// signe : ajouté au numéro dans le texte, pour ne pas dépendre de la seule couleur.
export const VERDICTS = {
  soutenue: { texte: "La source soutient la phrase", compte: ["soutenue"], signe: "", dessin: "coche" },
  verifiee: {
    texte: "Acceptée par le consultant",
    compte: ["acceptée par le consultant", "acceptées par le consultant"],
    signe: "",
    dessin: "coche",
  },
  a_verifier: { texte: "À vérifier", compte: ["à vérifier", "à vérifier"], signe: "?", dessin: "attention" },
  non_soutenue: { texte: "Non soutenue par la source", compte: ["non soutenue"], signe: "!", dessin: "croix" },
};

function tete(titre, actions) {
  const fleche = (dessin, texte, action) =>
    bouton(icone(dessin), action, { class: "btn carre", "aria-label": texte, title: texte });
  return el(
    "div",
    { class: "tete-panneau" },
    el("h2", {}, titre),
    el(
      "div",
      { class: "actions" },
      actions.precedente ? fleche("gauche", "Citation précédente", actions.precedente) : null,
      actions.suivante ? fleche("droite", "Citation suivante", actions.suivante) : null,
      bouton(icone("croix"), actions.fermer, {
        class: "btn carre fermer",
        "aria-label": "Fermer",
        title: "Fermer",
      }),
    ),
  );
}

// actions : { precedente, suivante, fermer, accepter(oui ou non), reformuler, changer }
// Les trois dernières valent null pendant qu'une section est en cours de modification.
export function detailCitation(citation, source, dateDebut, actions) {
  const etat = etatCitation(citation);
  const petit = { class: "btn petit" };
  return [
    tete(["Source citée ", el("span", { class: "numero" }, `[${citation.numero}]`)], actions),
    el(
      "div",
      { class: "corps-panneau" },
      el(
        "div",
        { class: `verdict ${etat}` },
        el("span", { class: "pastille" }, icone(VERDICTS[etat].dessin, 13, 3)),
        el(
          "div",
          {},
          el("strong", {}, VERDICTS[etat].texte),
          el(
            "p",
            {},
            etat === "verifiee"
              ? `Contrôle automatique : ${VERDICTS[citation.statut].texte.toLowerCase()}. ${citation.explication}`
              : citation.explication,
          ),
        ),
      ),
      source
        ? el(
            "div",
            {},
            el(
              "p",
              { class: "etiquettes" },
              etiquetteType(source),
              source.origine ? el("span", {}, nomBase(source)) : null,
              el("span", { class: "contour" }, `Pertinence ${decimal(source.score)}`),
            ),
            el("h3", {}, source.titre),
            el("p", { class: "discret" }, identite(source)),
            alerteDate(source, dateDebut),
          )
        : el("p", { class: "alerte rouge" }, "Cette source ne figure pas dans les sources retenues."),
      el("div", {}, el("h4", {}, "Phrase du rapport"), el("p", { class: "phrase" }, citation.phrase)),
      el(
        "div",
        {},
        el("h4", {}, ["Passage de la source", citation.emplacement].filter(Boolean).join(" · ")),
        el("blockquote", {}, citation.passage),
      ),
      el(
        "div",
        { class: "actions" },
        actions.accepter && etat === "verifiee"
          ? bouton("Annuler mon accord", () => actions.accepter(false), petit)
          : null,
        actions.accepter && VERDICTS[etat].signe
          ? bouton("Accepter", () => actions.accepter(true), petit)
          : null,
        actions.reformuler ? bouton("Reformuler la phrase", actions.reformuler, petit) : null,
        actions.changer ? bouton("Changer de source", actions.changer, petit) : null,
        source ? voirOriginal(source.url) : null,
      ),
    ),
  ];
}

// Liste des sources qui peuvent remplacer celle de la citation.
export function choixSource(citation, sources, choisir, fermer) {
  return [
    tete(["Remplacer la source ", el("span", { class: "numero" }, `[${citation.numero}]`)], { fermer }),
    el(
      "div",
      { class: "corps-panneau" },
      el("div", {}, el("h4", {}, "Phrase du rapport"), el("p", { class: "phrase" }, citation.phrase)),
      el(
        "ul",
        { class: "choix-source" },
        sources.map((s) =>
          el(
            "li",
            {},
            el("p", { class: "etiquettes" }, etiquetteType(s), el("span", { class: "contour" }, `Pertinence ${decimal(s.score)}`)),
            el("h3", {}, s.titre),
            el("p", { class: "discret" }, identite(s)),
            el("blockquote", {}, s.passages[0]),
            bouton("Citer cette source", () => choisir(s), { class: "btn petit" }),
          ),
        ),
      ),
      bouton("Garder la source actuelle", fermer),
    ),
  ];
}
