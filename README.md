# Référentiel de compétences numériques : prototype

Une page web en 3 écrans :
1. **Accueil** : message de bienvenue, prénom et nom (obligatoires), liste des thématiques.
2. **Compétences** : pour chaque compétence, on clique **Maîtrisé**, **À apprendre** ou **?**. Le **?** ouvre une bulle pour écrire une question ou une remarque.
3. **Résultats** : le bilan, les formations conseillées et la fiche PDF à télécharger.

## Comment ça marche

```
                  chaque nuit (robot GitHub)
  Grist  ─────────────────────────────────────▶  data.json  ──▶  page web
  (privé)                                                          │
     ▲                                                             │ à chaque clic
     └───────────────  facteur (Cloudflare)  ◀─────────────────────┘
          écrit la réponse dans la table Reponses
```

- **Lire** le référentiel : chaque nuit, le **robot** recopie les colonnes utiles de Grist dans `data.json`. La page lit ce fichier.
- **Écrire** les réponses : à chaque clic, la page envoie la réponse au **facteur**. Le facteur garde la clé Grist cachée et ajoute ou met à jour **une** ligne dans la table **Reponses**.
- La clé Grist n'apparaît **jamais** dans la page ni dans le code.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | La page web (les 3 écrans et la fiche PDF) |
| `config.js` | L'adresse du facteur (à remplir à l'étape C) |
| `data.json` | La copie du référentiel, refaite chaque nuit par le robot |
| `scripts/export_grist.py` | Le robot : il lit Grist et écrit `data.json` |
| `.github/workflows/maj-donnees.yml` | Le réveil du robot, chaque nuit |
| `facteur/worker.js` | Le facteur, à copier dans Cloudflare |
| `grist/Referentiel.csv`, `grist/Accueil.csv` | Déjà importés dans votre Grist |
| `grist/Reponses.csv` | Les colonnes de la nouvelle table Reponses |

---

## Mise en place, dans l'ordre

### A. Grist : la table Reponses

1. Dans votre document Grist, faites **Ajouter → Ajouter des données → Importer depuis un fichier** et choisissez `grist/Reponses.csv`. Une table vide **Reponses** apparaît, avec 7 colonnes.
   *Si Grist refuse un fichier sans ligne : faites « Ajouter → Ajouter une table vide », renommez-la `Reponses` et créez les 7 colonnes à la main avec ces noms exacts : Personne, Prenom, Nom, Ligne, Reponse, Remarque, Modifie_le.*
