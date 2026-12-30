"""Temps gagné et écart de qualité entre le rapport IA et le rapport manuel."""

from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from statistics import mean

from comparaison.fichiers import ErreurDonnees, lire

# Grille : docs/evaluation/grille.md
DIMENSIONS = {"Sourçage": ["S1", "S2"], "Structure": ["T1", "T2"], "Pertinence": ["P1", "P2", "P3"]}
PHASES = {
    "manuel": ["lecture", "recherche", "redaction", "relecture"],
    "ia": ["generation", "relecture"],
}
# Cibles : docs/vision-produit.md
GAIN_CIBLE = 0.5
ECART_CIBLE = -0.5
RELECTEURS_MIN = 3
DOSSIERS_MIN = 2


def _date(texte: str, ou: str) -> datetime:
    for format_ in ("%d/%m/%Y %H:%M", "%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M:%S"):
        try:
            return datetime.strptime(texte, format_)
        except ValueError:
            continue
    raise ErreurDonnees(f"{ou} : « {texte} » n'est pas une date du type 05/01/2027 14:30")


def calculer_temps(lignes: list[dict]) -> dict[str, dict[str, dict[str, float]]]:
    """Minutes par dossier, version et phase."""
    if not lignes:
        raise ErreurDonnees("temps.csv est vide : aucun temps n'a été relevé")
    minutes = defaultdict(lambda: {v: dict.fromkeys(p, 0.0) for v, p in PHASES.items()})
    personnes = defaultdict(set)
    for n, ligne in enumerate(lignes, 1):
        ou = f"temps.csv, saisie {n}"
        dossier, version, phase = ligne["dossier"], ligne["version"], ligne["phase"]
        if not dossier or phase not in PHASES.get(version, []):
            raise ErreurDonnees(f"{ou} : dossier, version ou phase inconnus")
        if not ligne["personne"]:
            raise ErreurDonnees(f"{ou} : personne manquante")
        duree = (_date(ligne["fin"], ou) - _date(ligne["debut"], ou)).total_seconds() / 60
        if duree <= 0:
            raise ErreurDonnees(f"{ou} : la fin n'est pas après le début")
        minutes[dossier][version][phase] += duree
        personnes[dossier, version].add(ligne["personne"].casefold())
    for dossier, versions in minutes.items():
        for version, phases in versions.items():
            vides = [p for p, m in phases.items() if m == 0]
            if vides:
                raise ErreurDonnees(
                    f"temps.csv, {dossier} ({version}) : phase sans temps : {', '.join(vides)}"
                )
        communes = personnes[dossier, "manuel"] & personnes[dossier, "ia"]
        if communes:
            raise ErreurDonnees(
                f"temps.csv, {dossier} : {', '.join(sorted(communes))} a travaillé sur les deux "
                "versions, le temps gagné serait faussé"
            )
    return dict(minutes)


def lire_cle(lignes: list[dict]) -> dict[str, tuple[str, str]]:
    cle = {ligne["code"]: (ligne["dossier"], ligne["version"]) for ligne in lignes}
    attendus = {(d, v) for d, _ in cle.values() for v in PHASES}
    if not cle or len(cle) != len(lignes) or sorted(cle.values()) != sorted(attendus):
        raise ErreurDonnees("cle.csv : il faut un code par version, et deux versions par dossier")
    return cle


def calculer_notes(lignes: list[dict], cle: dict) -> dict[str, dict[str, dict[str, dict]]]:
    """Notes par dossier, relecteur et version : une moyenne par dimension, puis la globale."""
    notes = defaultdict(lambda: defaultdict(dict))
    for ligne in lignes:
        ou = f"notes.csv, {ligne['relecteur'] or '?'} sur {ligne['code'] or '?'}"
        if not ligne["relecteur"] or ligne["code"] not in cle:
            raise ErreurDonnees(f"{ou} : relecteur ou code inconnu")
        dossier, version = cle[ligne["code"]]
        if version in notes[dossier][ligne["relecteur"]]:
            raise ErreurDonnees(f"{ou} : rapport noté deux fois")
        resultat = {}
        for dimension, criteres in DIMENSIONS.items():
            for critere in criteres:
                if ligne[critere] not in {"1", "2", "3", "4", "5"}:
                    raise ErreurDonnees(f"{ou} : {critere} doit être un entier de 1 à 5")
            resultat[dimension] = mean(int(ligne[c]) for c in criteres)
        resultat["Note globale"] = mean(resultat[d] for d in DIMENSIONS)
        notes[dossier][ligne["relecteur"]][version] = resultat
    absents = sorted({d for d, _ in cle.values()} - set(notes))
    if absents:
        raise ErreurDonnees(f"notes.csv : aucune note pour {', '.join(absents)}")
    for dossier, relecteurs in notes.items():
        for relecteur, versions in relecteurs.items():
            if len(versions) != 2:
                raise ErreurDonnees(
                    f"notes.csv : {relecteur} n'a noté qu'une des deux versions de {dossier}"
                )
    return {d: dict(r) for d, r in notes.items()}


def calculer_avis(lignes: list[dict], cle: dict) -> tuple[Counter, Counter]:
    """Versions préférées, et réponses à « lequel a été écrit avec l'IA ? »."""
    preferences, devinettes = Counter(), Counter()
    vus = set()
    for ligne in lignes:
        ou = f"avis.csv, {ligne['relecteur'] or '?'} sur {ligne['dossier'] or '?'}"
        if (ligne["relecteur"], ligne["dossier"]) in vus:
            raise ErreurDonnees(f"{ou} : avis donné deux fois")
        vus.add((ligne["relecteur"], ligne["dossier"]))
        for colonne, compteur in (("prefere", preferences), ("devine_ia", devinettes)):
            reponse = ligne[colonne]
            if reponse.casefold() == "aucun":
                compteur["aucun"] += 1
            elif reponse in cle and cle[reponse][0] == ligne["dossier"]:
                compteur[cle[reponse][1]] += 1
            else:
                raise ErreurDonnees(
                    f"{ou} : {colonne} doit être un code de ce dossier ou « aucun »"
                )
    return preferences, devinettes


