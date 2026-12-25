"""Ligne de commande ``collecte``.

Exemples :
  collecte chercher "battery state of health estimation" -n 20 -o resultats.jsonl
  collecte candidats --dossier D001 --origine W2741809807 --negatifs 50
  collecte construire --articles data/dossiers/articles_origine.csv
  collecte valider data/corpus/sources.jsonl
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import sys
from pathlib import Path

from recherche.candidats import WORKSPACE_DEFAUT, chercher_partout, construire_candidats
from recherche.connecteurs import CONNECTEURS, Config, OpenAlex, SemanticScholar
from recherche.fichiers import charger_env, ecrire_jsonl, lire_jsonl
from recherche.schema import Source, valider

log = logging.getLogger("collecte")


def _config(args: argparse.Namespace) -> Config:
    return Config(cache_dir=None if args.sans_cache else Path(args.cache))


def cmd_chercher(args: argparse.Namespace) -> int:
    sources = chercher_partout(
        args.requete, n_par_source=args.n, sources=args.sources.split(","), config=_config(args)
    )
    if args.sortie:
        n = ecrire_jsonl(args.sortie, sources)
        print(f"{n} sources uniques écrites dans {args.sortie}")
    else:
        for s in sources:
            print(
                f"{s.source_id:<28} {s.year or '----'}  {'+'.join(s.origines):<28} {s.title[:90]}"
            )
        print(f"\n{len(sources)} sources uniques", file=sys.stderr)
    return 0


def _traiter_dossier(
    dossier_id: str,
    origine: str,
    args: argparse.Namespace,
    oa: OpenAlex,
    s2: SemanticScholar | None,
    workspace_id: str,
):
    res = construire_candidats(
        dossier_id, origine, oa, n_negatifs=args.negatifs, s2=s2, workspace_id=workspace_id
    )
    sortie = Path(args.dossier_sortie) / "candidats" / f"{dossier_id}.jsonl"
    ecrire_jsonl(sortie, res.lignes)
    log.info("%s : %s", dossier_id, json.dumps(res.stats, ensure_ascii=False))
    return res


def _fusionner_corpus(chemin: Path, nouvelles: list[Source]) -> int:
    """Ajoute au corpus existant, une ligne par source_id (la plus récente gagne)."""
    corpus: dict[str, dict] = {}
    if chemin.exists():
        corpus = {d["source_id"]: d for d in lire_jsonl(chemin)}
    for s in nouvelles:
        corpus[s.source_id] = s.to_dict()
    return ecrire_jsonl(chemin, corpus.values())


def _clients(args: argparse.Namespace) -> tuple[OpenAlex, SemanticScholar | None]:
    config = _config(args)
    if not config.openalex_api_key:
        log.warning("OPENALEX_API_KEY absente : quota très réduit, 200 résultats au plus par liste")
    return OpenAlex(config), (None if args.sans_s2 else SemanticScholar(config))


def cmd_candidats(args: argparse.Namespace) -> int:
    oa, s2 = _clients(args)
    res = _traiter_dossier(args.dossier, args.origine, args, oa, s2, args.workspace)
    n = _fusionner_corpus(Path(args.dossier_sortie) / "sources.jsonl", res.sources)
    print(json.dumps(res.stats, ensure_ascii=False, indent=2))
    print(f"Corpus : {n} sources dans {Path(args.dossier_sortie) / 'sources.jsonl'}")
    return 0


def cmd_construire(args: argparse.Namespace) -> int:
    oa, s2 = _clients(args)
    with open(args.articles, encoding="utf-8") as f:
        articles = list(csv.DictReader(f))
    toutes: list[Source] = []
    rapport = []
    for a in articles:
        try:
            # Colonne workspace_id absente ou vide (ancien CSV) : valeur de --workspace.
            workspace_id = (a.get("workspace_id") or "").strip() or args.workspace
            res = _traiter_dossier(
                a["dossier_id"], a["article_origine_id"], args, oa, s2, workspace_id
            )
        except Exception as e:  # noqa: BLE001 - on continue sur les autres dossiers
            log.error("%s : %s", a.get("dossier_id"), e)
            rapport.append(
                {
                    "workspace_id": (a.get("workspace_id") or "").strip() or args.workspace,
                    "dossier_id": a.get("dossier_id"),
                    "erreur": str(e),
                }
            )
            continue
        toutes.extend(res.sources)
        rapport.append(res.stats)
    sortie = Path(args.dossier_sortie)
    n = _fusionner_corpus(sortie / "sources.jsonl", toutes)
    (sortie / "rapport_collecte.json").write_text(
        json.dumps(rapport, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    ok = sum(1 for r in rapport if "erreur" not in r)
    print(f"{ok}/{len(articles)} dossiers traités, {n} sources dans {sortie / 'sources.jsonl'}")
    print(f"Rapport : {sortie / 'rapport_collecte.json'}")
    return 0 if ok == len(articles) else 1


def cmd_valider(args: argparse.Namespace) -> int:
    lignes = lire_jsonl(args.fichier)
    nb_erreurs = 0
    vus: set[str] = set()
    for i, d in enumerate(lignes, 1):
        erreurs = valider(d)
        if d.get("source_id") in vus:
            erreurs.append(f"source_id en double : {d['source_id']}")
        vus.add(d.get("source_id"))
        for e in erreurs:
            print(f"ligne {i} : {e}")
        nb_erreurs += len(erreurs)
    sans_resume = sum(1 for d in lignes if not d.get("abstract"))
    print(f"{len(lignes)} lignes, {nb_erreurs} erreur(s), {sans_resume} sans résumé")
    return 1 if nb_erreurs else 0


def construire_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="collecte", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    p.add_argument("--cache", default=".cache/api", help="dossier du cache des réponses d'API")
    p.add_argument("--sans-cache", action="store_true")
    p.add_argument("-v", "--verbose", action="store_true")
    sp = p.add_subparsers(dest="commande", required=True)

    c = sp.add_parser("chercher", help="recherche plein texte sur plusieurs sources, dédoublonnée")
    c.add_argument("requete")
    c.add_argument("-n", type=int, default=25, help="résultats par source")
    c.add_argument("--sources", default=",".join(CONNECTEURS))
    c.add_argument("-o", "--sortie")
    c.set_defaults(func=cmd_chercher)

    for nom, aide, func in (
        ("candidats", "candidats d'un dossier à partir de son article d'origine", cmd_candidats),
        (
            "construire",
            "tous les dossiers d'un articles_origine.csv (reproduction)",
            cmd_construire,
        ),
    ):
        c = sp.add_parser(nom, help=aide)
        if nom == "candidats":
            c.add_argument("--dossier", required=True, help="ex. D001")
            c.add_argument("--origine", required=True, help="identifiant OpenAlex W... ou DOI")
        else:
            c.add_argument(
                "--articles",
                required=True,
                help="CSV avec les colonnes workspace_id,dossier_id,article_origine_id",
            )
        c.add_argument(
            "--workspace",
            default=WORKSPACE_DEFAUT,
            help=f"espace de travail (défaut : {WORKSPACE_DEFAUT})"
            + (" ; la colonne workspace_id du CSV est prioritaire" if nom == "construire" else ""),
        )
        c.add_argument("--negatifs", type=int, default=50)
        c.add_argument("--sans-s2", action="store_true", help="ne pas compléter les résumés")
        c.add_argument("--dossier-sortie", default="data/corpus")
        c.set_defaults(func=func)

    c = sp.add_parser("valider", help="vérifie un sources.jsonl contre le contrat")
    c.add_argument("fichier")
    c.set_defaults(func=cmd_valider)
    return p


def main(argv: list[str] | None = None) -> int:
    charger_env()
    args = construire_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.INFO if args.verbose else logging.WARNING,
        format="%(levelname)s %(name)s : %(message)s",
    )
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
