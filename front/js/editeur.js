// T31.1 : passer des fragments du rapport à une zone modifiable, et inversement.
// Dans la zone, une citation est un bloc indivisible : on peut la supprimer, pas la réécrire.
import { el } from "./dom.js";

export function zoneModifiable(section, dessinerFragment) {
  const zone = el("div", {
    class: "zone-texte",
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": `Texte de la section ${section.titre}`,
    contenteditable: "plaintext-only", // coller du texte n'apporte ni style ni HTML
  });
  if (zone.contentEditable !== "plaintext-only") zone.contentEditable = "true"; // anciens navigateurs

  section.paragraphes.forEach((paragraphe, i) => {
    if (i > 0) zone.append("\n\n");
    for (const fragment of paragraphe) {
      if (fragment.texte !== undefined) {
        zone.append(fragment.texte);
        continue;
      }
      const bloc = dessinerFragment(fragment);
      bloc.contentEditable = "false";
      bloc.dataset.fragment = JSON.stringify(fragment);
      // Un clic sur « À compléter » le sélectionne : ce qu'on tape prend sa place.
      if (fragment.a_completer !== undefined) {
        bloc.addEventListener("click", () => choisir(bloc));
      }
      zone.append(bloc);
    }
  });
  return zone;
}

function choisir(bloc) {
  const plage = document.createRange();
  plage.selectNode(bloc);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(plage);
}

// Relit la zone et rend des paragraphes de fragments. Un retour à la ligne sépare deux paragraphes.
export function lireZone(zone) {
  const paragraphes = [[]];
  const nouveau = () => paragraphes.push([]);

  function ajouterTexte(texte) {
    texte.split("\n").forEach((ligne, i) => {
      if (i > 0) nouveau();
      const paragraphe = paragraphes.at(-1);
      const dernier = paragraphe.at(-1);
      if (dernier?.texte !== undefined) dernier.texte += ligne;
      else if (ligne) paragraphe.push({ texte: ligne });
    });
  }

  function parcourir(noeud) {
    for (const enfant of noeud.childNodes) {
      if (enfant.nodeType === Node.TEXT_NODE) ajouterTexte(enfant.data);
      else if (enfant.dataset?.fragment) paragraphes.at(-1).push(JSON.parse(enfant.dataset.fragment));
      else if (enfant.nodeName === "BR") nouveau();
      else {
        if (/^(DIV|P)$/.test(enfant.nodeName)) nouveau();
        parcourir(enfant);
      }
    }
  }
  parcourir(zone);

  return paragraphes.map(nettoyer).filter((p) => p.length);
}

// Retire les espaces au début et à la fin d'un paragraphe, et ceux laissés devant un point
// ou une virgule quand on supprime une citation.
function nettoyer(paragraphe) {
  for (const f of paragraphe) {
    if (f.texte !== undefined) f.texte = f.texte.replace(/ +([.,])/g, "$1");
  }
  const premier = paragraphe[0];
  if (premier?.texte !== undefined) premier.texte = premier.texte.trimStart();
  const dernier = paragraphe.at(-1);
  if (dernier?.texte !== undefined) dernier.texte = dernier.texte.trimEnd();
  return paragraphe.filter((f) => f.texte !== "");
}
