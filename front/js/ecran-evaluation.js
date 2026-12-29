// Résultats mesurés du reranker (T32). Les explications sont dans docs/reranker.md.
import { lireEvaluation } from "./api.js";
import { bouton, dateLisible, decimal, el, entete } from "./dom.js";

const RECALL = "recall@10_plafonne";
const NOMS = {
  hasard_candidats: "Hasard, parmi les 100 candidats",
  bm25: "Mots-clés (BM25)",
  dense: "Similarité de sens (dense)",
  hybride: "Recherche hybride, sans reranker",
  reranker_melange: "Recherche hybride + reranker",
  ideal: "Plafond : tri parfait des candidats",
};
const HAUTEUR = 200; // hauteur du graphique en pixels
const MAXIMUM = 0.4; // valeur en haut du graphique

const entier = (n) => n.toLocaleString("fr-FR");
const pourcent = (n) => `${(n * 100).toFixed(1).replace(".", ",")} %`;
const signe = (n, texte) => `${n < 0 ? "−" : "+"}${texte(Math.abs(n))}`;
const nombrePoints = (n) => signe(n, (v) => (v * 100).toFixed(1).replace(".", ","));
const points = (n) => `${nombrePoints(n)} pts`;
const intervalle = ([bas, haut]) => `${nombrePoints(bas)} à ${nombrePoints(haut)}`;

function carteChiffre(titre, valeur, complement, detail, classe = "gain") {
  return el(
    "div",
    { class: "carte chiffre evaluation" },
    el("span", {}, titre),
    el("div", {}, el("strong", {}, valeur), el("span", { class: classe }, complement)),
    el("small", {}, detail),
  );
}

function comparaison({ hybride, reranker_melange: reranker }) {
  const mesures = [
    ["Recall@10 plafonné", RECALL, pourcent],
    ["nDCG@10", "ndcg@10", decimal],
    ["MRR", "mrr", decimal],
  ];
  const barre = (valeur, texte, classe) =>
    el("div", { class: `barre-score ${classe}` }, el("i", { style: `width: ${valeur * 100}%` }), el("span", {}, texte));
  const description = mesures
    .map(([nom, cle, ecrire]) => `${nom} : ${ecrire(reranker[cle])} contre ${ecrire(hybride[cle])}.`)
    .join(" ");
  return el(
    "section",
    { class: "carte bloc large" },
    el(
      "div",
      { class: "tete-bloc" },
      el("h2", {}, "Avec et sans reranker"),
      el(
        "p",
        { class: "legende" },
        el("span", { class: "reclassement" }, "Recherche + reranker"),
        el("span", { class: "simple" }, "Recherche seule"),
      ),
    ),
    el(
      "div",
      { class: "comparaison", role: "img", "aria-label": description },
      mesures.map(([nom, cle, ecrire]) =>
        el(
          "div",
          {},
          el("strong", {}, nom),
          el(
            "div",
            {},
            barre(reranker[cle], ecrire(reranker[cle]), "reclassement"),
            barre(hybride[cle], ecrire(hybride[cle]), "simple"),
          ),
        ),
      ),
    ),
    el(
      "p",
      { class: "discret" },
      "Recall@10 plafonné : part des bonnes sources présentes dans les 10 premières, par rapport au maximum possible. nDCG@10 et MRR vont de 0 à 1 et montent quand les bonnes sources sont en haut de la liste.",
    ),
  );
}

function entrainement(resultats) {
  const base = resultats.hybride[RECALL];
  const barres = [
    ["Avant entraînement", "sans_entrainement"],
    ["Négatifs au hasard", "negatifs_hasard"],
    ["Négatifs difficiles", "reranker"],
    ["Mélangé à la recherche", "reranker_melange"],
  ].map(([nom, cle]) => [nom, resultats[cle][RECALL]]);
  const pixels = (valeur) => `${(valeur / MAXIMUM) * HAUTEUR}px`;
  const description = barres.map(([nom, valeur]) => `${nom} : ${pourcent(valeur)}`).join(", ");
  return el(
    "section",
    { class: "carte bloc etroit" },
    el("h2", {}, "Ce que l'entraînement apporte"),
    el(
      "div",
      { class: "courbe", role: "img", "aria-label": `Recall@10 plafonné. ${description}. Recherche seule : ${pourcent(base)}.` },
      barres.map(([, valeur]) =>
        el("div", {}, el("span", {}, pourcent(valeur)), el("i", { style: `height: ${pixels(valeur)}` })),
      ),
      el("i", { class: "ligne-base", style: `bottom: ${pixels(base)}` }),
    ),
    el("div", { class: "abscisses" }, barres.map(([nom]) => el("span", {}, nom))),
    el(
      "p",
      { class: "discret" },
      `Recall@10 plafonné. Pointillés : la recherche seule (${pourcent(base)}). Les trois premières barres montrent le reranker seul. « Négatifs difficiles » : il a appris sur de mauvaises sources qui ressemblent aux bonnes.`,
    ),
  );
}

