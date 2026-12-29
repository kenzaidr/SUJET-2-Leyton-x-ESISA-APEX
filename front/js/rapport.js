// Règles du mode consultant (T31), sans affichage : faciles à tester et à expliquer.
// Chaque fonction renvoie un nouveau rapport et ne modifie jamais celui qu'elle reçoit.

const EXPLICATION_MODIFIEE =
  "La phrase a été modifiée depuis le contrôle automatique. Comparez-la au passage de la source.";
const EXPLICATION_SOURCE =
  "Vous avez choisi cette source. Vérifiez que son passage soutient bien la phrase.";

// État affiché d'une citation : l'avis du consultant passe avant le contrôle automatique.
export function etatCitation(citation) {
  return citation.verifiee_par_consultant ? "verifiee" : citation.statut;
}

export function estValidee(section) {
  return section.statut === "validee";
}

function idsCitations(paragraphes) {
  return paragraphes.flat().flatMap((f) => (f.citation === undefined ? [] : [f.citation]));
}

// Feu d'une section et ce qu'il reste à faire avant de pouvoir la valider.
export function bilanSection(rapport, section) {
  const presentes = new Set(idsCitations(section.paragraphes));
  const citations = rapport.citations.filter((c) => presentes.has(c.id));
  const compter = (etat) => citations.filter((c) => etatCitation(c) === etat).length;
  const nonSoutenues = compter("non_soutenue");
  const aVerifier = compter("a_verifier");
  const aCompleter = section.paragraphes.flat().filter((f) => f.a_completer !== undefined).length;

  let feu = "vert";
  if (nonSoutenues) feu = "rouge";
  else if (aVerifier) feu = "orange";
  else if (!citations.length) feu = "gris";

  const validable = !nonSoutenues && !aVerifier && !aCompleter;
  return { feu, nonSoutenues, aVerifier, aCompleter, validable };
}

// Phrase qui contient chaque citation d'une section : Map(id de citation -> phrase).
export function phrasesCitees(paragraphes) {
  const phrases = new Map();
  for (const paragraphe of paragraphes) {
    let texte = "";
    const positions = [];
    for (const f of paragraphe) {
      if (f.citation !== undefined) positions.push([f.citation, texte.length]);
      else texte += f.texte ?? "";
    }
    // Fin de phrase : un point, « ! » ou « ? » suivi d'un espace ou de la fin du paragraphe.
    const fins = [...texte.matchAll(/[.!?](?=\s|$)/g)].map((m) => m.index + 1);
    for (const [id, position] of positions) {
      const debut = fins.findLast((fin) => fin <= position) ?? 0;
      const fin = fins.find((f) => f > position) ?? texte.length;
      const phrase = texte.slice(debut, fin).replace(/\s+/g, " ").replace(/ ([.,])/g, "$1").trim();
      phrases.set(id, phrase);
    }
  }
  return phrases;
}

// Garde les citations encore présentes et les renumérote dans l'ordre du texte.
function rangerCitations(sections, citations) {
  const parId = new Map(citations.map((c) => [c.id, c]));
  const numeros = new Map(); // source_id -> numéro
  return sections
    .flatMap((s) => idsCitations(s.paragraphes))
    .filter((id) => parId.has(id))
    .map((id) => {
      const citation = parId.get(id);
      if (!numeros.has(citation.source_id)) numeros.set(citation.source_id, numeros.size + 1);
      return { ...citation, numero: numeros.get(citation.source_id) };
    });
}

// Problème qui empêche d'enregistrer un texte, ou null.
export function problemeTexte(paragraphes) {
  if (!paragraphes.length) {
    return "La section ne peut pas être vide. Si elle ne s'applique pas au dossier, écrivez « Sans objet ».";
  }
  const numero = paragraphes.flat().find((f) => /\[\d+[?!]?\]/.test(f.texte ?? ""));
  if (numero) {
    const [trouve] = numero.texte.match(/\[\d+[?!]?\]/);
    return `${trouve} a été tapé ou collé dans le texte. Il ne renvoie à aucune source : retirez-le.`;
  }
  return null;
}

// T31.1 : remplace le texte d'une section. Si la phrase d'une citation a changé, le contrôle
// automatique ne vaut plus : la citation repasse « à vérifier », et la section en brouillon.
export function modifierSection(rapport, idSection, paragraphes) {
  const ancienne = rapport.sections.find((s) => s.id === idSection);
  if (JSON.stringify(ancienne.paragraphes) === JSON.stringify(paragraphes)) return rapport;

  const avant = phrasesCitees(ancienne.paragraphes);
  const apres = phrasesCitees(paragraphes);
  const sections = rapport.sections.map((s) =>
    s.id === idSection ? { ...s, paragraphes, statut: "brouillon" } : s,
  );
  const citations = rapport.citations.map((c) => {
    if (!apres.has(c.id) || apres.get(c.id) === avant.get(c.id)) return c;
    return {
      ...c,
      phrase: apres.get(c.id),
      statut: "a_verifier",
      explication: EXPLICATION_MODIFIEE,
      verifiee_par_consultant: false,
    };
  });
  return { ...rapport, sections, citations: rangerCitations(sections, citations) };
}

// T31.2 : valide une section, ou la remet en brouillon.
export function changerStatut(rapport, idSection, statut) {
  const section = rapport.sections.find((s) => s.id === idSection);
  if (statut === "validee" && !bilanSection(rapport, section).validable) {
    throw new Error("Cette section a encore des points à traiter.");
  }
  const sections = rapport.sections.map((s) => (s.id === idSection ? { ...s, statut } : s));
  return { ...rapport, sections };
}

// T31.3 : le consultant confirme une citation après avoir lu le passage, ou retire son accord.
export function verifierCitation(rapport, idCitation, verifiee) {
  const citations = rapport.citations.map((c) =>
    c.id === idCitation ? { ...c, verifiee_par_consultant: verifiee } : c,
  );
  const nouveau = { ...rapport, citations };
  // Une section validée ne peut pas garder une citation en attente.
  const sections = rapport.sections.map((s) =>
    estValidee(s) && !bilanSection(nouveau, s).validable ? { ...s, statut: "brouillon" } : s,
  );
  return { ...nouveau, sections };
}

// Le consultant remplace la source d'une citation. Personne n'a encore comparé la phrase à ce
// nouveau passage : la citation repasse « à vérifier », et sa section en brouillon.
export function changerSource(rapport, idCitation, source) {
  const passage = source.passages[0];
  if (!passage) throw new Error("Cette source n'a pas de passage à citer.");
  const citations = rapport.citations.map((c) =>
    c.id === idCitation
      ? {
          ...c,
          source_id: source.source_id,
          passage,
          emplacement: null,
          statut: "a_verifier",
          explication: EXPLICATION_SOURCE,
          verifiee_par_consultant: false,
        }
      : c,
  );
  const sections = rapport.sections.map((s) =>
    idsCitations(s.paragraphes).includes(idCitation) ? { ...s, statut: "brouillon" } : s,
  );
  return { ...rapport, sections, citations: rangerCitations(sections, citations) };
}

// Valide toutes les sections d'un coup, seulement si aucune n'a de point à traiter.
export function validerRapport(rapport) {
  return rapport.sections.reduce((r, s) => changerStatut(r, s.id, "validee"), rapport);
}
