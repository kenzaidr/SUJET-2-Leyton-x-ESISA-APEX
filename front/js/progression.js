// T17.2 : suivre l'analyse. Elle avance en trois parties, avec une pause entre elles pour que
// le consultant valide les verrous, puis relise les sources.
import { lancerAnalyse, lireAnalyse } from "./api.js";
import { bouton, el, messageErreur } from "./dom.js";
import { icone } from "./icones.js";

const INTERVALLE_MS = 1000;

const PARTIES = {
  comprehension: ["ingestion", "comprehension"],
  sources: ["recherche", "classement"],
  rapport: ["redaction"],
};
const PRECEDENTE = {
  comprehension: ["documents", "Aller aux documents", "Déposez les documents du client, puis lancez l'analyse."],
  sources: ["comprehension", "Aller à la compréhension", "Validez les verrous du projet, puis lancez la recherche de sources."],
  rapport: ["sources", "Aller aux sources", "Relisez les sources trouvées, puis générez le rapport."],
};
const NOMS = {
  ingestion: ["Lecture des documents", "Extraire le texte des fichiers"],
  comprehension: ["Compréhension du projet", "Trouver le sujet, les mots-clés et les verrous"],
  recherche: ["Recherche de sources", "Interroger les bases d'articles et de brevets"],
  classement: ["Classement des sources", "Garder les 10 sources les plus pertinentes"],
  redaction: ["Rédaction et vérification", "Écrire le brouillon et contrôler chaque citation"],
};
const STATUTS = { en_attente: "En attente", en_cours: "En cours", terminee: "Terminé", erreur: "Échec" };

const etapesDe = (analyse, partie) => analyse.etapes.filter((e) => PARTIES[partie].includes(e.id));

// État d'une partie : en_attente (jamais lancée), en_cours, terminee ou erreur.
export function etatPartie(analyse, partie) {
  const statuts = etapesDe(analyse, partie).map((e) => e.statut);
  if (statuts.includes("erreur")) return "erreur";
  if (statuts.every((s) => s === "terminee")) return "terminee";
  if (statuts.every((s) => s === "en_attente")) return "en_attente";
  return "en_cours";
}

function dessinerEtape(etape) {
  const [nom, description] = NOMS[etape.id];
  const dessin = { terminee: "coche", erreur: "croix" }[etape.statut];
  return el(
    "li",
    { class: etape.statut },
    el("span", { class: "pastille" }, dessin ? icone(dessin, 14, 3) : null),
    el("div", {}, el("strong", {}, nom), el("span", { class: "discret" }, etape.detail ?? description)),
    el("span", { class: "statut" }, STATUTS[etape.statut]),
  );
}

// Affiche l'avancement dans la zone jusqu'à la fin de la partie.
// Rend true quand le résultat est prêt, false si la page a été quittée ou si rien n'est lancé.
export function attendrePartie(zone, id, partie, { signal, rafraichir }) {
  return new Promise((repondre) => {
    signal.addEventListener("abort", () => repondre(false));
    let etatAffiche = null;

    async function suivre() {
      let analyse;
      try {
        analyse = await lireAnalyse(id);
      } catch (erreur) {
        if (!signal.aborted) zone.replaceChildren(messageErreur(erreur, bouton("Réessayer", suivre)));
        return;
      }
      if (signal.aborted) return;
      const etat = etatPartie(analyse, partie);
      if (etatAffiche !== null && etat !== etatAffiche) rafraichir();
      etatAffiche = etat;

      if (etat === "terminee") {
        zone.replaceChildren();
        repondre(true);
        return;
      }
      if (etat === "en_attente") {
        const [page, texte, explication] = PRECEDENTE[partie];
        zone.replaceChildren(
          el(
            "div",
            { class: "carte vide" },
            el("h2", {}, "Cette étape n'est pas encore lancée"),
            el("p", {}, explication),
            el("a", { class: "btn principal", href: `#/dossiers/${encodeURIComponent(id)}/${page}` }, texte),
          ),
        );
        repondre(false);
        return;
      }
      zone.replaceChildren(
        el("ol", { class: "carte progression", role: "status" }, etapesDe(analyse, partie).map(dessinerEtape)),
        ...(etat === "erreur"
          ? [
              messageErreur(
                new Error(analyse.erreur ?? "Une étape a échoué."),
                bouton("Relancer cette étape", relancer, { class: "btn principal" }),
              ),
            ]
          : []),
      );
      if (etat === "en_cours") setTimeout(suivre, INTERVALLE_MS);
    }

    async function relancer() {
      try {
        await lancerAnalyse(id, partie);
      } catch (erreur) {
        if (!signal.aborted) zone.replaceChildren(messageErreur(erreur, bouton("Réessayer", relancer)));
        return;
      }
      suivre();
    }

    suivre();
  });
}

// Bouton qui lance une partie de l'analyse, puis ouvre la page où elle s'affiche.
export function boutonLancer(id, partie, texte, { principal = true, avertir = null, page } = {}) {
  const lancer = bouton(
    [texte, principal ? icone("fleche") : null],
    async () => {
      if (avertir && !confirm(avertir)) return;
      lancer.disabled = true;
      try {
        await lancerAnalyse(id, partie);
        page.aller(partie);
      } catch (erreur) {
        lancer.disabled = false;
        page.signaler(erreur);
      }
    },
    { class: principal ? "btn principal" : "btn" },
  );
  return lancer;
}
