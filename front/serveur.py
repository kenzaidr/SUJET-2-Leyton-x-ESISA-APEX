"""Sert l'interface en local : uv run python front/serveur.py

« python -m http.server » ne suffit pas partout : sous Windows, il peut annoncer les fichiers .js
comme du texte simple, et le navigateur refuse alors de les exécuter.
"""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 5173


class Fichiers(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # toujours la dernière version du code
        super().end_headers()


if __name__ == "__main__":
    dossier = Path(__file__).parent
    serveur = ThreadingHTTPServer(("127.0.0.1", PORT), partial(Fichiers, directory=dossier))
    print(f"SourCIR : http://localhost:{PORT} (Ctrl+C pour arrêter)")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass
