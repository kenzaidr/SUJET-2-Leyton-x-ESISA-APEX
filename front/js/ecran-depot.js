// T17.1 : déposer les documents du client et lancer l'analyse.
import { MODE_FACTICE, creerDossier, lancerAnalyse } from "./api.js";
import { el } from "./dom.js";

const EXTENSIONS = [".pdf", ".docx"];
const TAILLE_MAX_MO = 50;

const FICHIERS_EXEMPLE = [
  "Cahier_des_charges_AquaSense.pdf",
  "Note_technique_traitement_signal.pdf",
  "Rapport_essais_secteur_Est.pdf",
  "Journal_RD_2026.docx",
];

function refus(fichier, dejaDeposes) {
  const nom = fichier.name.toLowerCase();
  if (!EXTENSIONS.some((e) => nom.endsWith(e))) return "format non accepté, déposez un PDF ou un Word (.docx)";
  if (fichier.size === 0) return "le fichier est vide";
  if (fichier.size > TAILLE_MAX_MO * 1024 * 1024) return `le fichier dépasse ${TAILLE_MAX_MO} Mo`;
  if (dejaDeposes.some((f) => f.name === fichier.name)) return "un fichier du même nom est déjà déposé";
  return null;
}

function taille(octets) {
  const ko = octets / 1024;
  return ko < 1024
    ? `${Math.max(1, Math.round(ko))} Ko`
    : `${(ko / 1024).toFixed(1).replace(".", ",")} Mo`;
}

// Date locale au format AAAA-MM-JJ (toISOString donnerait la date en temps universel).
function aujourdhui() {
  const d = new Date();
  const deuxChiffres = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

export function ecranDepot(conteneur) {
  let fichiers = [];

  const nom = el("input", { id: "nom", required: true, maxlength: "120", autocomplete: "off" });
  const date = el("input", {
    id: "date",
    type: "date",
    required: true,
    max: aujourdhui(),
    "aria-describedby": "aide-date",
  });
  const choix = el("input", {
    id: "fichiers",
    class: "invisible",
    type: "file",
    multiple: true,
    accept: EXTENSIONS.join(","),
    onchange: () => {
      ajouter(choix.files);
      choix.value = ""; // permet de choisir à nouveau un fichier retiré
    },
  });
  const zone = el(
    "label",
    {
      class: "zone-depot",
      for: "fichiers",
      ondragover: (e) => {
        e.preventDefault();
        zone.classList.add("survol");
      },
      ondragleave: () => zone.classList.remove("survol"),
      ondrop: (e) => {
        e.preventDefault();
        zone.classList.remove("survol");
        ajouter(e.dataTransfer.files);
      },
    },
    el("strong", {}, "Glissez les documents ici, ou cliquez pour les choisir"),
    el("span", { class: "discret" }, `PDF ou Word (.docx), ${TAILLE_MAX_MO} Mo maximum par fichier`),
  );
  const liste = el("ul", { class: "fichiers", "aria-label": "Fichiers déposés" });
  const erreurs = el("div", { "aria-live": "polite" });
  const lancer = el("button", { class: "bouton principal", type: "submit" }, "Lancer l'analyse");

  function ajouter(nouveaux) {
    const refuses = [];
    for (const fichier of nouveaux) {
      const raison = refus(fichier, fichiers);
      if (raison) refuses.push(`${fichier.name} : ${raison}.`);
      else fichiers.push(fichier);
    }
    dessiner(refuses);
  }

  function dessiner(messages = []) {
    liste.replaceChildren(
      ...fichiers.map((fichier) =>
        el(
          "li",
          {},
          el("span", { class: "nom-fichier" }, fichier.name),
          el("span", { class: "discret" }, taille(fichier.size)),
          el(
            "button",
            {
              class: "bouton discret",
              type: "button",
              "aria-label": `Retirer ${fichier.name}`,
              onclick: () => {
                fichiers = fichiers.filter((f) => f !== fichier);
                dessiner();
                choix.focus();
              },
            },
            "Retirer",
          ),
        ),
      ),
    );
    erreurs.replaceChildren(
      ...(messages.length
        ? [el("div", { class: "alerte erreur" }, messages.map((m) => el("p", {}, m)))]
        : []),
    );
  }

  async function envoyer(evenement) {
    evenement.preventDefault();
    if (!nom.value.trim()) return dessiner(["Indiquez le nom du client."]);
    if (!fichiers.length) return dessiner(["Déposez au moins un document avant de lancer l'analyse."]);
    dessiner();
    lancer.disabled = true;
    lancer.textContent = "Envoi des documents…";
    try {
      const dossier = await creerDossier({
        nomClient: nom.value.trim(),
        dateDebutTravaux: date.value,
        fichiers,
      });
      await lancerAnalyse(dossier.dossier_id);
      location.hash = `#/dossiers/${encodeURIComponent(dossier.dossier_id)}/suivi`;
    } catch (erreur) {
      dessiner([erreur.message]);
      lancer.disabled = false;
      lancer.textContent = "Lancer l'analyse";
    }
  }

  function remplirExemple() {
    nom.value = "AquaSense";
    date.value = "2026-01-05";
    fichiers = FICHIERS_EXEMPLE.map((f) => new File(["Document fictif"], f));
    dessiner();
  }

  conteneur.append(
    el("h1", {}, "Nouveau dossier"),
    el(
      "p",
      { class: "chapeau" },
      "Déposez les documents techniques du client. SourCIR cherche les sources et rédige un brouillon de rapport CIR, que vous relisez.",
    ),
    el(
      "form",
      { class: "carte formulaire", onsubmit: envoyer },
      el("div", { class: "champ" }, el("label", { for: "nom" }, "Nom du client"), nom),
      el(
        "div",
        { class: "champ" },
        el("label", { for: "date" }, "Date de début des travaux"),
        date,
        el(
          "p",
          { id: "aide-date", class: "discret" },
          "L'état de l'art se juge à cette date : les sources publiées après ne comptent pas.",
        ),
      ),
      el(
        "div",
        { class: "champ" },
        el("span", { class: "titre-champ" }, "Documents du client"),
        choix,
        zone,
        liste,
      ),
      erreurs,
      el(
        "div",
        { class: "actions" },
        lancer,
        MODE_FACTICE
          ? el(
              "button",
              { class: "bouton", type: "button", onclick: remplirExemple },
              "Remplir avec l'exemple AquaSense",
            )
          : null,
      ),
    ),
  );
}
