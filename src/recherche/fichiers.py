"""Lecture et écriture de fichiers (JSONL, .env)."""

from __future__ import annotations

import json
import os
from collections.abc import Iterable
from pathlib import Path
from typing import Any

from recherche.schema import Source


def ecrire_jsonl(chemin: str | Path, lignes: Iterable[dict[str, Any] | Source]) -> int:
    chemin = Path(chemin)
    chemin.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with chemin.open("w", encoding="utf-8") as f:
        for ligne in lignes:
            d = ligne.to_dict() if isinstance(ligne, Source) else ligne
            f.write(json.dumps(d, ensure_ascii=False) + "\n")
            n += 1
    return n


def lire_jsonl(chemin: str | Path) -> list[dict[str, Any]]:
    with Path(chemin).open(encoding="utf-8") as f:
        return [json.loads(ligne) for ligne in f if ligne.strip()]


def lire_sources(chemin: str | Path) -> list[Source]:
    return [Source.from_dict(d) for d in lire_jsonl(chemin)]


def charger_env(chemin: Path = Path(".env")) -> None:
    """Lecture minimaliste d'un fichier .env (sans dépendance)."""
    if not chemin.exists():
        return
    for ligne in chemin.read_text(encoding="utf-8").splitlines():
        ligne = ligne.strip()
        if ligne and not ligne.startswith("#") and "=" in ligne:
            cle, val = ligne.split("=", 1)
            if val.strip():
                os.environ.setdefault(cle.strip(), val.strip().strip('"').strip("'"))
