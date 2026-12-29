// Aides pour créer la page. Les textes passent toujours par des nœuds texte :
// un titre de source qui contiendrait du HTML est affiché tel quel, jamais exécuté.
import { icone } from "./icones.js";

export function el(balise, attributs = {}, ...enfants) {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === null || valeur === undefined || valeur === false) continue;
    if (nom.startsWith("on")) element.addEventListener(nom.slice(2), valeur);
    else element.setAttribute(nom, valeur === true ? "" : valeur);
  }
  element.append(...enfants.flat(Infinity).filter((e) => e !== null && e !== undefined));
  return element;
}

export function bouton(contenu, action, attributs = {}) {
  return el("button", { class: "btn", type: "button", onclick: action, ...attributs }, contenu);
}

// Lien vers une source, seulement si l'adresse est une vraie adresse web.
export function lienExterne(url, ...contenu) {
  if (!/^https?:\/\//i.test(url ?? "")) return el("span", { class: "discret" }, "Lien indisponible");
  return el("a", { class: "lien", href: url, target: "_blank", rel: "noopener noreferrer" }, contenu);
}

export const voirOriginal = (url) => lienExterne(url, "Voir l'original", icone("externe", 12));

export function messageErreur(erreur, ...actions) {
  return el("div", { class: "alerte rouge", role: "alert" }, el("p", {}, erreur.message), actions);
}

// Haut de page : fil d'Ariane, titre, phrase d'introduction et boutons.
export function entete({ dossier, etape, titre, texte, actions = [] }) {
  const fil = dossier
    ? el(
        "div",
        { class: "fil" },
        el("a", { href: "#/" }, "Dossiers"),
        el("span", { "aria-hidden": "true" }, "/"),
        el("span", {}, dossier.nom_client),
        el("span", { "aria-hidden": "true" }, "/"),
        el("span", { class: "ici" }, `Étape ${etape}`),
      )
    : null;
  return el(
    "div",
    { class: "entete" },
    el("div", {}, fil, el("h1", {}, titre), texte ? el("p", { class: "intro" }, texte) : null),
    el("div", { class: "actions" }, actions),
  );
}

// --- Mise en forme ---

// "2026-01-05" -> "5 janvier 2026", ou "05/01/2026" avec le style "short"
export function dateLisible(iso, style = "long") {
  const options = style === "long" ? { dateStyle: "long" } : { day: "2-digit", month: "2-digit", year: "numeric" };
  return new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", options);
}

// 0.9 -> "0,90"
export const decimal = (nombre) => nombre.toFixed(2).replace(".", ",");

// accorder(1, "citation") -> "1 citation" ; accorder(2, "citation") -> "2 citations"
export function accorder(nombre, singulier, pluriel = `${singulier}s`) {
  return `${nombre} ${nombre > 1 ? pluriel : singulier}`;
}
