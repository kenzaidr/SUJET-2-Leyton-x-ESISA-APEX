// Tests des règles du mode consultant. À lancer avec : node --test front/tests/rapport.test.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  bilanSection,
  changerSource,
  changerStatut,
  etatCitation,
  modifierSection,
  phrasesCitees,
  problemeTexte,
  validerRapport,
  verifierCitation,
} from "../js/rapport.js";

const RAPPORT = JSON.parse(readFileSync(new URL("../donnees/rapport.json", import.meta.url)));
const { sources: SOURCES } = JSON.parse(
  readFileSync(new URL("../donnees/sources.json", import.meta.url)),
);
const ETAT = "etat-de-l-art";
const section = (rapport, id = ETAT) => rapport.sections.find((s) => s.id === id);
const citation = (rapport, id) => rapport.citations.find((c) => c.id === id);

// Copie les paragraphes en remplaçant un morceau de texte.
function corriger(rapport, avant, apres, id = ETAT) {
  const paragraphes = structuredClone(section(rapport, id).paragraphes);
  const f = paragraphes.flat().find((x) => x.texte?.includes(avant));
  f.texte = f.texte.replace(avant, apres);
  return paragraphes;
}

test("feu : rouge s'il reste une citation non soutenue, gris sans citation", () => {
  assert.equal(bilanSection(RAPPORT, section(RAPPORT)).feu, "rouge");
  assert.equal(bilanSection(RAPPORT, section(RAPPORT, "contexte")).feu, "gris");
});

test("feu : orange, puis vert quand le consultant a tout vérifié", () => {
  const orange = verifierCitation(RAPPORT, "c6", true);
  assert.equal(bilanSection(orange, section(orange)).feu, "orange");
  const vert = ["c5", "c8"].reduce((r, id) => verifierCitation(r, id, true), orange);
  assert.equal(bilanSection(vert, section(vert)).feu, "vert");
  assert.equal(citation(vert, "c6").statut, "non_soutenue", "l'avis automatique reste tracé");
});

test("la phrase citée s'arrête aux points, pas aux nombres", () => {
  const phrases = phrasesCitees([
    [{ texte: "Avant. Le taux est de 1.5 % ici " }, { citation: "x" }, { texte: ". Après." }],
  ]);
  assert.equal(phrases.get("x"), "Le taux est de 1.5 % ici.");
});

test("modifier une phrase remet sa citation à vérifier, et seulement elle", () => {
  const depart = verifierCitation(RAPPORT, "c6", true);
  const nouveau = modifierSection(depart, ETAT, corriger(depart, "sans perte de", "avec une perte de"));
  assert.equal(etatCitation(citation(nouveau, "c6")), "a_verifier");
  assert.match(citation(nouveau, "c6").phrase, /^Des classifieurs .* avec une perte de précision\.$/);
  assert.deepEqual(citation(nouveau, "c1"), citation(RAPPORT, "c1"));
  assert.deepEqual(citation(nouveau, "c5"), citation(RAPPORT, "c5"));
});

test("retirer une citation renumérote les suivantes", () => {
  const paragraphes = section(RAPPORT).paragraphes.map((p) =>
    p.filter((f) => !["c3", "c4"].includes(f.citation)),
  );
  const nouveau = modifierSection(RAPPORT, ETAT, paragraphes);
  assert.deepEqual(nouveau.citations.map((c) => [c.id, c.numero]), [
    ["c1", 1],
    ["c2", 1],
    ["c5", 2],
    ["c6", 3],
    ["c7", 4],
    ["c8", 5],
  ]);
});

test("une section modifiée repasse en brouillon, une section inchangée non", () => {
  const validee = changerStatut(RAPPORT, "contexte", "validee");
  const { paragraphes } = section(validee, "contexte");
  assert.equal(modifierSection(validee, "contexte", structuredClone(paragraphes)), validee);
  const modifie = modifierSection(validee, "contexte", corriger(validee, "autonome", "économe", "contexte"));
  assert.equal(section(modifie, "contexte").statut, "brouillon");
});

test("on ne valide pas une section avec un point à traiter", () => {
  assert.throws(() => changerStatut(RAPPORT, ETAT, "validee"));
  assert.throws(() => changerStatut(RAPPORT, "partenariats", "validee"));
});

test("retirer son accord remet la section validée en brouillon", () => {
  const verifie = ["c5", "c6", "c8"].reduce((r, id) => verifierCitation(r, id, true), RAPPORT);
  const validee = changerStatut(verifie, ETAT, "validee");
  assert.equal(section(verifierCitation(validee, "c5", false)).statut, "brouillon");
});

test("un texte vide ou un numéro tapé à la main est refusé", () => {
  assert.match(problemeTexte([]), /vide/);
  assert.match(problemeTexte([[{ texte: "Prouvé [7]." }]]), /\[7\]/);
  assert.equal(problemeTexte(section(RAPPORT).paragraphes), null);
});

test("changer de source remet la citation à vérifier et renumérote", () => {
  const source = SOURCES.find((s) => !RAPPORT.citations.some((c) => c.source_id === s.source_id));
  const nouveau = changerSource(RAPPORT, "c6", source);
  assert.equal(citation(nouveau, "c6").source_id, source.source_id);
  assert.equal(citation(nouveau, "c6").passage, source.passages[0]);
  assert.equal(etatCitation(citation(nouveau, "c6")), "a_verifier");
  assert.deepEqual(nouveau.citations.map((c) => c.numero), [1, 1, 2, 2, 3, 4, 5, 6]);
  // Reprendre une source déjà citée réutilise son numéro.
  const premiere = SOURCES.find((s) => s.source_id === citation(RAPPORT, "c1").source_id);
  assert.equal(citation(changerSource(RAPPORT, "c6", premiere), "c6").numero, 1);
});

test("on valide le rapport entier seulement si tout est traité", () => {
  assert.throws(() => validerRapport(RAPPORT));
  let pret = ["c5", "c6", "c8"].reduce((r, id) => verifierCitation(r, id, true), RAPPORT);
  for (const { id, paragraphes } of RAPPORT.sections) {
    pret = modifierSection(pret, id, paragraphes.map((p) => p.filter((f) => !f.a_completer)));
  }
  assert.ok(validerRapport(pret).sections.every((s) => s.statut === "validee"));
});
