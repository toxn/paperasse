# Crédit Mutuel — import relevés (Paperasse)

Pas d’API bancaire type Qonto. Workflow **export CSV → import Paperasse → (optionnel) Dolibarr**.

## Configuration `company.json`

```json
"banks": [
  {
    "id": "credit-mutuel",
    "name": "Credit Mutuel",
    "account": "5121",
    "fec_account": "51211",
    "type": "import",
    "import_dir": "data/imports/credit-mutuel/",
    "dolibarr_account_ref": "CM"
  }
],
"qonto": { "enabled": false }
```

- `import_dir` : dossier des exports CSV (relatif à la racine du projet).
- `dolibarr_account_ref` : référence du compte dans Dolibarr (optionnel, pour doc / rapprochement manuel).

## Export depuis l’espace Crédit Mutuel

1. Connexion [creditmutuel.fr](https://www.creditmutuel.fr) → compte professionnel / asso.
2. Relevés ou opérations → **Télécharger** / **Exporter**.
3. Choisir **CSV** (ou Excel puis CSV UTF-8 séparateur `;`).
4. Colonnes attendues (noms flexibles) :
   - **Date** (jj/mm/aaaa)
   - **Libellé**
   - **Débit** et **Crédit**, ou **Montant** signé
5. Enregistrer sous `data/imports/credit-mutuel/releve-YYYY-MM.csv`.

Formats alternatifs : **CFONB 120** → import direct dans **Dolibarr** (Banques → CM → Importer), pas encore parsé par ce connecteur.

## Import Paperasse

```bash
cd /chemin/vers/projet   # racine avec company.json
node integrations/credit-mutuel/import.js
node integrations/credit-mutuel/import.js --file data/imports/credit-mutuel/releve-2025-04.csv
node integrations/credit-mutuel/import.js --start 2025-01-01 --end 2025-12-31
```

Sortie : `data/transactions/credit-mutuel.json` (format standard Paperasse, champ `source: "credit-mutuel"`).

## Dolibarr (LALIS et autres instances)

1. Module **Banque** activé.
2. Compte financier **CM** avec le bon IBAN.
3. Importer le **même CSV** (ou CFONB) dans Dolibarr pour le rapprochement factures ↔ mouvements.
4. Paperasse et Dolibarr restent **complémentaires** : pas de synchro automatique entre les deux.

## Dépannage

| Problème | Action |
|----------|--------|
| 0 mouvement parsé | Ouvrir le CSV : vérifier séparateur `;`, en-têtes Date / Libellé / Débit-Crédit |
| Doublons après ré-import | Supprimer ou fusionner `data/transactions/credit-mutuel.json` avant ré-import |
| Colonnes anglaises | Renommer ou ajouter une ligne d’en-tête française |

Fixture de test : `integrations/credit-mutuel/fixtures/releve-exemple.csv`
