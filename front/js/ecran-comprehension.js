// Étape 2 : relire ce que l'outil a compris du projet, avant de chercher des sources.
import { enregistrerComprehension, lireAnalyse, lireComprehension, lireDossier } from "./api.js";
import { bouton, decimal, el, entete } from "./dom.js";
import { icone } from "./icones.js";
import { attendrePartie, boutonLancer, etatPartie } from "./progression.js";

const RESUME = {
  propose: ["Proposé par l'IA · non validé", "bleu"],
  valide: ["Validé par le consultant", "vert"],
};
const niveau = (confiance) => (confiance >= 0.75 ? "vert" : confiance >= 0.5 ? "ambre" : "rouge");

export async function ecranComprehension(zone, page) {
  const dossier = await lireDossier(page.id);
  if (page.signal.aborted) return;
  const haut = el("div", {}, entete({ dossier, etape: 2, titre: "Compréhension du projet" }));
  const corps = el("div", { class: "page" });
  zone.append(haut, corps);
  if (!(await attendrePartie(corps, page.id, "comprehension", page))) return;

  let [comprehension, analyse] = await Promise.all([lireComprehension(page.id), lireAnalyse(page.id)]);
  if (page.signal.aborted) return;
  let modificationResume = false;

  // Enregistre, puis redessine avec la réponse. Rend false en cas d'échec.
  async function changer(changements) {
    page.effacerErreur();
    try {
      comprehension = await enregistrerComprehension(page.id, { ...comprehension, ...changements });
    } catch (erreur) {
      page.signaler(new Error(`Rien n'a été enregistré. ${erreur.message}`));
      return false;
    }
    if (!page.signal.aborted) {
      dessiner();
      page.rafraichir();
    }
    return true;
  }

  // --- Résumé ---

  function carteResume() {
    const [texte, couleur] = RESUME[comprehension.resume_statut];
    const saisie = el("textarea", { rows: "8", "aria-label": "Résumé du projet" });
    saisie.value = comprehension.resume;
    saisie.addEventListener("input", () => (saisie.dataset.modifie = ""));

    async function enregistrer() {
      const resume = saisie.value.trim();
      if (!resume) return page.signaler(new Error("Le résumé ne peut pas être vide."));
      modificationResume = false;
      if (!(await changer({ resume, resume_statut: "valide" }))) modificationResume = true;
    }
    const ouvrir = (oui) => () => {
      modificationResume = oui;
      dessiner();
      if (oui) corps.querySelector("textarea").focus();
    };
    return el(
      "section",
      { class: "carte bloc large", "aria-labelledby": "titre-resume" },
      el(
        "div",
        { class: "tete-bloc" },
        el("h2", { id: "titre-resume" }, "Résumé du projet"),
        el("span", { class: `pilule ${couleur}` }, texte),
      ),
      modificationResume
        ? [
            saisie,
            el(
              "div",
              { class: "actions" },
              bouton("Enregistrer", enregistrer, { class: "btn principal" }),
              bouton("Annuler", ouvrir(false)),
            ),
          ]
        : [
            el("p", { class: "resume" }, comprehension.resume),
            el(
              "div",
              { class: "infos" },
              comprehension.informations.map((i) => el("span", {}, i)),
              el(
                "span",
                { class: "fin" },
                comprehension.resume_statut === "propose"
                  ? el(
                      "button",
                      { class: "lien", type: "button", onclick: () => changer({ resume_statut: "valide" }) },
                      "Valider le résumé",
                    )
                  : null,
                el("button", { class: "lien", type: "button", onclick: ouvrir(true) }, "Modifier le résumé"),
              ),
            ),
          ],
    );
  }

  // --- Mots-clés ---

  function carteMotsCles() {
    const { mots_cles: mots } = comprehension;
    const saisie = el("input", { type: "text", placeholder: "Ajouter un mot-clé", maxlength: "80" });

    async function ajouter(evenement) {
      evenement.preventDefault();
      const mot = saisie.value.trim();
      if (!mot) return;
      if (mots.some((m) => m.toLowerCase() === mot.toLowerCase())) {
        page.signaler(new Error(`« ${mot} » est déjà dans la liste.`));
        return;
      }
      if (await changer({ mots_cles: [...mots, mot] })) corps.querySelector(".ajout input")?.focus();
    }
    return el(
      "section",
      { class: "carte bloc etroit", "aria-labelledby": "titre-mots" },
      el(
        "div",
        { class: "tete-bloc" },
        el("h2", { id: "titre-mots" }, "Mots-clés techniques"),
        el("span", { class: "discret" }, "Utilisés pour la recherche"),
      ),
      el(
        "div",
        { class: "puces" },
        mots.map((mot) =>
          el(
            "span",
            { class: "puce" },
            mot,
            el(
              "button",
              {
                type: "button",
                "aria-label": `Retirer ${mot}`,
                onclick: () => changer({ mots_cles: mots.filter((m) => m !== mot) }),
              },
              icone("croix", 10, 3),
            ),
          ),
        ),
      ),
      el(
        "form",
        { class: "ajout", onsubmit: ajouter },
        el(
          "label",
          {},
          icone("plus"),
          el("span", { class: "invisible" }, "Ajouter un mot-clé"),
          saisie,
        ),
      ),
    );
  }

  // --- Verrous ---

  function verrou(v) {
    const statuer = (statut) => () =>
      changer({
        verrous: comprehension.verrous.map((x) => (x.id === v.id ? { ...x, statut, motif: null } : x)),
      });
    const couleur = niveau(v.confiance);
    const boutons = {
      a_revoir: [
        bouton([icone("coche"), "Valider"], statuer("valide"), { class: "btn principal petit" }),
        bouton([icone("croix", 13), "Rejeter"], statuer("rejete"), { class: "btn petit" }),
      ],
      valide: [
        el("span", { class: "decision vert" }, icone("coche"), "Validé"),
        bouton("Annuler", statuer("a_revoir"), { class: "btn petit" }),
      ],
      rejete: [
        el("span", { class: "decision rouge" }, "Rejeté"),
        bouton("Annuler", statuer("a_revoir"), { class: "btn petit" }),
      ],
    }[v.statut];
    return el(
      "article",
      { class: `verrou ${v.statut}`, "aria-label": `Verrou ${v.id}` },
      el(
        "div",
        { class: "texte-verrou" },
        el("h3", {}, el("span", { class: "code" }, v.id), el("span", { class: "titre" }, v.titre)),
        v.statut === "rejete" && v.motif
          ? el("p", { class: "discret" }, `Rejeté par ${dossier.consultant} : ${v.motif}`)
          : el(
              "blockquote",
              {},
              `« ${v.extrait} »`,
              el("footer", {}, `${v.document} · ${v.emplacement}`),
            ),
      ),
      el(
        "div",
        { class: "avis-verrou" },
        el(
          "div",
          { class: "mesure" },
          el("span", {}, "Confiance"),
          el("b", { class: couleur }, decimal(v.confiance)),
          el("i", { class: `jauge ${couleur}` }, el("i", { style: `width: ${v.confiance * 100}%` })),
        ),
        el("div", { class: "actions" }, boutons),
      ),
    );
  }

  function carteVerrous() {
    const { verrous } = comprehension;
    const nombre = (statut) => verrous.filter((v) => v.statut === statut).length;
    return el(
      "section",
      { class: "carte", "aria-labelledby": "titre-verrous" },
      el(
        "div",
        { class: "barre" },
        el(
          "div",
          {},
          el("h2", { id: "titre-verrous" }, "Verrous techniques détectés ", el("span", { class: "nombre" }, `· ${verrous.length}`)),
          el(
            "p",
            { class: "discret" },
            "Une incertitude scientifique ou technique que l'état de l'art ne permettait pas de lever. Seuls les verrous validés passent dans le rapport.",
          ),
        ),
        el(
          "p",
          { class: "compte" },
          el("span", {}, el("b", { class: "vert" }, String(nombre("valide"))), nombre("valide") > 1 ? " validés" : " validé"),
          el("span", {}, el("b", { class: "ambre" }, String(nombre("a_revoir"))), " à revoir"),
          el("span", {}, el("b", { class: "rouge" }, String(nombre("rejete"))), nombre("rejete") > 1 ? " rejetés" : " rejeté"),
        ),
      ),
      verrous.map(verrou),
    );
  }

  // --- Ensemble ---

  function dessiner() {
    const dejaCherche = etatPartie(analyse, "sources") !== "en_attente";
    const valides = comprehension.verrous.some((v) => v.statut === "valide");
    const chercher = boutonLancer(
      page.id,
      "sources",
      dejaCherche ? "Relancer la recherche" : "Rechercher les sources",
      {
        principal: !dejaCherche,
        avertir: dejaCherche
          ? "Relancer la recherche efface le rapport, avec vos corrections. Continuer ?"
          : null,
        page,
      },
    );
    if (!valides) {
      chercher.disabled = true;
      chercher.title = "Validez au moins un verrou.";
    }
    const voir = `#/dossiers/${encodeURIComponent(page.id)}/sources`;
    haut.replaceChildren(
      entete({
        dossier,
        etape: 2,
        titre: "Compréhension du projet",
        texte: valides ? null : "Validez au moins un verrou pour lancer la recherche de sources.",
        actions: [
          chercher,
          dejaCherche ? el("a", { class: "btn principal", href: voir }, "Voir les sources", icone("fleche")) : null,
        ],
      }),
    );
    corps.replaceChildren(el("div", { class: "colonnes egales" }, carteResume(), carteMotsCles()), carteVerrous());
  }
  dessiner();
}
