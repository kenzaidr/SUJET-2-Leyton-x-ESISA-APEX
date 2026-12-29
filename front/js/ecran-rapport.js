// T17.3 et T31 : lire le rapport, corriger chaque section, puis la valider.
import { enregistrerRapport, lireDossier, lireRapport, lireSources } from "./api.js";
import { accorder, dateLisible, el, lienExterne, messageErreur } from "./dom.js";
import { lireZone, zoneModifiable } from "./editeur.js";
import {
  VERDICTS,
  alerteDate,
  citationsARelire,
  detailCitation,
  etiquettes,
  identite,
} from "./panneau-source.js";
import {
  bilanSection,
  changerStatut,
  estValidee,
  etatCitation,
  modifierSection,
  problemeTexte,
  verifierCitation,
} from "./rapport.js";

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

  const debut = dossier.date_debut_travaux;
  const parSource = new Map(sources.map((s) => [s.source_id, s]));
  let citationOuverte = null; // id de la citation affichée dans le panneau
  let sectionOuverte = null; // id de la section en cours de modification
  let boutons = new Map(); // id de citation -> bouton dans le texte

  const chapeau = el("p", { class: "chapeau" });
  const bilan = el("p", { class: "carte bilan" });
  const annonce = el("p", { class: "annonce", role: "status" });
  const corps = el("article", { class: "carte rapport" });
  const panneau = el("aside", { class: "carte panneau", "aria-label": "Source citée", tabindex: "-1" });

  const bouton = (texte, action, attributs = {}) =>
    el("button", { class: "bouton", type: "button", onclick: action, ...attributs }, texte);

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
    const validee = estValidee(section);
    const tete = el(
      "div",
      { class: "tete-section" },
      el("h2", {}, `${i + 1}. ${section.titre}`),
      feu(etat),
      el("span", { class: `badge ${validee ? "validee" : ""}` }, validee ? "Validée" : "Brouillon"),
    );
    const enModification = section.id === sectionOuverte;
    const contenu = enModification
      ? dessinerEditeur(section)
      : [section.paragraphes.map((p) => el("p", {}, p.map(fragment))), dessinerActions(section, etat, validee)];
    return el("section", { id: `section-${section.id}` }, tete, contenu);
  }

  function dessinerActions(section, etat, validee) {
    const occupe = sectionOuverte !== null; // une seule section modifiée à la fois
    const aRelire = etat.nonSoutenues + etat.aVerifier;
    const reste = [
      aRelire ? `${accorder(aRelire, "citation")} à relire` : null,
      etat.aCompleter ? `${accorder(etat.aCompleter, "information")} à compléter` : null,
    ].filter(Boolean);
    const statut = validee
      ? bouton(
          "Remettre en brouillon",
          () => changer(section, "brouillon", "remise en brouillon"),
          { disabled: occupe },
        )
      : bouton("Valider la section", () => changer(section, "validee", "validée"), {
          disabled: occupe || !etat.validable,
        });
    return el(
      "div",
      { class: "actions actions-section" },
      bouton("Modifier", () => ouvrir(section), {
        disabled: occupe,
        "aria-label": `Modifier la section ${section.titre}`,
      }),
      statut,
      !validee && reste.length
        ? el("span", { class: "discret" }, `Avant de valider : ${reste.join(", ")}.`)
        : null,
    );
  }

  async function changer(section, statut, mot) {
    if (await enregistrer(changerStatut(rapport, section.id, statut), `Section « ${section.titre} » ${mot}.`)) {
      montrerSection(section.id);
    }
  }

  // --- Modification d'une section ---

  function ouvrir(section) {
    sectionOuverte = section.id;
    // Sur petit écran, le panneau recouvre le texte à corriger.
    if (matchMedia("(max-width: 1080px)").matches) citationOuverte = null;
    annoncer("");
    dessiner();
    corps.querySelector(".zone-texte").focus();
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
      { class: "bouton principal" },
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
      el("div", { class: "actions actions-section" }, garder, annuler),
    ];
  }

  function montrerSection(idSection) {
    const section = document.getElementById(`section-${idSection}`);
    section?.querySelector(".actions-section .bouton")?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "nearest" });
  }

  // --- Panneau de la source ---

  function choisir(idCitation) {
    citationOuverte = idCitation;
    dessinerPanneau();
    panneau.scrollTop = 0;
    panneau.focus({ preventScroll: true });
  }

  function dessinerPanneau() {
    const { citations } = rapport;
    const position = citations.findIndex((c) => c.id === citationOuverte);
    if (position === -1) citationOuverte = null; // la citation a été retirée du texte
    for (const [autre, lien] of boutons) {
      lien.setAttribute("aria-pressed", String(autre === citationOuverte));
    }
    panneau.classList.toggle("ouvert", citationOuverte !== null);
    if (citationOuverte === null) {
      panneau.replaceChildren(...citationsARelire(citations, choisir));
      return;
    }
    const citation = citations[position];
    const aller = (pas) => () => {
      const suivante = citations[(position + pas + citations.length) % citations.length];
      choisir(suivante.id);
      boutons.get(suivante.id)?.scrollIntoView({ block: "center" });
    };
    const actions = {
      precedente: aller(-1),
      suivante: aller(1),
      fermer: () => {
        citationOuverte = null;
        dessinerPanneau();
        boutons.get(citation.id)?.focus();
      },
      // Pas pendant une modification : redessiner effacerait le texte en cours de saisie.
      verifier: sectionOuverte ? null : async (oui) => {
        const message = oui ? "marquée comme vérifiée" : "remise à vérifier";
        await enregistrer(
          verifierCitation(rapport, citation.id, oui),
          `Citation [${citation.numero}] ${message}.`,
        );
        panneau.focus({ preventScroll: true });
      },
    };
    panneau.replaceChildren(
      ...detailCitation(citation, parSource.get(citation.source_id), debut, actions),
    );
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
          etiquettes(source),
          alerteDate(source, debut),
          source.raison ? el("p", {}, `Choisie pour : ${source.raison}`) : null,
        ),
      );
    return [
      el(
        "section",
        {},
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

  function dessiner() {
    boutons = new Map();
    const { sections, citations } = rapport;
    const validees = sections.filter(estValidee).length;
    chapeau.textContent = `${dossier.nom_client}, travaux commencés le ${dateLisible(debut)}. ${
      validees === sections.length
        ? "Toutes les sections sont validées par le consultant."
        : "Brouillon à relire et à valider par un consultant."
    }`;
    bilan.replaceChildren(
      el("strong", {}, `${accorder(validees, "section validée", "sections validées")} sur ${sections.length}`),
      el("strong", {}, accorder(citations.length, "citation")),
      ...Object.entries(VERDICTS).flatMap(([etat, v]) => {
        const nombre = citations.filter((c) => etatCitation(c) === etat).length;
        return nombre ? [el("span", { class: `verdict-court ${etat}` }, accorder(nombre, ...v.compte))] : [];
      }),
    );
    corps.replaceChildren(...sections.map(dessinerSection), ...dessinerBibliographie());
    dessinerPanneau();
  }

  dessiner();
  conteneur.replaceChildren(
    el("h1", {}, rapport.titre),
    chapeau,
    bilan,
    annonce,
    el("div", { class: "colonnes" }, corps, panneau),
  );
}
