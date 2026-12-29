// Icônes de la maquette, dessinées en SVG. Elles sont décoratives : le texte à côté dit la même chose.
const TRACES = {
  document: ["M6 3h9l4 4v14H6z", "M9 13l2 2 4-4"],
  dossier: ["M3 7h6l2 2h10v10H3z"],
  graphique: ["M4 20V10M10 20V4M16 20v-7M22 20H2"],
  coche: ["M5 12l5 5 9-10"],
  croix: ["M6 6l12 12M18 6L6 18"],
  plus: ["M12 5v14M5 12h14"],
  fleche: ["M5 12h14M13 6l6 6-6 6"],
  gauche: ["M15 6l-6 6 6 6"],
  droite: ["M9 6l6 6-6 6"],
  bas: ["M6 9l6 6 6-6"],
  loupe: ["M18 11a7 7 0 1 1-14 0a7 7 0 0 1 14 0", "M20 20l-4-4"],
  depot: ["M12 16V4M7 9l5-5 5 5", "M4 16v4h16v-4"],
  attention: ["M12 3l10 18H2z", "M12 10v4M12 17.5v.5"],
  info: ["M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0", "M12 11v5M12 7.5v.5"],
  partiel: ["M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0", "M12 7v6M12 16.5v.5"],
  cercle: ["M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0"],
  externe: ["M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"],
  bouclier: ["M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z", "M9 12l2 2 4-4"],
};

const SVG = "http://www.w3.org/2000/svg";

export function icone(nom, taille = 14, epaisseur = 2.5) {
  const svg = document.createElementNS(SVG, "svg");
  const attributs = {
    width: taille,
    height: taille,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": epaisseur,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  };
  for (const [cle, valeur] of Object.entries(attributs)) svg.setAttribute(cle, valeur);
  for (const trace of TRACES[nom]) {
    const chemin = document.createElementNS(SVG, "path");
    chemin.setAttribute("d", trace);
    svg.append(chemin);
  }
  return svg;
}
