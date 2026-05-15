# Crédit Mutuel — import relevés (Paperasse)

Connecteur **import CSV** pour les comptes Crédit Mutuel sans API bancaire (contrairement à [Qonto](integrations.md)).

**Fichiers** : `import.js` · `inspect.js` · `analyze.js` · `organize-inbox.sh` · `parsers/csv.js` · `lib/transaction.js`

---

## Vue d'ensemble

```
Espace client CM  ──exports (souvent ×2 comptes)──►  inbox/
        │                                              │
        ├─ organize-inbox.sh ─► courant/  epargne/
        │
        ├─ CSV ──► import.js ──► data/transactions/*.json  (Paperasse)
        └─ CFONB/OFX ──► Dolibarr (Banque CM / CMEP)
```

- **Paperasse** : normalise les mouvements en JSON (même format que Qonto/Stripe).
- **Dolibarr** : import **du même export** (CSV ou CFONB) pour le rapprochement — **pas de synchro auto**.
- **Pas d'API** : export manuel à chaque période.

---

## Configuration `company.json`

```json
"banks": [
  {
    "id": "credit-mutuel",
    "name": "Credit Mutuel",
    "account": "5121",
    "type": "import",
    "import_dir": "data/imports/credit-mutuel/courant/",
    "dolibarr_ref": "CM",
    "iban": "FR7610278073360002055620143",
    "account_number": "00020556201"
  },
  {
    "id": "credit-mutuel-epargne",
    "name": "Credit Mutuel Epargne",
    "account": "5122",
    "type": "import",
    "import_dir": "data/imports/credit-mutuel/epargne/",
    "dolibarr_ref": "CMEP",
    "account_number": "00020556203"
  }
],
"qonto": { "enabled": false }
```

| Champ | Rôle |
|-------|------|
| `id` | ex. `credit-mutuel`, `credit-mutuel-epargne` |
| `type` | `"import"` |
| `import_dir` | Sous-dossier `courant/` ou `epargne/` |
| `dolibarr_ref` | `CM` ou `CMEP` dans Dolibarr |

Le script lit `company.json` : `cwd/company.json` en priorité (projet LALIS, etc.).

---

## Export depuis l'espace Crédit Mutuel

1. Connexion [creditmutuel.fr](https://www.creditmutuel.fr).
2. **Télécharger les opérations** — souvent **deux fichiers par format** (courant + épargne).
3. Tous les formats proposés (options par défaut) pour le premier test.
4. Copier dans `data/imports/credit-mutuel/inbox/`.

```bash
bash integrations/credit-mutuel/organize-inbox.sh
npm run inspect:credit-mutuel    # inventaire + comptage par format
npm run analyze:credit-mutuel -- --dir data/imports/credit-mutuel
```

### Deux comptes (CM + CMEP)

| Dolibarr | N° compte | Dossier | JSON Paperasse |
|----------|-----------|---------|----------------|
| **CM** | 00020556201 | `.../courant/` | `credit-mutuel.json` |
| **CMEP** | 00020556203 | `.../epargne/` | `credit-mutuel-epargne.json` |

### Quel format pour quel outil ?

| Format | Paperasse | Dolibarr |
|--------|-----------|----------|
| **CSV** | **Oui** (`credit-mutuel/parsers/csv.js`) | Oui |
| **CFONB** (`.cfonb`, `.sta`) | Non | **Recommandé** |
| **OFX** | `integrations/parsers/ofx.js` — [Open Financial Exchange](https://www.ofx.net/) (Quicken, Money, banques) | Souvent |
| **QIF** | `integrations/parsers/qif.js` — Quicken Interchange Format (Intuit) | Parfois |
| **CMI** | `credit-mutuel/parsers/cmi.js` — export CyberMut **Crédit Mutuel** | Oui |
| **PDF** | Archive `releves_archive/` | Non |
| **XLS/XLSX** | Convertir → CSV UTF-8 `;` | Non |
| **ZIP** | Décompresser puis classer | — |

---

## Format CSV attendu

- Encodage **UTF-8** · séparateur **`;`** ou `,` · dates `jj/mm/aaaa` · montants `89,50`.

Colonnes reconnues : **Date**, **Libellé**, **Débit** / **Crédit** (ou **Montant** signé).

Voir fixture : `integrations/credit-mutuel/fixtures/releve-exemple.csv`

---

## Import Paperasse

```bash
npm run inspect:credit-mutuel    # inventaire tous formats
npm run import:credit-mutuel      # tous les comptes CM dans company.json

node integrations/credit-mutuel/import.js --account credit-mutuel
node integrations/credit-mutuel/import.js --account credit-mutuel-epargne
```

**Sortie** : `data/transactions/credit-mutuel.json` et `credit-mutuel-epargne.json`.

---

## Dolibarr

- **CM** : importer CSV ou CFONB sur le compte courant.
- **CMEP** : importer sur le compte épargne (fichier séparé).
- Paperasse + Dolibarr : **deux imports manuels** du même export si besoin.

---

## Dépannage

| Symptôme | Action |
|----------|--------|
| Fichiers non vus | Les mettre dans `inbox/` puis `organize-inbox.sh` |
| 0 mouvement CSV | `inspect.js` → vérifier en-têtes ; `iconv` si encodage |
| Deux comptes mélangés | Séparer `courant/` et `epargne/` |
| CFONB seulement | Normal pour Dolibarr ; exporter aussi un CSV pour Paperasse |

---

## Voir aussi

- [integrations.md](integrations.md)
- [cloture-workflow.md](cloture-workflow.md)
