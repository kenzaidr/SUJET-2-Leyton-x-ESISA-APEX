"""Connecteur brevets : Open Patent Services (OPS) de l'Office européen des brevets.

Doc : https://www.epo.org/en/searching-for-patents/data/web-services/ops . Il faut un compte
gratuit : ``EPO_OPS_KEY`` et ``EPO_OPS_SECRET`` donnent un jeton valable environ 20 minutes.
Usage raisonnable : environ 10 recherches par minute et 4 Go par semaine.
"""

from __future__ import annotations

import re
import time
import xml.etree.ElementTree as ET
from collections.abc import Callable

import requests

from recherche.connecteurs.base import Config, Connecteur
from recherche.http import ClientHTTP, ErreurAPI
from recherche.normalisation import mots_utiles, nettoyer_texte
from recherche.schema import Source

URL_JETON = "https://ops.epo.org/3.2/auth/accesstoken"
BASE = "https://ops.epo.org/3.2/rest-services/published-data"
NS = {"x": "http://www.epo.org/exchange"}
PAR_PAGE_MAX = 100
TOTAL_MAX = 2000  # OPS ne donne pas de résultats au-delà
MOTS_MAX = 10  # au-delà, une requête en ET ne trouve plus rien
DUREE_JETON = 15 * 60  # on renouvelle avant l'expiration


def demander_jeton(cle: str, secret: str) -> str:
    """Échange la clé et le secret contre un jeton. N'est jamais mis en cache sur disque."""
    r = requests.post(
        URL_JETON, data={"grant_type": "client_credentials"}, auth=(cle, secret), timeout=30
    )
    if r.status_code != 200:
        raise ErreurAPI(f"epo : jeton refusé (HTTP {r.status_code}), vérifier EPO_OPS_KEY/SECRET")
    return r.json()["access_token"]


def _dans_la_meilleure_langue(elements: list[ET.Element]) -> ET.Element | None:
    """Anglais si possible, sinon français, sinon la première langue disponible."""
    preference = {"en": 0, "fr": 1}
    return min(elements, key=lambda e: preference.get(e.get("lang"), 2), default=None)


def _noms(doc: ET.Element, role: str) -> list[str]:
    """Noms des inventeurs ou des déposants. OPS les donne en deux formats : on en garde un."""
    noms: dict[str, list[str]] = {}
    for e in doc.iterfind(f".//x:{role}", NS):
        nom = nettoyer_texte(e.findtext(f"x:{role}-name/x:name", None, NS))
        if nom:
            noms.setdefault(e.get("data-format") or "", []).append(nom.rstrip(","))
    return noms.get("original") or noms.get("epodoc") or next(iter(noms.values()), [])


def parse_document(doc: ET.Element) -> Source | None:
    numero = "".join(doc.get(a) or "" for a in ("country", "doc-number", "kind"))
    titre = _dans_la_meilleure_langue(doc.findall(".//x:invention-title", NS))
    texte_titre = nettoyer_texte("".join(titre.itertext())) if titre is not None else None
    if not doc.get("doc-number") or not texte_titre:
        return None
    resume = _dans_la_meilleure_langue(doc.findall("x:abstract", NS))
    date = doc.findtext(".//x:publication-reference/x:document-id/x:date", "", NS)
    ids = {"brevet": numero}
    if doc.get("family-id"):
        ids["famille_brevet"] = doc.get("family-id")
    return Source(
        origine="epo",
        title=texte_titre,
        abstract=nettoyer_texte(" ".join(resume.itertext())) if resume is not None else None,
        authors=_noms(doc, "inventor"),
        year=int(date[:4]) if re.match(r"\d{4}", date) else None,
        venue=", ".join(_noms(doc, "applicant")) or None,
        type="brevet",
        url=f"https://worldwide.espacenet.com/patent/search?q=pn%3D{numero}",
        langue=titre.get("lang"),
        ids=ids,
    )


def extraire_documents(xml: str) -> list[ET.Element]:
    return ET.fromstring(xml).findall(".//x:exchange-document", NS)


def construire_requete(query: str) -> str:
    """« santé de la batterie » -> chaque mot doit être dans le titre ou le résumé."""
    return " and ".join(f"(ti={m} or ab={m})" for m in mots_utiles(query)[:MOTS_MAX])


class Epo(Connecteur):
    nom = "epo"
    intervalle_defaut = 6.0

    def __init__(
        self,
        config: Config | None = None,
        http: ClientHTTP | None = None,
        obtenir_jeton: Callable[[str, str], str] = demander_jeton,
        horloge: Callable[[], float] = time.monotonic,
    ) -> None:
        super().__init__(config, http)
        self._obtenir_jeton = obtenir_jeton
        self._horloge = horloge
        self._jeton_obtenu_a: float | None = None

    def _authentifier(self) -> None:
        cle, secret = self.config.epo_ops_key, self.config.epo_ops_secret
        if not cle or not secret:
            raise ErreurAPI("epo : EPO_OPS_KEY et EPO_OPS_SECRET sont nécessaires (compte gratuit)")
        maintenant = self._horloge()
        if self._jeton_obtenu_a is None or maintenant - self._jeton_obtenu_a > DUREE_JETON:
            jeton = self._obtenir_jeton(cle, secret)
            self.http.session.headers["Authorization"] = f"Bearer {jeton}"
            self._jeton_obtenu_a = maintenant

    def search(self, query: str, n: int = 25) -> list[Source]:
        requete = construire_requete(query)
        if not requete:
            return []
        sources: list[Source] = []
        for debut in range(1, min(n, TOTAL_MAX) + 1, PAR_PAGE_MAX):
            self._authentifier()
            fin = min(debut + PAR_PAGE_MAX - 1, n, TOTAL_MAX)
            xml = self.http.get(
                f"{BASE}/search/abstract,biblio",
                {"q": requete, "Range": f"{debut}-{fin}"},
                format="texte",
            )
            if not xml:  # 404 : aucun résultat
                break
            documents = extraire_documents(xml)
            sources.extend(s for s in map(parse_document, documents) if s)
            if len(documents) < fin - debut + 1:
                break
        return sources

    def get_work(self, identifiant: str) -> Source | None:
        """Un brevet par son numéro de publication, par exemple ``EP1000000A1``."""
        numero = identifiant.strip().removeprefix("brevet:")
        m = re.fullmatch(r"([A-Z]{2})(\w+?)([A-Z]\d?)", numero)
        if not m:
            raise ValueError(f"Numéro de brevet invalide : {identifiant!r}")
        self._authentifier()
        xml = self.http.get(
            f"{BASE}/publication/docdb/{'.'.join(m.groups())}/abstract,biblio", format="texte"
        )
        documents = extraire_documents(xml) if xml else []
        return parse_document(documents[0]) if documents else None
