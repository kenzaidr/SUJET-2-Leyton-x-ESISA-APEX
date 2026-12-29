// Résultats de la brique ML, pour la soutenance (T32 fournira les vraies mesures).
import { lireEvaluation } from "./api.js";
import { bouton, dateLisible, decimal, el, entete } from "./dom.js";

const entier = (n) => n.toLocaleString("fr-FR");
const HAUTEUR = 200; // hauteur du graphique en pixels, pour un score de 1

function carteChiffre(titre, valeur, complement, detail, classe = "gain") {
  return el(
    "div",
    { class: "carte chiffre evaluation" },
    el("span", {}, titre),
    el("div", {}, el("strong", {}, valeur), complement ? el("span", { class: classe }, complement) : null),
    el("small", {}, detail),
  );
}

function comparaison(e) {
  const barre = (score, classe) =>
    el("div", { class: `barre-score ${classe}` }, el("i", { style: `width: ${score * 100}%` }), el("span", {}, decimal(score)));
  const description = e.mesures
    .map((m) => `${m.nom} : ${decimal(m.reclassement)} contre ${decimal(m.simple)}.`)
    .join(" ");
  return el(
    "section",
    { class: "carte bloc large" },
    el(
      "div",
      { class: "tete-bloc" },
      el("h2", {}, "Re-classement contre similarité simple"),
      el(
        "p",
        { class: "legende" },
        el("span", { class: "reclassement" }, "Modèle de re-classement"),
        el("span", { class: "simple" }, "Similarité simple (embeddings)"),
      ),
    ),
    el(
      "div",
      { class: "comparaison", role: "img", "aria-label": description },
      e.mesures.map((m) =>
        el(
          "div",
          {},
          el("strong", {}, m.nom),
          el("div", {}, barre(m.reclassement, "reclassement"), barre(m.simple, "simple")),
        ),
      ),
    ),
    el(
      "p",
      { class: "discret" },
      `Moyenne sur les plis. Écart-type de la Precision@10 : ± ${decimal(e.ecart_type_p10.reclassement)} (re-classement), ± ${decimal(e.ecart_type_p10.simple)} (similarité simple). Un dossier n'apparaît jamais à la fois dans l'entraînement et le test.`,
    ),
  );
}

function courbe(e, base) {
  const description = e.apprentissage.map((p) => `${decimal(p.ndcg)} avec ${entier(p.paires)} paires`).join(", ");
  return el(
    "section",
    { class: "carte bloc etroit" },
    el("h2", {}, "nDCG@10 selon la taille du jeu annoté"),
    el(
      "div",
      { class: "courbe", role: "img", "aria-label": `nDCG@10 : ${description}. Similarité simple : ${decimal(base)}.` },
      el("i", { class: "ligne-base", style: `bottom: ${base * HAUTEUR}px` }),
      e.apprentissage.map((p) =>
        el("div", {}, el("span", {}, decimal(p.ndcg)), el("i", { style: `height: ${p.ndcg * HAUTEUR}px` })),
      ),
    ),
    el("div", { class: "abscisses" }, e.apprentissage.map((p) => el("span", {}, entier(p.paires)))),
    el(
      "p",
      { class: "discret" },
      `En abscisse, le nombre de paires annotées ; la ligne pointillée marque la similarité simple (${decimal(base)}).`,
    ),
  );
}

