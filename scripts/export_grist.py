"""
Robot de copie : lit le Grist (privé) et écrit data.json (public).

Il ne recopie QUE les colonnes listées dans COLONNES. Tout le reste du Grist
n'est jamais copié.

Variables d'environnement (rangées dans les « secrets » GitHub) :
  GRIST_SERVER   ex. https://grist.numerique.gouv.fr
  GRIST_DOC_ID   identifiant du document Grist
  GRIST_API_KEY  clé API (idéalement d'un compte en lecture seule)
Facultatives :
  GRIST_TABLE          nom de la table du référentiel (défaut : Referentiel)
  GRIST_TABLE_ACCUEIL  nom de la table du texte d'accueil (défaut : Accueil)

Sans ces variables, le script fabrique data.json à partir des CSV du dossier
grist/ (pratique pour tester sans Grist).
"""
import csv
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, "data.json")

# Colonnes Grist (identifiants) -> nom dans data.json. Rien d'autre n'est copié.
COLONNES = {
    "Thematique": "thematique",
    "Chapitre": "chapitre",
    "Competence": "competence",
    "Lien_formation": "lien",
}
COLONNES_ACCUEIL = {"Titre": "titre", "Texte": "texte"}


def lire_grist(serveur, doc, cle, table):
    base = f"{serveur.rstrip('/')}/api/docs/{doc}/tables/{table}/records"
    entetes = {"Authorization": f"Bearer {cle}"}
    # On garde l'ordre des lignes tel qu'affiché dans Grist (manualSort).
    for url in (base + "?sort=manualSort", base):
        try:
            req = urllib.request.Request(url, headers=entetes)
            with urllib.request.urlopen(req, timeout=60) as rep:
                donnees = json.load(rep)
            break
        except urllib.error.HTTPError as e:
            if url == base:
                raise
            print(f"Tri manualSort refusé ({e.code}), lecture sans tri.")
    return [dict(r["fields"], _id=r["id"]) for r in donnees.get("records", [])]


def lire_csv(nom):
    chemin = os.path.join(RACINE, "grist", nom)
    with open(chemin, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def filtrer(lignes, colonnes):
    propres = []
    for n, ligne in enumerate(lignes, 1):
        # identifiant stable : l'id de la ligne Grist (ou le n° de ligne du CSV)
        item = {"id": ligne.get("_id", n)}
        for src, dst in colonnes.items():
            val = ligne.get(src)
            item[dst] = "" if val is None else str(val).strip()
        propres.append(item)
    return propres


def main():
    serveur = os.environ.get("GRIST_SERVER")
    doc = os.environ.get("GRIST_DOC_ID")
    cle = os.environ.get("GRIST_API_KEY")
    table = os.environ.get("GRIST_TABLE", "Referentiel")
    table_accueil = os.environ.get("GRIST_TABLE_ACCUEIL", "Accueil")

    if serveur and doc and cle:
        print("Lecture du Grist…")
        brut = lire_grist(serveur, doc, cle, table)
        try:
            brut_accueil = lire_grist(serveur, doc, cle, table_accueil)
        except Exception as e:  # table Accueil absente : on continue
            print(f"Table {table_accueil} non lue ({e}), texte par défaut.")
            brut_accueil = []
    elif os.environ.get("GITHUB_ACTIONS"):
        sys.exit("Secrets GRIST_SERVER / GRIST_DOC_ID / GRIST_API_KEY manquants dans GitHub.")
    else:
        print("Pas de secrets Grist : lecture des CSV du dossier grist/.")
        brut = lire_csv("Referentiel.csv")
        brut_accueil = lire_csv("Accueil.csv")

    lignes = [l for l in filtrer(brut, COLONNES) if l["thematique"] and l["competence"]]
    accueil = filtrer(brut_accueil, COLONNES_ACCUEIL)
    accueil = {k: v for k, v in accueil[0].items() if k != "id"} if accueil else {"titre": "Référentiel de compétences", "texte": ""}

    data = {
        "mis_a_jour": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "accueil": accueil,
        "lignes": lignes,
    }
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f"{len(lignes)} lignes écrites dans data.json")
    if not lignes:
        sys.exit("Aucune ligne : vérifier le nom de la table et des colonnes.")


if __name__ == "__main__":
    main()
