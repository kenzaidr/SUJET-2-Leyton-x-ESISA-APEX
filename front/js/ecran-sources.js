// Étape 3 : les sources classées, avec filtres et avis du consultant.
import { lireAnalyse, lireComprehension, lireDossier, lireSources, noterSource } from "./api.js";
import { accorder, decimal, el, entete, lienExterne, voirOriginal } from "./dom.js";
import { icone } from "./icones.js";
import { attendrePartie, boutonLancer, etatPartie } from "./progression.js";
import { alerteDate, etiquetteType, identite, nomBase } from "./source.js";

export async function ecranSources(zone, page) {
  const dossier = await lireDossier(page.id);
  if (page.signal.aborted) return;
  const haut = el("div", {}, entete({ dossier, etape: 3, titre: "Sources trouvées" }));
  const corps = el("div", { class: "page" });
  zone.append(haut, corps);
  if (!(await attendrePartie(corps, page.id, "sources", page))) return;

  const [{ sources }, { verrous }, analyse] = await Promise.all([
    lireSources(page.id),
    lireComprehension(page.id),
    lireAnalyse(page.id),
  ]);
  if (page.signal.aborted) return;

  const annees = sources.map((s) => s.annee).filter(Boolean);
  const bases = [...new Set(sources.map((s) => s.origine))];
  const codes = [...new Set(sources.flatMap((s) => s.verrous ?? []))].sort();
  const filtre = {
    type: "tous",
    de: Math.min(...annees),
    a: Math.max(...annees),
    score: 0,
    bases: new Set(bases),
    verrous: new Set(codes),
  };
  const ouvertes = new Set(); // sources dont le résumé est affiché

  const notice = el("p", { class: "alerte bleu ligne" });
  const liste = el("section", { class: "carte grand liste-sources", "aria-label": "Liste des sources" });

  function visible(s) {
    const brevet = s.type === "brevet";
    return (
      (filtre.type === "tous" || (filtre.type === "brevet") === brevet) &&
      (!s.annee || (s.annee >= filtre.de && s.annee <= filtre.a)) &&
      s.score >= filtre.score &&
      filtre.bases.has(s.origine) &&
      (!s.verrous?.length || s.verrous.some((v) => filtre.verrous.has(v)))
    );
  }

  async function noter(source, avis) {
    const nouvel = source.avis === avis ? null : avis; // recliquer retire l'avis
    page.effacerErreur();
    try {
      await noterSource(page.id, source.source_id, nouvel);
    } catch (erreur) {
      page.signaler(new Error(`Votre avis n'a pas été enregistré. ${erreur.message}`));
      return;
    }
    source.avis = nouvel;
    if (page.signal.aborted) return;
    dessinerListe();
    liste.querySelector(`[data-avis="${source.rang}-${avis}"]`)?.focus();
    page.rafraichir();
  }

  function carteSource(s) {
    const ouverte = ouvertes.has(s.source_id);
    const avis = (valeur, texte, dessin) =>
      el(
        "button",
        {
          type: "button",
          class: `avis ${valeur}`,
          "data-avis": `${s.rang}-${valeur}`,
          "aria-pressed": String(s.avis === valeur),
          onclick: () => noter(s, valeur),
        },
        icone(dessin, 13),
        texte,
      );
    return el(
      "article",
      { class: `source ${s.avis === "non_pertinente" ? "ecartee" : ""}` },
      el("span", { class: "rang" }, String(s.rang)),
      el(
        "div",
        { class: "description" },
        el(
          "p",
          { class: "etiquettes" },
          etiquetteType(s),
          s.origine ? el("span", {}, nomBase(s)) : null,
          s.verrous?.length ? el("span", { class: "contour" }, s.verrous.join(" · ")) : null,
        ),
        el("h3", {}, lienExterne(s.url, s.titre)),
        el("p", { class: "discret" }, identite(s)),
        alerteDate(s, dossier.date_debut_travaux),
        ouverte
          ? el(
              "div",
              { class: "resume-source" },
              s.resume ? el("p", {}, s.resume) : null,
              s.raison ? el("p", {}, el("b", {}, "Pourquoi elle est proposée : "), s.raison) : null,
              s.limite ? el("p", {}, el("b", {}, "Ce qu'elle ne résout pas : "), s.limite) : null,
            )
          : null,
        el(
          "p",
          { class: "liens" },
          el(
            "button",
            {
              type: "button",
              class: "lien",
              "aria-expanded": String(ouverte),
              onclick: () => {
                if (!ouvertes.delete(s.source_id)) ouvertes.add(s.source_id);
                dessinerListe();
                liste.querySelector(`[data-resume="${s.rang}"]`).focus();
              },
              "data-resume": String(s.rang),
            },
            ouverte ? "Masquer le résumé" : "Afficher le résumé",
            icone("bas"),
          ),
          voirOriginal(s.url),
        ),
      ),
      el(
        "div",
        { class: "avis-source" },
        el(
          "div",
          { class: "mesure" },
          el("span", {}, "Pertinence"),
          el("b", {}, decimal(s.score)),
          el("i", { class: "jauge" }, el("i", { style: `width: ${s.score * 100}%` })),
        ),
        avis("pertinente", "Pertinente", "coche"),
        avis("non_pertinente", "Non pertinente", "croix"),
      ),
    );
  }

  function dessinerListe() {
    const visibles = sources.filter(visible);
    const annotees = sources.filter((s) => s.avis !== null).length;
    notice.replaceChildren(
      icone("info", 18, 2),
      el(
        "span",
        {},
        "Vos avis « pertinente » et « non pertinente » serviront à ré-entraîner le modèle de classement. ",
        el("b", {}, `${accorder(annotees, "annotation")} sur ce dossier.`),
      ),
    );
    liste.replaceChildren(
      el(
        "div",
        { class: "barre discret" },
        el("span", { role: "status" }, el("b", {}, String(visibles.length)), ` sources affichées sur ${sources.length}`),
        el("span", {}, "Tri : score de re-classement"),
      ),
      ...(visibles.length
        ? visibles.map(carteSource)
        : [el("p", { class: "aucun" }, "Aucune source ne correspond à ces filtres.")]),
    );
  }

  // --- Filtres ---

  function filtres() {
    const types = el("div", { class: "segments-type" });
    const dessinerTypes = () =>
      types.replaceChildren(
        ...[
          ["tous", "Tous"],
          ["article", "Articles"],
          ["brevet", "Brevets"],
        ].map(([cle, nom]) =>
          el(
            "button",
            {
              type: "button",
              "aria-pressed": String(filtre.type === cle),
              onclick: () => {
                filtre.type = cle;
                dessinerTypes();
                types.querySelector('[aria-pressed="true"]').focus();
                dessinerListe();
              },
            },
            nom,
          ),
        ),
      );
    dessinerTypes();

    const annee = (texte, cle) =>
      el(
        "label",
        {},
        texte,
        el("input", {
          type: "number",
          value: String(filtre[cle]),
          oninput: (e) => {
            if (!/^\d{4}$/.test(e.target.value)) return; // année en cours de saisie
            filtre[cle] = Number(e.target.value);
            dessinerListe();
          },
        }),
      );
    const minimum = el("b", {}, "≥ 0,00");
    const cases = (cle, valeurs, nom, compter) =>
      valeurs.map((valeur) =>
        el(
          "label",
          { class: "case" },
          el("input", {
            type: "checkbox",
            checked: true,
            onchange: (e) => {
              if (e.target.checked) filtre[cle].add(valeur);
              else filtre[cle].delete(valeur);
              dessinerListe();
            },
          }),
          el("span", {}, nom(valeur)),
          compter ? el("span", { class: "discret" }, String(compter(valeur))) : null,
        ),
      );
    const groupe = (titre, ...contenu) => el("fieldset", {}, el("legend", {}, titre), contenu);
    const nomVerrou = (code) => {
      const titre = verrous.find((v) => v.id === code)?.titre;
      return titre ? el("span", { class: "coupe", title: titre }, `${code} · ${titre}`) : code;
    };
    return el(
      "aside",
      { class: "carte filtres", "aria-label": "Filtres" },
      groupe("Type", types),
      groupe("Année", el("div", { class: "annees" }, annee("De", "de"), annee("À", "a"))),
      groupe(
        "Score de pertinence",
        el("p", { class: "minimum" }, el("span", {}, "Minimum"), minimum),
        el("input", {
          type: "range",
          min: "0",
          max: "0.95",
          step: "0.05",
          value: "0",
          "aria-label": "Score minimum",
          oninput: (e) => {
            filtre.score = Number(e.target.value);
            minimum.textContent = `≥ ${decimal(filtre.score)}`;
            dessinerListe();
          },
        }),
      ),
      groupe(
        "Base d'origine",
        cases("bases", bases, (b) => nomBase({ origine: b }), (b) => sources.filter((s) => s.origine === b).length),
      ),
      codes.length ? groupe("Verrou visé", cases("verrous", codes, nomVerrou)) : null,
    );
  }

  const dejaRedige = etatPartie(analyse, "rapport") !== "en_attente";
  const valides = verrous.filter((v) => v.statut === "valide").length;
  haut.replaceChildren(
    entete({
      dossier,
      etape: 3,
      titre: "Sources trouvées",
      texte: `${sources.length} articles et brevets classés par le modèle de re-classement, à partir de ${accorder(valides, "verrou validé", "verrous validés")}.`,
      actions: [
        boutonLancer(page.id, "rapport", dejaRedige ? "Régénérer le rapport" : "Générer le rapport", {
          principal: !dejaRedige,
          avertir: dejaRedige ? "Régénérer le rapport efface vos corrections. Continuer ?" : null,
          page,
        }),
        dejaRedige
          ? el(
              "a",
              { class: "btn principal", href: `#/dossiers/${encodeURIComponent(page.id)}/rapport` },
              "Voir le rapport",
              icone("fleche"),
            )
          : null,
      ],
    }),
  );
  dessinerListe();
  corps.replaceChildren(notice, el("div", { class: "colonnes" }, filtres(), liste));
}
