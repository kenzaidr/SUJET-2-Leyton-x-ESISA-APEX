// T17.3 : lire le rapport. Un clic sur une citation montre la source et le passage exact.
import { lireDossier, lireRapport, lireSources } from "./api.js";
import { dateLisible, el, lienExterne, messageErreur } from "./dom.js";

const VERDICTS = {
  soutenue: { texte: "La source soutient la phrase", pluriel: "soutenues", signe: "" },
  a_verifier: { texte: "À vérifier", pluriel: "à vérifier", signe: "?" },
  non_soutenue: { texte: "Non soutenue par la source", pluriel: "non soutenue(s)", signe: "!" },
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

export async function ecranRapport(conteneur, id, signal) {
  conteneur.append(el("p", { role: "status" }, "Chargement du rapport…"));
  let dossier, rapport, sources;
  try {
    [dossier, rapport, { sources }] = await Promise.all([
      lireDossier(id),
      lireRapport(id),
      lireSources(id),
    ]);
  } catch (erreur) {
    if (signal.aborted) return;
    const retour = el("a", { class: "bouton", href: "#/" }, "Déposer un dossier");
    conteneur.replaceChildren(messageErreur(erreur, retour));
    return;
  }
  if (signal.aborted) return;

  const citations = rapport.citations;
  const parCitation = new Map(citations.map((c) => [c.id, c]));
  const parSource = new Map(sources.map((s) => [s.source_id, s]));
  const anneeDebut = Number(dossier.date_debut_travaux.slice(0, 4));
  const boutons = new Map(); // id de citation -> bouton dans le texte
  const panneau = el("aside", { class: "carte panneau", "aria-label": "Source citée", tabindex: "-1" });

  // --- Texte du rapport ---

  function fragment(f) {
    if (f.texte !== undefined) return f.texte;
    if (f.document !== undefined) {
      return el("span", { class: "piece", title: "Document du client" }, f.document);
    }
    if (f.a_completer !== undefined) {
      return el("span", { class: "a-completer" }, `À compléter\u00a0: ${f.a_completer}`);
    }
    const citation = parCitation.get(f.citation);
    if (!citation) return el("span", { class: "a-completer" }, "Citation introuvable");
    const verdict = VERDICTS[citation.statut];
    const bouton = el(
      "button",
      {
        type: "button",
        class: `citation ${citation.statut}`,
        "aria-label": `Citation ${citation.numero}, ${verdict.texte}`,
        "aria-pressed": "false",
        onclick: () => choisir(citation.id),
      },
      `[${citation.numero}${verdict.signe}]`,
    );
    boutons.set(citation.id, bouton);
    return bouton;
  }

  const texte = rapport.sections.map((section, i) =>
    el(
      "section",
      { id: `section-${section.id}` },
      el("h2", {}, `${i + 1}. ${section.titre}`),
      section.paragraphes.map((p) => el("p", {}, p.map(fragment))),
    ),
  );

  // --- Panneau de la source ---

  function etiquettes(source) {
    return el(
      "p",
      { class: "etiquettes" },
      el("span", {}, TYPES[source.type] ?? "Source"),
      source.origine ? el("span", {}, BASES[source.origine] ?? source.origine) : null,
      el("span", {}, `Pertinence ${source.score.toFixed(2).replace(".", ",")}`),
    );
  }

  function identite(source) {
    return [source.auteurs?.join(", "), source.annee].filter(Boolean).join(", ");
  }

  function alerteDate(source) {
    if (!source.annee || source.annee <= anneeDebut) return null;
    return el(
      "p",
      { class: "alerte attention" },
      `Publiée en ${source.annee}, après le début des travaux (${anneeDebut}) : elle ne décrit pas l'état de l'art de départ.`,
    );
  }

  function choisir(idCitation) {
    const position = citations.findIndex((c) => c.id === idCitation);
    const citation = citations[position];
    const source = parSource.get(citation.source_id);
    const verdict = VERDICTS[citation.statut];
    for (const [autre, bouton] of boutons) {
      bouton.setAttribute("aria-pressed", String(autre === idCitation));
    }
    const aller = (pas) => () => {
      const suivante = citations[(position + pas + citations.length) % citations.length];
      choisir(suivante.id);
      boutons.get(suivante.id)?.scrollIntoView({ block: "center" });
    };
    panneau.replaceChildren(
      el(
        "div",
        { class: "tete-panneau" },
        el("h2", {}, `Source [${citation.numero}]`),
        el("button", { class: "bouton", type: "button", onclick: aller(-1) }, "Précédente"),
        el("button", { class: "bouton", type: "button", onclick: aller(1) }, "Suivante"),
        el(
          "button",
          {
            class: "bouton",
            type: "button",
            onclick: () => {
              fermer();
              boutons.get(idCitation)?.focus();
            },
          },
          "Fermer",
        ),
      ),
      el(
        "div",
        { class: `verdict ${citation.statut}` },
        el("strong", {}, verdict.texte),
        el("p", {}, citation.explication),
      ),
      el("h3", {}, "Phrase du rapport"),
      el("p", { class: "phrase" }, citation.phrase),
      el("h3", {}, `Passage de la source, ${citation.emplacement}`),
      el("blockquote", {}, citation.passage),
      ...(source
        ? [
            el("h3", {}, source.titre),
            el("p", { class: "discret" }, identite(source)),
            etiquettes(source),
            alerteDate(source),
            source.limite ? el("p", {}, el("strong", {}, "Ce qu'elle ne résout pas : "), source.limite) : null,
            el("p", {}, lienExterne(source.url, "Ouvrir la source originale")),
          ].filter(Boolean)
        : [el("p", { class: "alerte erreur" }, "Cette source ne figure pas dans les sources retenues.")]),
    );
    panneau.classList.add("ouvert");
    panneau.scrollTop = 0;
    panneau.focus({ preventScroll: true });
  }

  function fermer() {
    for (const bouton of boutons.values()) bouton.setAttribute("aria-pressed", "false");
    const aTraiter = citations.filter((c) => c.statut !== "soutenue");
    panneau.classList.remove("ouvert");
    panneau.replaceChildren(
      el("h2", {}, "Citations à relire"),
      aTraiter.length
        ? el(
            "ul",
            { class: "a-relire" },
            aTraiter.map((c) =>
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
            ),
          )
        : el("p", {}, "Toutes les citations sont soutenues par leur source."),
      el("p", { class: "discret" }, "Cliquez sur une citation du rapport pour voir le passage d'origine."),
    );
  }

  // --- Bibliographie ---

  const numeros = new Map(citations.map((c) => [c.source_id, c.numero]));
  const citees = [...numeros]
    .sort((a, b) => a[1] - b[1])
    .map(([sourceId]) => parSource.get(sourceId))
    .filter(Boolean);
  const autres = sources.filter((s) => !numeros.has(s.source_id));

  function reference(source) {
    const numero = numeros.get(source.source_id);
    return el(
      "li",
      {},
      el("span", { class: "numero" }, numero ? `[${numero}]` : "–"),
      el(
        "div",
        {},
        lienExterne(source.url, source.titre),
        el("p", { class: "discret" }, identite(source)),
        etiquettes(source),
        alerteDate(source),
        source.raison ? el("p", {}, `Choisie pour : ${source.raison}`) : null,
      ),
    );
  }

  const compte = (statut) => citations.filter((c) => c.statut === statut).length;

  fermer();
  conteneur.replaceChildren(
    el("h1", {}, rapport.titre),
    el(
      "p",
      { class: "chapeau" },
      `${dossier.nom_client}, travaux commencés le ${dateLisible(dossier.date_debut_travaux)}. Brouillon à relire et à valider par un consultant.`,
    ),
    el(
      "p",
      { class: "carte bilan" },
      el("strong", {}, `${citations.length} citations contrôlées`),
      Object.entries(VERDICTS).map(([statut, v]) =>
        el("span", { class: `verdict-court ${statut}` }, `${compte(statut)} ${v.pluriel}`),
      ),
    ),
    el(
      "div",
      { class: "colonnes" },
      el(
        "article",
        { class: "carte rapport" },
        texte,
        el("section", {}, el("h2", {}, "Bibliographie"), el("ul", { class: "references" }, citees.map(reference))),
        autres.length
          ? el(
              "details",
              {},
              el("summary", {}, `${autres.length} autres sources retenues, non citées`),
              el("ul", { class: "references" }, autres.map(reference)),
            )
          : null,
      ),
      panneau,
    ),
  );
}