function methodes(resultats) {
  const ligne = (cle) => {
    const r = resultats[cle];
    const { ecart, ic95 } = r.ecart_vs_reference;
    return el(
      "tr",
      { class: cle === "reranker_melange" ? "gras" : null },
      el("th", { scope: "row" }, NOMS[cle]),
      [
        pourcent(r[RECALL]),
        decimal(r["ndcg@10"]),
        decimal(r.mrr),
        cle === "hybride" ? "référence" : points(ecart),
        cle === "hybride" ? "—" : intervalle(ic95),
      ].map((texte) => el("td", { class: "chiffres droite" }, texte)),
    );
  };
  return el(
    "section",
    { class: "carte large" },
    el("div", { class: "barre" }, el("h2", {}, "Détail par méthode, projets en anglais")),
    el(
      "div",
      { class: "defile" },
      el(
        "table",
        { class: "methodes" },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            ["Méthode", "Recall@10 pl.", "nDCG@10", "MRR", "Écart", "Intervalle à 95 %"].map((t, i) =>
              el("th", { scope: "col", class: i ? "droite" : null }, t),
            ),
          ),
        ),
        el("tbody", {}, Object.keys(NOMS).map(ligne)),
      ),
    ),
  );
}

function francais(resultats) {
  const cles = ["bm25", "hybride", "dense", "reranker_melange"];
  return el(
    "section",
    { class: "carte bloc etroit" },
    el("h2", {}, "Quand le projet est en français"),
    el("p", { class: "discret" }, "Recall@10 plafonné. Les mêmes projets, traduits automatiquement ; les articles restent en anglais."),
    el(
      "div",
      { class: "lignes" },
      cles.map((cle) =>
        el(
          "p",
          { class: cle === "reranker_melange" ? "total" : null },
          el("span", {}, NOMS[cle]),
          el("b", { class: "chiffres" }, pourcent(resultats[cle][RECALL])),
        ),
      ),
    ),
    el("p", { class: "discret" }, "Les scores chutent : il faut traduire les requêtes en anglais avant de chercher."),
  );
}

export async function ecranEvaluation(zone, page) {
  const { executee_le: date, resultats: tout } = await lireEvaluation();
  if (page.signal.aborted) return;
  const { donnees, en, fr } = tout;
  const { hybride, reranker_melange: reranker } = en.resultats;
  const { ecart, ic95 } = reranker.ecart_vs_reference;
  const carteScore = (titre, cle) =>
    carteChiffre(
      titre,
      decimal(reranker[cle]),
      signe(reranker[cle] - hybride[cle], decimal),
      `Recherche seule : ${decimal(hybride[cle])}`,
    );

  zone.append(
    entete({
      titre: "Évaluation du modèle",
      texte: `Reranker testé sur ${donnees.dossiers.test} projets jamais vus à l'entraînement · mesures du ${dateLisible(date)}`,
      actions: [bouton("Exporter en PDF", () => window.print())],
    }),
    el(
      "p",
      { class: "alerte ambre", role: "note" },
      el("b", {}, "Vraies mesures, mais pas sur des dossiers CIR. "),
      `Elles viennent de Multi-XScience, un jeu public d'articles scientifiques : ${entier(donnees.sources_dans_le_corpus)} articles, et les références citées par chaque projet comme bonnes réponses. À refaire quand la vérité terrain du projet sera prête.`,
    ),
    el(
      "div",
      { class: "chiffres-cles" },
      carteChiffre("Recall@10 plafonné", pourcent(reranker[RECALL]), points(ecart), `Recherche seule : ${pourcent(hybride[RECALL])}`),
      carteScore("nDCG@10", "ndcg@10"),
      carteScore("MRR", "mrr"),
      carteChiffre(
        "Jeu d'entraînement",
        entier(donnees.bonnes_paires.train),
        "paires",
        `${entier(donnees.dossiers.train)} projets · test : ${entier(donnees.bonnes_paires.test)} paires`,
        "unite",
      ),
    ),
    el(
      "p",
      { class: "alerte bleu", role: "note" },
      el("b", {}, "Le reranker aide, mais les objectifs ne sont pas atteints. "),
      `Le gain est de ${points(ecart)} (intervalle à 95 % : ${intervalle(ic95)}), pour un objectif de +10 pts et un Recall@10 plafonné d'au moins 50 %. La recherche ne trouve pas toutes les bonnes sources : même un tri parfait s'arrêterait à ${pourcent(en.resultats.ideal[RECALL])}.`,
    ),
    el("div", { class: "colonnes egales" }, comparaison(en.resultats), entrainement(en.resultats)),
    el("div", { class: "colonnes egales" }, methodes(en.resultats), francais(fr.resultats)),
    el("p", { class: "discret" }, "Le détecteur de verrous n'a pas encore été évalué : il n'a donc pas de score ici."),
  );
}