def _nombre(valeur: float, signe: bool = False) -> str:
    # + 0.0 évite d'afficher « -0,00 »
    return f"{round(valeur, 2) + 0.0:{'+' if signe else ''}.2f}".replace(".", ",")


def _pourcent(valeur: float) -> str:
    return f"{valeur * 100:.0f} %"


def _duree(minutes: float) -> str:
    return f"{round(minutes) // 60} h {round(minutes) % 60:02d}"


def _verdict(atteinte: bool, provisoire: bool) -> str:
    return ("atteinte" if atteinte else "non atteinte") + (" (provisoire)" if provisoire else "")


def synthese(donnees: Path) -> str:
    """Résultats en Markdown, à reprendre dans reports/evaluation.md (T36)."""
    cle = lire_cle(lire(donnees, "cle.csv"))
    temps = calculer_temps(lire(donnees, "temps.csv"))
    notes = calculer_notes(lire(donnees, "notes.csv"), cle)
    preferences, devinettes = calculer_avis(lire(donnees, "avis.csv"), cle)
    if set(temps) != set(notes):
        raise ErreurDonnees("temps.csv et cle.csv ne portent pas sur les mêmes dossiers")

    dossiers = sorted(notes)
    relecteurs = {r for par_relecteur in notes.values() for r in par_relecteur}
    # Le minimum vaut pour chaque dossier, pas seulement au total
    provisoire = (
        len(dossiers) < DOSSIERS_MIN or min(len(notes[d]) for d in dossiers) < RELECTEURS_MIN
    )

    totaux = {v: sum(sum(temps[d][v].values()) for d in dossiers) for v in PHASES}
    gain = 1 - totaux["ia"] / totaux["manuel"]

    def moyenne(dossier: str, version: str, mesure: str) -> float:
        return mean(n[version][mesure] for n in notes[dossier].values())

    def ecart(dossier: str, mesure: str) -> float:
        return moyenne(dossier, "ia", mesure) - moyenne(dossier, "manuel", mesure)

    ecart_global = mean(ecart(d, "Note globale") for d in dossiers)

    lignes = [
        "# Rapport IA et rapport manuel : résultats",
        "",
        f"{len(dossiers)} dossier(s), {len(relecteurs)} relecteur(s). "
        "Fichier produit par `python -m comparaison calculer`.",
        "",
        "| Objectif | Cible | Mesure | Résultat |",
        "| --- | --- | --- | --- |",
        f"| Temps gagné | ≥ 50 % | {_pourcent(gain)} | "
        f"{_verdict(gain >= GAIN_CIBLE - 1e-9, provisoire)} |",
        f"| Écart de qualité (IA − manuel) | ≥ −0,50 point | {_nombre(ecart_global, True)} | "
        f"{_verdict(ecart_global >= ECART_CIBLE - 1e-9, provisoire)} |",
        "",
        "## Temps",
        "",
        "| Dossier | Manuel | IA, génération | IA, relecture | IA, total | Temps gagné |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for d in dossiers:
        manuel, ia = sum(temps[d]["manuel"].values()), temps[d]["ia"]
        total = sum(ia.values())
        lignes.append(
            f"| {d} | {_duree(manuel)} | {_duree(ia['generation'])} | {_duree(ia['relecture'])} | "
            f"{_duree(total)} | {_pourcent(1 - total / manuel)} |"
        )
    lignes += [
        "",
        "## Qualité",
        "",
        "Notes de 1 à 5, moyenne des relecteurs, puis étendue des écarts d'un relecteur à l'autre.",
        "",
        "| Dossier | Mesure | Manuel | IA | Écart | Étendue des écarts |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for d in dossiers:
        for mesure in [*DIMENSIONS, "Note globale"]:
            ecarts = [n["ia"][mesure] - n["manuel"][mesure] for n in notes[d].values()]
            lignes.append(
                f"| {d} | {mesure} | {_nombre(moyenne(d, 'manuel', mesure))} | "
                f"{_nombre(moyenne(d, 'ia', mesure))} | {_nombre(ecart(d, mesure), True)} | "
                f"{_nombre(min(ecarts), True)} à {_nombre(max(ecarts), True)} |"
            )
    lignes += [
        "",
        "## Avis des relecteurs",
        "",
        f"- Version préférée : IA {preferences['ia']}, manuel {preferences['manuel']}, "
        f"sans préférence {preferences['aucun']}.",
        f"- Version IA reconnue : {devinettes['ia']} fois sur {devinettes.total()} "
        f"(erreur {devinettes['manuel']}, ne sait pas {devinettes['aucun']}).",
        "",
        "## Limites",
        "",
        "- Avec si peu de dossiers, ces chiffres sont une indication, pas une preuve statistique.",
        "- Les deux versions n'ont pas été travaillées par la même personne : une partie de "
        "l'écart de temps peut venir de là.",
    ]
    if provisoire:
        lignes.append(
            f"- **Résultat provisoire** : il faut au moins {DOSSIERS_MIN} dossiers, notés chacun "
            f"par {RELECTEURS_MIN} relecteurs."
        )
    if devinettes["ia"] > devinettes.total() / 2:
        lignes.append(
            "- La version IA a été reconnue plus d'une fois sur deux : l'aveugle n'a pas "
            "bien fonctionné, les notes peuvent être biaisées."
        )
    return "\n".join(lignes) + "\n"