2. Réglez le **type** de quatre colonnes (clic sur l'en-tête, puis « Options de colonne ») :
   - **Ligne** : type **Référence**, table **Referentiel**, afficher la colonne **Competence**.
   - **Reponse** : type **Choix**, avec les choix `Maîtrisé`, `À apprendre`, `Question`.
   - **Modifie_le** : type **Date et heure**.
   - **Personne**, **Prenom**, **Nom** et **Remarque** restent en **Texte**.
3. Ajoutez 3 colonnes **formules** (clic sur « + », puis tapez la formule avec le signe `=`) :
   - `Thematique` : `$Ligne.Thematique`
   - `Chapitre` : `$Ligne.Chapitre`
   - `Competence` : `$Ligne.Competence`
4. Corrigez le texte de bienvenue dans la table **Accueil** : il disait que rien n'est envoyé, ce qui n'est plus vrai. Par exemple : « Vos réponses sont enregistrées pour l'équipe formation, afin d'adapter les formations proposées. »

**La page Synthèse :**
1. **Ajouter → Ajouter une page → Tableau**, table **Reponses**, cliquez sur l'icône **Σ** (résumé) et groupez par **Competence**.
2. Ajoutez 3 colonnes formules dans ce tableau résumé :
   - `Maitrise` : `len([r for r in $group if r.Reponse == "Maîtrisé"])`
   - `A_apprendre` : `len([r for r in $group if r.Reponse == "À apprendre"])`
   - `Questions` : `len([r for r in $group if r.Reponse == "Question"])`
3. Ajoutez en dessous un widget **Tableau** de la table **Reponses**, **lié** au résumé (« Sélectionner par »). En cliquant sur une compétence, vous voyez qui a répondu quoi, avec les questions.

**Les droits du facteur :**
- *Version simple (prototype)* : le facteur utilise **votre** clé API. C'est rapide, mais cette clé ouvre tous vos documents Grist.
- *Version recommandée* : créez un **deuxième compte Grist** (une autre adresse mail), invitez-le comme **Éditeur** sur ce document, et créez sa clé API. Ensuite, dans **Permissions avancées**, ajoutez pour ce compte (condition `user.Email == "adresse-du-facteur"`) :
  - tables **Referentiel** et **Accueil** : tout refuser (lecture, ajout, modification, suppression) ;
  - table **Reponses** : refuser la **suppression**.

### B. GitHub : la page et le robot

1. Créez un dépôt, par exemple `referentiel-competences`, et déposez-y **tous** les fichiers de ce dossier, y compris le dossier caché `.github`.
2. Allez dans **Settings → Secrets and variables → Actions** et créez 3 secrets :
   - `GRIST_SERVER` : `https://grist.numerique.gouv.fr`
   - `GRIST_DOC_ID` : `dsiAQckKtEUd`
   - `GRIST_API_KEY` : une clé API qui peut **lire** la table Referentiel (votre clé convient ; **pas** celle du facteur, qui ne peut pas lire Referentiel).
3. Allez dans **Actions → Copie nocturne du Grist → Run workflow**. Si tout est vert, `data.json` a été mis à jour depuis Grist.
4. Allez dans **Settings → Pages**, choisissez « Deploy from a branch », branche `main`, dossier `/ (root)`, puis enregistrez. Notez l'adresse de la page, par exemple `https://votre-compte.github.io/referentiel-competences/`.

> Sur un compte GitHub gratuit, la page n'est publiable que si le dépôt est **public**. Il ne contient ni clé ni données de réponses, seulement le référentiel.

### C. Cloudflare : le facteur

1. Créez un compte gratuit sur **dash.cloudflare.com**.
2. Allez dans **Workers & Pages → Create → Create Worker**, nommez-le `facteur-referentiel`, puis cliquez sur **Deploy**.
3. Cliquez sur **Edit code**, remplacez tout le code par le contenu de `facteur/worker.js`, puis cliquez sur **Deploy**.
4. Allez dans **Settings → Variables and Secrets** et ajoutez :
   - `GRIST_SERVER` (texte) : `https://grist.numerique.gouv.fr`
   - `GRIST_DOC_ID` (texte) : `dsiAQckKtEUd`
   - `ORIGINE` (texte) : `https://votre-compte.github.io` (l'adresse de la page **sans** le chemin)
   - `GRIST_API_KEY` (**Secret**) : la clé du facteur
5. Notez l'adresse du facteur, par exemple `https://facteur-referentiel.votre-compte.workers.dev`.

### D. Brancher la page sur le facteur

1. Dans GitHub, ouvrez `config.js`, cliquez sur le crayon et remplacez `facteur: ""` par `facteur: "https://facteur-referentiel.votre-compte.workers.dev"`. Enregistrez avec **Commit changes**.
2. Attendez une minute, puis ouvrez la page. En bas, le message doit dire « Vos réponses sont enregistrées pour l'équipe formation ».
3. Faites un test : saisissez un nom, cochez 2 ou 3 compétences, et posez une question. Sous chaque compétence, « **Enregistré** » doit apparaître. Dans Grist, les lignes arrivent dans la table **Reponses**.

Si « En attente d'envoi… » reste affiché, regardez dans Cloudflare : **Workers → facteur-referentiel → Logs**. Les causes les plus fréquentes sont une `ORIGINE` mal écrite, une mauvaise clé ou un mauvais identifiant de colonne.

## Au quotidien

- Une modification du référentiel dans Grist apparaît sur la page **le lendemain**. Pour la voir tout de suite : **Actions → Run workflow**.
- Pour une nouvelle thématique, ajoutez ses lignes dans Referentiel. Sa carte apparaît sur l'accueil, à la place de « Bientôt disponible ».
- Les réponses arrivent **en direct** dans Reponses. Si quelqu'un change d'avis, sa ligne est mise à jour, pas recopiée.
- Une même personne est reconnue par son prénom et son nom, sans tenir compte des accents ni des majuscules. Deux homonymes seront donc mélangés.
- Si le réseau coupe, les réponses restent dans le navigateur, marquées « En attente d'envoi », et repartent toutes seules.

## Tester sans rien brancher

Avec `facteur: ""` dans `config.js`, la page fonctionne en **mode test** : rien n'est envoyé, et les réponses restent dans le navigateur.
Pour l'ouvrir sur votre ordinateur, lancez `python -m http.server` dans le dossier, puis ouvrez http://localhost:8000. Un double-clic sur `index.html` ne marche pas.
