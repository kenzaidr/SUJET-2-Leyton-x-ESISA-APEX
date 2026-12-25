"""Client HTTP commun : cache disque, quota (délai minimal entre appels), reprises.

Le cache sert aussi d'enregistrement des réponses : relancer une collecte avec le même
cache ne refait aucun appel réseau, ce qui la rend reproductible.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests

log = logging.getLogger(__name__)

CODES_A_REESSAYER = {429, 500, 502, 503, 504}
PARAMS_SECRETS = {"api_key", "mailto"}


class ErreurAPI(RuntimeError):
    pass


class ClientHTTP:
    def __init__(
        self,
        nom: str,
        intervalle_min: float = 0.0,
        cache_dir: str | Path | None = None,
        headers: dict[str, str] | None = None,
        max_essais: int = 5,
        timeout: float = 30.0,
        session: Any | None = None,
        dormir: Callable[[float], None] = time.sleep,
        horloge: Callable[[], float] = time.monotonic,
    ) -> None:
        self.nom = nom
        self.intervalle_min = intervalle_min
        self.cache_dir = Path(cache_dir) / nom if cache_dir else None
        self.max_essais = max_essais
        self.timeout = timeout
        self.session = session or requests.Session()
        self.session.headers.update(headers or {})
        self._dormir = dormir
        self._horloge = horloge
        self._dernier_appel: float | None = None
        self.nb_appels_reseau = 0

    # -- cache ---------------------------------------------------------------
    def _cle(self, methode: str, url: str, params: dict | None, corps: Any) -> str:
        p = {k: v for k, v in (params or {}).items() if k not in PARAMS_SECRETS}
        brut = json.dumps([methode, url, sorted(p.items()), corps], sort_keys=True, default=str)
        return hashlib.sha256(brut.encode()).hexdigest()

    def _lire_cache(self, cle: str) -> Any | None:
        if not self.cache_dir:
            return None
        f = self.cache_dir / cle[:2] / f"{cle}.json"
        if f.exists():
            return json.loads(f.read_text(encoding="utf-8"))["reponse"]
        return None

    def _ecrire_cache(self, cle: str, url: str, params: dict | None, reponse: Any) -> None:
        if not self.cache_dir:
            return
        f = self.cache_dir / cle[:2] / f"{cle}.json"
        f.parent.mkdir(parents=True, exist_ok=True)
        p = {k: v for k, v in (params or {}).items() if k not in PARAMS_SECRETS}
        f.write_text(
            json.dumps({"url": url, "params": p, "reponse": reponse}, ensure_ascii=False),
            encoding="utf-8",
        )

    # -- réseau --------------------------------------------------------------
    def _attendre_quota(self) -> None:
        if self._dernier_appel is not None and self.intervalle_min > 0:
            ecoule = self._horloge() - self._dernier_appel
            if ecoule < self.intervalle_min:
                self._dormir(self.intervalle_min - ecoule)
        self._dernier_appel = self._horloge()

    def requete(
        self,
        methode: str,
        url: str,
        params: dict | None = None,
        corps: Any = None,
        format: str = "json",
    ) -> Any | None:
        """Renvoie le JSON (ou le texte si ``format="texte"``), ``None`` si 404."""
        cle = self._cle(methode, url, params, corps)
        en_cache = self._lire_cache(cle)
        if en_cache is not None:
            return en_cache

        for essai in range(1, self.max_essais + 1):
            self._attendre_quota()
            self.nb_appels_reseau += 1
            try:
                r = self.session.request(
                    methode, url, params=params, json=corps, timeout=self.timeout
                )
            except (requests.ConnectionError, requests.Timeout) as e:
                attente = min(2**essai, 60)
                log.warning("%s : %s, nouvel essai dans %ss", self.nom, e, attente)
                self._dormir(attente)
                continue
            if r.status_code == 404:
                return None
            if r.status_code in CODES_A_REESSAYER:
                attente = _retry_after(r) or min(2**essai, 60)
                log.warning("%s : HTTP %s, nouvel essai dans %ss", self.nom, r.status_code, attente)
                self._dormir(attente)
                continue
            if r.status_code >= 400:
                raise ErreurAPI(f"{self.nom} : HTTP {r.status_code} sur {url} : {r.text[:300]}")
            reponse = r.json() if format == "json" else r.text
            self._ecrire_cache(cle, url, params, reponse)
            return reponse
        raise ErreurAPI(f"{self.nom} : échec après {self.max_essais} essais sur {url}")

    def get(self, url: str, params: dict | None = None, format: str = "json") -> Any | None:
        return self.requete("GET", url, params=params, format=format)

    def post(self, url: str, params: dict | None = None, corps: Any = None) -> Any | None:
        return self.requete("POST", url, params=params, corps=corps)


def _retry_after(r: Any) -> float | None:
    valeur = r.headers.get("Retry-After") if getattr(r, "headers", None) else None
    try:
        return float(valeur) if valeur else None
    except ValueError:
        return None
