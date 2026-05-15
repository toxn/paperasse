# Pousser les modifs Paperasse (Crédit Mutuel)

Clone de travail : ce dossier (`contrib/paperasse`).

Branches (depuis `feat/integration-credit-mutuel`) :

| Branche | Contenu |
|---------|---------|
| `feat/integration-credit-mutuel` | CM : import CSV, `analyze.js`, parseur `credit-mutuel/parsers/csv.js` |
| `feat/parser-ofx` | + `integrations/parsers/ofx.js` (OFX — standard Quicken/Money) |
| `feat/parser-qif` | + `integrations/parsers/qif.js` (QIF — Quicken Interchange Format) |
| `feat/credit-mutuel-cmi` | + `credit-mutuel/parsers/cmi.js` (CyberMut, spécifique CM) |

Upstream : https://github.com/romainsimon/paperasse

## 1. Fork sur GitHub

**Lien direct** : https://github.com/romainsimon/paperasse/fork

- Compte cible : **toxn** (ou celui que tu utilises pour GitHub)
- Laisser « Copy the `master` branch only » coché par défaut
- Créer le fork → URL attendue : `https://github.com/toxn/paperasse`

**CLI** (après `gh auth login`) :

```bash
gh auth login -h github.com
gh repo fork romainsimon/paperasse --clone=false
```

## 2. Remote fork

```bash
cd /home/dla/Documents/lalis/contrib/paperasse
git remote remove fork 2>/dev/null
git remote add fork https://github.com/toxn/paperasse.git
# ou SSH :
# git remote add fork git@github.com:toxn/paperasse.git
```

## 3. Push et PR

```bash
git push -u fork feat/integration-credit-mutuel
gh pr create --repo romainsimon/paperasse --title "feat: import relevés Crédit Mutuel (CSV)" --body "$(cat <<'EOF'
## Summary
- Connecteur import CSV Crédit Mutuel (pas d'API bancaire)
- Sortie `data/transactions/credit-mutuel.json`
- Doc et `npm run import:credit-mutuel`

## Test plan
- [ ] `npm run test:credit-mutuel` (fixture)
- [ ] Import d'un export CSV réel depuis l'espace CM

EOF
)"
```

## Copie vers le clone perso (optionnel)

Le dépôt d'origine reste aussi dans `~/Documents/perso/paperasse` :

```bash
rsync -a --exclude node_modules /home/dla/Documents/lalis/contrib/paperasse/ ~/Documents/perso/paperasse/
```
