"""Reproduction du corpus : relance toute la collecte depuis la liste des
articles d'origine de T07.

    python scripts/construire_corpus.py data/dossiers/articles_origine.csv

Équivalent à ``collecte construire --articles <csv>``. Grâce au cache (.cache/api),
une deuxième exécution ne refait aucun appel réseau.
"""

import sys

from recherche.cli import main

if __name__ == "__main__":
    csv_articles = sys.argv[1] if len(sys.argv) > 1 else "data/dossiers/articles_origine.csv"
    sys.exit(main(["-v", "construire", "--articles", csv_articles, *sys.argv[2:]]))
