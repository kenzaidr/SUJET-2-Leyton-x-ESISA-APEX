// Page d'accueil : les dossiers clients, avec recherche, filtres et tri.
import { listerDossiers } from "./api.js";
import { dateLisible, el, entete } from "./dom.js";
import { icone } from "./icones.js";

const ETAPES = ["Documents", "Compréhension", "Sources", "Rapport"];
const PAGES = ["documents", "comprehension", "sources", "rapport"];
// Statut -> [texte, couleur, onglet]
const STATUTS = {
  pieces_manquantes: ["Pièces manquantes", "gris", "en_cours"],
  analyse_en_cours: ["Analyse en cours", "bleu", "en_cours"],
  verrous_a_valider: ["Verrous à valider", "ambre", "en_cours"],
  sources_a_relire: ["Annotation en cours", "bleu", "en_cours"],
  recherche_en_echec: ["Recherche à relancer", "rouge", "en_cours"],
  brouillon_a_relire: ["Brouillon à relire", "ambre", "a_valider"],
  valide: ["Validé", "vert", "valides"],
};
const ONGLETS = [
  ["tous", "Tous"],
  ["en_cours", "En cours"],
  ["a_valider", "À valider"],
  ["valides", "Validés"],
];
const TRIS = {
  recents: ["Trier : plus récents", (a, b) => b.cree_le.localeCompare(a.cree_le)],
  anciens: ["Trier : plus anciens", (a, b) => a.cree_le.localeCompare(b.cree_le)],
  client: ["Trier : client", (a, b) => a.nom_client.localeCompare(b.nom_client, "fr")],
};

const onglet = (d) => STATUTS[d.statut][2];
// Pour comparer sans tenir compte des accents ni des majuscules.
const simplifier = (texte) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function ligne(d) {
  const [texte, couleur] = STATUTS[d.statut];
  const nom = d.exemple
    ? el("strong", {}, d.nom_client)
    : el("a", { href: `#/dossiers/${encodeURIComponent(d.dossier_id)}/${PAGES[d.etape - 1]}` }, d.nom_client);
  return el(
    "tr",
    { class: d.exemple ? null : "ouvrable" },
    el("th", { scope: "row" }, nom, d.projet ? el("small", {}, d.projet) : null),
    el("td", {}, d.dispositif),
    el("td", {}, d.domaine ?? "—"),
    el("td", { class: "chiffres" }, dateLisible(d.cree_le, "short")),
    el(
      "td",
      {},
      `${d.etape} · ${ETAPES[d.etape - 1]}`,
      el(
        "span",
        { class: "segments", "aria-hidden": "true" },
        ETAPES.map((_, i) => {
          const faite = i + 1 < d.etape || d.statut === "valide";
          return el("i", { class: faite ? "fait" : i + 1 === d.etape ? "en-cours" : null });
        }),
      ),
    ),
    el("td", {}, el("span", { class: `pilule ${couleur}` }, texte)),
    el("td", {}, d.consultant),
  );
}

export async function ecranDossiers(zone, page) {
  const dossiers = await listerDossiers();
  if (page.signal.aborted) return;
  const filtre = { texte: "", onglet: "tous", dispositif: "", tri: "recents" };

  const corps = el("tbody");
  const compte = el("span", { role: "status" });
  const onglets = el("div", { class: "onglets", role: "group", "aria-label": "Filtrer par statut" });
  const nombre = (nom) => dossiers.filter((d) => nom === "tous" || onglet(d) === nom).length;

  function dessiner() {
    onglets.replaceChildren(
      ...ONGLETS.map(([cle, nom]) =>
        el(
          "button",
          {
            type: "button",
            "aria-pressed": String(filtre.onglet === cle),
            onclick: () => {
              filtre.onglet = cle;
              dessiner();
              onglets.querySelector('[aria-pressed="true"]').focus();
            },
          },
          `${nom} · ${nombre(cle)}`,
        ),
      ),
    );
    const visibles = dossiers
      .filter((d) => filtre.onglet === "tous" || onglet(d) === filtre.onglet)
      .filter((d) => !filtre.dispositif || d.dispositif === filtre.dispositif)
      .filter((d) =>
        simplifier([d.nom_client, d.projet, d.domaine].join(" ")).includes(simplifier(filtre.texte)),
      )
      .sort(TRIS[filtre.tri][1]);
    corps.replaceChildren(
      ...(visibles.length
        ? visibles.map(ligne)
        : [el("tr", {}, el("td", { colspan: "7", class: "aucun" }, "Aucun dossier ne correspond à ces filtres."))]),
    );
    const exemples = dossiers.some((d) => d.exemple) ? " · En démonstration, les dossiers sans lien ne s'ouvrent pas." : "";
    compte.textContent = `${visibles.length} dossiers affichés sur ${dossiers.length}${exemples}`;
  }

  const choix = (libelle, cle, options) =>
    el(
      "select",
      {
        class: "btn petit",
        "aria-label": libelle,
        onchange: (e) => {
          filtre[cle] = e.target.value;
          dessiner();
        },
      },
      options.map(([valeur, texte]) => el("option", { value: valeur }, texte)),
    );
  const carte = (titre, valeur, classe = "") =>
    el("div", { class: "carte chiffre" }, el("span", {}, titre), el("strong", { class: classe }, String(valeur)));

  dessiner();
  zone.append(
    entete({
      titre: "Dossiers clients",
      texte: `Campagne 2026 · ${dossiers.length} dossiers suivis par votre équipe`,
      actions: [
        el(
          "label",
          { class: "recherche" },
          icone("loupe", 15, 2),
          el("span", { class: "invisible" }, "Rechercher un dossier"),
          el("input", {
            type: "search",
            placeholder: "Rechercher un client, un domaine…",
            oninput: (e) => {
              filtre.texte = e.target.value;
              dessiner();
            },
          }),
        ),
        el("a", { class: "btn principal", href: "#/nouveau" }, icone("plus"), "Nouveau dossier"),
      ],
    }),
    el(
      "div",
      { class: "chiffres-cles" },
      carte("Dossiers en cours", nombre("en_cours")),
      carte("Rapports à valider", nombre("a_valider")),
      carte("Citations à vérifier", dossiers.reduce((n, d) => n + d.citations_a_relire, 0), "ambre"),
      carte("Validés par un consultant", nombre("valides")),
    ),
    el(
      "section",
      { class: "carte", "aria-label": "Liste des dossiers" },
      el(
        "div",
        { class: "barre" },
        onglets,
        el(
          "div",
          { class: "actions" },
          choix("Dispositif", "dispositif", [
            ["", "Dispositif : CIR + CII"],
            ["CIR", "Dispositif : CIR"],
            ["CII", "Dispositif : CII"],
          ]),
          choix("Tri", "tri", Object.entries(TRIS).map(([cle, [texte]]) => [cle, texte])),
        ),
      ),
      el(
        "div",
        { class: "defile" },
        el(
          "table",
          { class: "dossiers" },
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["Client", "Dispositif", "Domaine", "Créé le", "Étape en cours", "Statut", "Consultant"].map((t) =>
                el("th", { scope: "col" }, t),
              ),
            ),
          ),
          corps,
        ),
      ),
      el("div", { class: "pied" }, compte),
    ),
  );
}
