// Étape 4 (T17.3 et T31) : lire le rapport, corriger chaque section, puis la valider.
import { enregistrerRapport, lireDossier, lireRapport, lireSources } from "./api.js";
import { accorder, bouton, dateLisible, el, entete, lienExterne, messageErreur } from "./dom.js";
import { lireZone, zoneModifiable } from "./editeur.js";
import { icone } from "./icones.js";
import { VERDICTS, choixSource, detailCitation } from "./panneau-source.js";
import { attendrePartie } from "./progression.js";
import {
  bilanSection,
  changerSource,
  changerStatut,
  estValidee,
  etatCitation,
  modifierSection,
  problemeTexte,
  validerRapport,
  verifierCitation,
} from "./rapport.js";
import { alerteDate, etiquetteType, identite, nomBase } from "./source.js";

// En dessous de cette largeur, le panneau s'ouvre par-dessus le texte (même valeur dans style.css).
const petitEcran = matchMedia("(max-width: 1080px)");

export async function ecranRapport(zone, page) {
  const { id, signal } = page;
  const dossier = await lireDossier(id);
  if (signal.aborted) return;
  const haut = el("div", {}, entete({ dossier, etape: 4, titre: "Rapport technique" }));
  const suite = el("div", { class: "page" });
  zone.append(haut, suite);
  if (!(await attendrePartie(suite, id, "rapport", page))) return;

  let [rapport, { sources }] = await Promise.all([lireRapport(id), lireSources(id)]);
  if (signal.aborted) return;

  const debut = dossier.date_debut_travaux;
  const parSource = new Map(sources.map((s) => [s.source_id, s]));
  let citationOuverte = null; // id de la citation affichée dans le panneau
  let sectionOuverte = null; // id de la section en cours de modification
  let remplacement = false; // le panneau propose-t-il les sources de remplacement ?
  let boutons = new Map(); // id de citation -> bouton dans le texte

  const bilan = el("p", { class: "carte bilan" });
  const annonce = el("p", { class: "annonce", role: "status" });
  const corps = el("article", { class: "carte rapport" });
  const panneau = el("aside", { class: "carte panneau", "aria-label": "Source citée", tabindex: "-1" });

  // Envoie la nouvelle version, puis redessine avec la réponse de l'API : elle peut avoir
  // recontrôlé les citations (T23). Rend false si l'enregistrement a échoué.
  async function enregistrer(nouveau, message) {
    try {
      rapport = await enregistrerRapport(id, nouveau);
    } catch (erreur) {
      if (!signal.aborted) annoncer(`Rien n'a été enregistré. ${erreur.message}`, true);
      return false;
    }
    if (signal.aborted) return true;
    dessiner();
    page.rafraichir();
    annoncer(message);
    return true;
  }

  function annoncer(message, erreur = false) {
    annonce.textContent = message;
    annonce.classList.toggle("echec", erreur);
  }

  // --- Texte du rapport ---

  function fragment(f) {
    if (f.texte !== undefined) return f.texte;
    if (f.document !== undefined) {
      return el("span", { class: "piece", title: "Document du client" }, f.document);
    }
    if (f.a_completer !== undefined) {
      return el("span", { class: "a-completer" }, `À compléter\u00a0: ${f.a_completer}`);
    }
    const citation = rapport.citations.find((c) => c.id === f.citation);
    if (!citation) return el("span", { class: "a-completer" }, "Citation introuvable");
    const etat = etatCitation(citation);
    const lien = el(
      "button",
      {
        type: "button",
        class: `citation ${etat}`,
        title: VERDICTS[etat].texte,
        "aria-label": `Citation ${citation.numero}, ${VERDICTS[etat].texte}`,
        "aria-pressed": String(citation.id === citationOuverte),
        onclick: () => choisir(citation.id),
      },
      `[${citation.numero}${VERDICTS[etat].signe}]`,
    );
    boutons.set(citation.id, lien);
    return lien;
  }

  function feu({ feu: couleur, nonSoutenues, aVerifier }) {
    const texte = {
      gris: "Aucune citation",
      vert: "Citations vérifiées",
      orange: `${accorder(aVerifier, "citation")} à vérifier`,
      rouge: `${accorder(nonSoutenues, "citation non soutenue", "citations non soutenues")}${aVerifier ? `, ${aVerifier} à vérifier` : ""}`,
    }[couleur];
    return el("span", { class: `feu ${couleur}` }, texte);
  }

  function dessinerSection(section, i) {
    const etat = bilanSection(rapport, section);
    const enModification = section.id === sectionOuverte;
    return el(
      "section",
      { id: `section-${section.id}` },
      el(
        "div",
        { class: "tete-section" },
        el("h2", {}, `${i + 1}. ${section.titre}`),
        feu(etat),
        enModification ? null : dessinerActions(section, etat),
      ),
      enModification
        ? dessinerEditeur(section)
        : [resteAFaire(section, etat), section.paragraphes.map((p) => el("p", {}, p.map(fragment)))],
    );
  }

  function dessinerActions(section, etat) {
    const occupe = sectionOuverte !== null; // une seule section modifiée à la fois
    const statut = estValidee(section)
      ? [
          el("span", { class: "decision vert" }, icone("coche"), "Validée"),
          bouton("Annuler", () => changer(section, "brouillon", "remise en brouillon"), {
            class: "btn petit",
            "aria-label": `Remettre en brouillon la section ${section.titre}`,
            disabled: occupe,
          }),
        ]
      : bouton([icone("coche"), "Valider"], () => changer(section, "validee", "validée"), {
          class: "btn petit",
          disabled: occupe || !etat.validable,
          "aria-label": `Valider la section ${section.titre}`,
        });
    return el(
      "div",
      { class: "actions actions-section" },
      bouton("Modifier", () => ouvrir(section), {
        class: "btn petit",
        disabled: occupe,
        "aria-label": `Modifier la section ${section.titre}`,
      }),
      statut,
    );
  }

  function resteAFaire(section, etat) {
    const aRelire = etat.nonSoutenues + etat.aVerifier;
    const reste = [
      aRelire ? `${accorder(aRelire, "citation")} à relire` : null,
      etat.aCompleter ? `${accorder(etat.aCompleter, "information")} à compléter` : null,
    ].filter(Boolean);
    if (estValidee(section) || !reste.length) return null;
    return el("p", { class: "discret reste" }, `Avant de valider : ${reste.join(", ")}.`);
  }

  async function changer(section, statut, mot) {
    if (await enregistrer(changerStatut(rapport, section.id, statut), `Section « ${section.titre} » ${mot}.`)) {
      montrerSection(section.id);
    }
  }

  // --- Modification d'une section ---

  function ouvrir(section, idCitation = null) {
    sectionOuverte = section.id;
    // Sur petit écran, le panneau recouvre le texte à corriger.
    if (petitEcran.matches) citationOuverte = null;
    remplacement = false;
    annoncer("");
    dessiner();
    corps.querySelector(".zone-texte").focus();
    boutons.get(idCitation)?.scrollIntoView({ block: "center" });
  }

  function dessinerEditeur(section) {
    const zone = zoneModifiable(section, fragment);
    const erreur = el("div", { role: "alert" });
    // data-modifie : app.js demande confirmation avant de quitter la page.
    zone.addEventListener("input", () => (zone.dataset.modifie = ""));
    const garder = bouton(
      "Enregistrer",
      async () => {
        const paragraphes = lireZone(zone);
        const probleme = problemeTexte(paragraphes);
        if (probleme) {
          erreur.replaceChildren(messageErreur(new Error(probleme)));
          zone.focus();
          return;
        }
        erreur.replaceChildren();
        garder.disabled = true;
        sectionOuverte = null;
        const nouveau = modifierSection(rapport, section.id, paragraphes);
        if (await enregistrer(nouveau, `Section « ${section.titre} » enregistrée.`)) {
          montrerSection(section.id);
        } else {
          // Échec : l'éditeur reste ouvert avec le texte saisi.
          sectionOuverte = section.id;
          garder.disabled = false;
        }
      },
      { class: "btn principal" },
    );
    const annuler = bouton("Annuler", () => {
      sectionOuverte = null;
      dessiner();
      montrerSection(section.id);
    });
    return [
      zone,
      el(
        "p",
        { class: "discret" },
        "Cliquez sur un champ « À compléter » pour le remplacer. Si vous changez la phrase d'une citation, elle repasse « à vérifier ».",
      ),
      erreur,
      el("div", { class: "actions" }, garder, annuler),
    ];
  }

  function montrerSection(idSection) {
    const section = document.getElementById(`section-${idSection}`);
    section?.querySelector(".actions-section .btn")?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "nearest" });
  }

  // --- Panneau de la source ---

  function choisir(idCitation) {
    citationOuverte = idCitation;
    remplacement = false;
    dessinerPanneau();
    panneau.focus({ preventScroll: true });
  }

  // Citation à relire en premier : non soutenue, sinon à vérifier.
  const aRelire = () =>
    ["non_soutenue", "a_verifier"]
      .map((etat) => rapport.citations.find((c) => etatCitation(c) === etat))
      .find(Boolean);

  function dessinerPanneau() {
    const { citations } = rapport;
    let position = citations.findIndex((c) => c.id === citationOuverte);
    // Sur grand écran, le panneau montre toujours une citation : d'abord celles à relire.
    if (position === -1 && !petitEcran.matches) position = citations.indexOf(aRelire() ?? citations[0]);
    const citation = citations[position];
    citationOuverte = citation?.id ?? null;
    for (const [autre, lien] of boutons) {
      lien.setAttribute("aria-pressed", String(autre === citationOuverte));
    }
    panneau.hidden = !citation;
    if (!citation) return panneau.replaceChildren();

    panneau.scrollTop = 0;
    const source = parSource.get(citation.source_id);
    if (remplacement) {
      const autres = sources.filter(
        (s) => s !== source && s.avis !== "non_pertinente" && s.passages.length,
      );
      const fermer = () => choisir(citation.id);
      const remplacer = async (nouvelle) => {
        remplacement = false;
        await enregistrer(changerSource(rapport, citation.id, nouvelle), "Source remplacée. Vérifiez la citation.");
        panneau.focus({ preventScroll: true });
      };
      return panneau.replaceChildren(...choixSource(citation, autres, remplacer, fermer));
    }

    const aller = (pas) => () => {
      const suivante = citations[(position + pas + citations.length) % citations.length];
      choisir(suivante.id);
      boutons.get(suivante.id)?.scrollIntoView({ block: "center" });
    };
    // Pas pendant une modification : redessiner effacerait le texte en cours de saisie.
    const libre = sectionOuverte === null;
    const actions = {
      precedente: aller(-1),
      suivante: aller(1),
      fermer: () => {
        citationOuverte = null;
        dessinerPanneau();
        boutons.get(citation.id)?.focus();
      },
      accepter: libre
        ? async (oui) => {
            const message = oui ? "acceptée" : "remise à relire";
            await enregistrer(
              verifierCitation(rapport, citation.id, oui),
              `Citation [${citation.numero}] ${message}.`,
            );
            panneau.focus({ preventScroll: true });
          }
        : null,
      reformuler: libre
        ? () =>
            ouvrir(
              rapport.sections.find((s) => s.paragraphes.flat().some((f) => f.citation === citation.id)),
              citation.id,
            )
        : null,
      changer: libre
        ? () => {
            remplacement = true;
            dessinerPanneau();
            panneau.focus({ preventScroll: true });
          }
        : null,
    };
    panneau.replaceChildren(...detailCitation(citation, source, debut, actions));
  }

  // --- Bibliographie ---

  function dessinerBibliographie() {
    const numeros = new Map(rapport.citations.map((c) => [c.source_id, c.numero]));
    const citees = sources
      .filter((s) => numeros.has(s.source_id))
      .sort((a, b) => numeros.get(a.source_id) - numeros.get(b.source_id));
    const autres = sources.filter((s) => !numeros.has(s.source_id));
    const reference = (source) =>
      el(
        "li",
        {},
        el("span", { class: "numero" }, numeros.has(source.source_id) ? `[${numeros.get(source.source_id)}]` : "–"),
        el(
          "div",
          {},
          lienExterne(source.url, source.titre),
          el("p", { class: "discret" }, identite(source)),
          el("p", { class: "etiquettes" }, etiquetteType(source), el("span", {}, nomBase(source))),
          alerteDate(source, debut),
          source.raison ? el("p", {}, `Choisie pour : ${source.raison}`) : null,
        ),
      );
    return [
      el(
        "section",
        { id: "section-bibliographie" },
        el("h2", {}, "Bibliographie"),
        el("ul", { class: "references" }, citees.map(reference)),
      ),
      autres.length
        ? el(
            "details",
            {},
            el("summary", {}, `${autres.length} autres sources retenues, non citées`),
            el("ul", { class: "references" }, autres.map(reference)),
          )
        : null,
    ].filter(Boolean);
  }

  // --- Ensemble ---

  function dessinerEntete() {
    const { sections } = rapport;
    const validees = sections.filter(estValidee).length;
    const complet = validees === sections.length;
    const pret = sections.every((s) => bilanSection(rapport, s).validable);
    const valider = bouton(
      [icone("bouclier"), "Marquer comme validé par le consultant"],
      () => enregistrer(validerRapport(rapport), "Rapport validé par le consultant."),
      {
        class: "btn principal",
        disabled: !pret || sectionOuverte !== null,
        title: pret ? null : "Relisez d'abord les citations signalées et remplissez les champs « À compléter ».",
      },
    );
    haut.replaceChildren(
      entete({
        dossier,
        etape: 4,
        titre: rapport.titre,
        texte: `${complet ? "Validé" : "Brouillon"} · généré le ${dateLisible(rapport.genere_le, "short")} · ${accorder(validees, "section validée", "sections validées")} sur ${sections.length}`,
        actions: [
          el(
            "div",
            { class: "exporter", role: "group", "aria-label": "Exporter" },
            el("span", { class: "discret" }, "Exporter"),
            bouton("Word", null, { disabled: true, title: "L'export Word n'est pas encore disponible." }),
            bouton("PDF", () => window.print(), { disabled: sectionOuverte !== null }),
          ),
          complet
            ? el("span", { class: "decision vert" }, icone("bouclier"), "Validé par le consultant")
            : valider,
        ],
      }),
    );
  }

  function dessinerBilan() {
    const { citations } = rapport;
    bilan.replaceChildren(
      el("strong", {}, accorder(citations.length, "citation contrôlée", "citations contrôlées")),
      ...Object.entries(VERDICTS).flatMap(([etat, v]) => {
        const nombre = citations.filter((c) => etatCitation(c) === etat).length;
        return nombre ? [el("span", { class: `compte ${etat}` }, accorder(nombre, ...v.compte))] : [];
      }),
      el("span", { class: "discret fin" }, "Cliquez sur une référence pour voir la source"),
    );
  }

  function sommaire() {
    const lien = (cle, texte) =>
      el(
        "button",
        {
          type: "button",
          onclick: () => document.getElementById(`section-${cle}`).scrollIntoView({ block: "start" }),
        },
        texte,
      );
    return el(
      "nav",
      { class: "sommaire", "aria-label": "Sections du rapport" },
      rapport.sections.map((s, i) => lien(s.id, `${i + 1}. ${s.titre}`)),
      lien("bibliographie", "Bibliographie"),
    );
  }

  function dessiner() {
    boutons = new Map();
    dessinerEntete();
    dessinerBilan();
    corps.replaceChildren(sommaire(), ...rapport.sections.map(dessinerSection), ...dessinerBibliographie());
    dessinerPanneau();
  }

  suite.replaceChildren(bilan, annonce, el("div", { class: "colonnes" }, corps, panneau));
  dessiner();
}
