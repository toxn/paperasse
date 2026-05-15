# Parseurs de relevés bancaires (formats standards)

Analyseurs **génériques**, réutilisables par tout connecteur (`credit-mutuel`, imports manuels, etc.).

| Fichier | Format | Origine / norme |
|---------|--------|-----------------|
| `ofx.js` | **OFX** | [Open Financial Exchange](https://www.ofx.net/) — Quicken, Money, banques |
| `qif.js` | **QIF** | Quicken Interchange Format (Intuit) — ancien standard Quicken |

Formats **spécifiques** à un établissement ou connecteur :

| Emplacement | Format |
|-------------|--------|
| `integrations/credit-mutuel/parsers/csv.js` | CSV export espace CM (Latin-1, `;`) |
| `integrations/credit-mutuel/parsers/cmi.js` | CMI CyberMut (Crédit Mutuel) |

Chargement : `integrations/credit-mutuel/analyze.js` fusionne `integrations/parsers/` puis `credit-mutuel/parsers/`.

Tests : `npm run test:parser-ofx`, `npm run test:parser-qif`.
