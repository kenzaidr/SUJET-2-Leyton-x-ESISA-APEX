// Petite aide pour créer des éléments HTML. Les textes passent toujours par des nœuds texte :
// un titre de source qui contiendrait du HTML est affiché tel quel, jamais exécuté.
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

// Lien vers une source, seulement si l'adresse est une vraie adresse web.
export function lienExterne(url, texte) {
  if (!/^https?:\/\//i.test(url ?? "")) return el("span", { class: "discret" }, "Lien indisponible");
  return el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, texte);
}

export function messageErreur(erreur, ...actions) {
  return el("div", { class: "alerte erreur", role: "alert" }, el("p", {}, erreur.message), ...actions);
}

// "2026-01-05" -> "5 janvier 2026"
export function dateLisible(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", { dateStyle: "long" });
}

// accorder(1, "citation") -> "1 citation" ; accorder(2, "citation") -> "2 citations"
export function accorder(nombre, singulier, pluriel = `${singulier}s`) {
  return `${nombre} ${nombre > 1 ? pluriel : singulier}`;
}