function domaines(e, p10, ndcg) {
  const total = (cle) => e.domaines.reduce((n, d) => n + d[cle], 0);
  const cellules = (valeurs) =>
    valeurs.map((v, i) => el("td", { class: `chiffres droite ${i === 3 ? "gras" : ""}` }, v));
  return el(
    "section",
    { class: "carte large" },
    el("div", { class: "barre" }, el("h2", {}, "Détail par domaine")),
    el(
      "div",
      { class: "defile" },
      el(
        "table",
        { class: "domaines" },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            ["Domaine", "Dossiers", "Paires", "P@10 simple", "P@10 re-cl.", "nDCG@10"].map((t, i) =>
              el("th", { scope: "col", class: i ? "droite" : null }, t),
            ),
          ),
        ),
        el(
          "tbody",
          {},
          e.domaines.map((d) =>
            el(
              "tr",
              {},
              el("td", {}, d.nom),
              cellules([entier(d.dossiers), entier(d.paires), decimal(d.p10_simple), decimal(d.p10), decimal(d.ndcg)]),
            ),
          ),
        ),
        el(
          "tfoot",
          {},
          el(
            "tr",
            {},
            el("td", {}, "Total / moyenne"),
            cellules([
              entier(total("dossiers")),
              entier(total("paires")),
              decimal(p10.simple),
              decimal(p10.reclassement),
              decimal(ndcg.reclassement),
            ]),
          ),
        ),
      ),
    ),
  );
}

function detecteur({ verrous: v }) {
  const tuile = (couleur, titre, valeur) => el("div", { class: couleur }, el("span", {}, titre), el("strong", {}, entier(valeur)));
  const ligne = (titre, valeur, classe) => el("p", { class: classe }, el("span", {}, titre), el("b", {}, decimal(valeur)));
  return el(
    "section",
    { class: "carte bloc etroit" },
    el("h2", {}, "Détecteur de verrous"),
    el("p", { class: "discret" }, `${entier(v.phrases)} phrases candidates annotées par deux consultants (accord κ = ${decimal(v.accord_kappa)}).`),
    el(
      "div",
      { class: "tuiles" },
      tuile("vert", "Bien détectés", v.bien_detectes),
      tuile("ambre", "Faux positifs", v.faux_positifs),
      tuile("rouge", "Manqués", v.manques),
    ),
    el("div", { class: "lignes" }, ligne("Précision", v.precision), ligne("Rappel", v.rappel), ligne("F1", v.f1, "total")),
  );
}

export async function ecranEvaluation(zone, page) {
  const e = await lireEvaluation();
  if (page.signal.aborted) return;
  const mesure = (nom) => e.mesures.find((m) => m.nom === nom);
  const p10 = mesure("Precision@10");
  const ndcg = mesure("nDCG@10");
  const gain = (m) => {
    const ecart = m.reclassement - m.simple;
    return `${ecart < 0 ? "−" : "+"}${decimal(Math.abs(ecart))}`;
  };
  const simple = (m) => `Similarité simple : ${decimal(m.simple)}`;

  zone.append(
    ...[
      entete({
        titre: "Évaluation du modèle",
        texte: `Jeu de test : ${e.jeu_de_test} · ${e.protocole} · dernière exécution le ${dateLisible(e.executee_le, "short")}`,
        actions: [bouton("Exporter en PDF", () => window.print())],
      }),
      e.fictif
        ? el(
            "p",
            { class: "alerte ambre", role: "note" },
            el("b", {}, "Chiffres d'exemple, inventés pour la maquette. "),
            "Aucune mesure n'a encore été faite : ne les citez pas dans un rapport ou une présentation.",
          )
        : null,
      el(
        "div",
        { class: "chiffres-cles" },
        carteChiffre("Precision@10 · re-classement", decimal(p10.reclassement), gain(p10), simple(p10)),
        carteChiffre("nDCG@10 · re-classement", decimal(ndcg.reclassement), gain(ndcg), simple(ndcg)),
        carteChiffre(
          "Jeu annoté",
          entier(e.annotations.paires),
          "paires",
          `${e.annotations.dossiers} dossiers · ${Math.round(e.annotations.part_pertinentes * 100)} % pertinentes`,
          "unite",
        ),
        carteChiffre(
          "F1 · détecteur de verrous",
          decimal(e.verrous.f1),
          null,
          `Précision ${decimal(e.verrous.precision)} · rappel ${decimal(e.verrous.rappel)}`,
        ),
      ),
      el("div", { class: "colonnes egales" }, comparaison(e), courbe(e, ndcg.simple)),
      el("div", { class: "colonnes egales" }, domaines(e, p10, ndcg), detecteur(e)),
    ].filter(Boolean),
  );
}
