"""Lecture des données d'entraînement et de test.

Les formats sont ceux proposés dans T08 (``docs/contrats-donnees.md``) : remplacer Multi-XScience
par les dossiers du projet (T07 à T09) revient à changer de dossier de données.

- ``sources.jsonl`` : ``source_id``, ``title``, ``abstract``...
- ``annotations.csv`` : ``dossier_id``, ``source_id``, ``label``, ``split``...
- ``projets.jsonl`` : ``dossier_id``, ``langue``, ``texte`` (résumé et verrous, sortie de T13)
"""

from __future__ import annotations

import csv
import json
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

SPLITS = ("train", "validation", "test")


@dataclass
class Jeu:
    """Sources, projets et bonnes sources par dossier, pour chaque partie du jeu."""

    sources: dict[str, dict[str, Any]]
    projets: dict[str, str]
    bonnes: dict[str, dict[str, set[str]]] = field(default_factory=dict)
    exclues: dict[str, set[str]] = field(default_factory=dict)

    def dossiers(self, split: str) -> list[str]:
        return sorted(self.bonnes[split])


def lire_jsonl(chemin: Path) -> Iterator[dict[str, Any]]:
    with chemin.open(encoding="utf-8") as f:
        for ligne in f:
            if ligne.strip():
                yield json.loads(ligne)


def ecrire_jsonl(chemin: Path, lignes: Iterable[dict[str, Any]]) -> None:
    chemin.parent.mkdir(parents=True, exist_ok=True)
    with chemin.open("w", encoding="utf-8") as f:
        for ligne in lignes:
            f.write(json.dumps(ligne, ensure_ascii=False) + "\n")


def texte_source(source: dict[str, Any]) -> str:
    """Texte lu par les modèles : titre puis résumé, l'un des deux peut manquer."""
    return ". ".join(p for p in (source.get("title"), source.get("abstract")) if p)


def charger(dossier: Path, projets: str = "projets.jsonl") -> Jeu:
    """Charge un jeu et vérifie que le découpage se fait bien par dossier."""
    sources = {s["source_id"]: s for s in lire_jsonl(dossier / "sources.jsonl")}
    lignes_projets = list(lire_jsonl(dossier / projets))
    textes = {p["dossier_id"]: p["texte"] for p in lignes_projets}
    exclues = {p["dossier_id"]: set(p.get("sources_exclues", [])) for p in lignes_projets}
    bonnes: dict[str, dict[str, set[str]]] = {s: {} for s in SPLITS}
    split_de: dict[str, str] = {}
    with (dossier / "annotations.csv").open(encoding="utf-8", newline="") as f:
        for ligne in csv.DictReader(f):
            d, split = ligne["dossier_id"], ligne["split"]
            if split not in SPLITS:
                raise ValueError(f"{d} : partie inconnue « {split} »")
            if split_de.setdefault(d, split) != split:
                raise ValueError(f"Fuite de données : {d} est dans {split_de[d]} et dans {split}")
            if ligne["label"] == "1" and ligne["source_id"] in sources:
                bonnes[split].setdefault(d, set()).add(ligne["source_id"])
    return Jeu(sources, textes, bonnes, exclues)
