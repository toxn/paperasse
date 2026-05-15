#!/usr/bin/env node
/**
 * Inventorie les exports CM déposés (tous formats) et indique quoi faire de chaque fichier.
 *
 * Usage:
 *   node integrations/credit-mutuel/inspect.js
 *   node integrations/credit-mutuel/inspect.js --dir data/imports/credit-mutuel
 */

const fs = require('fs');
const path = require('path');
const { analyzeFile, PARSERS } = require('./analyze');
const { detectFormat } = require('../lib/detect-format');

const DOLIBARR_HINTS = {
  csv: 'oui (CSV)',
  ofx: 'souvent (OFX standard)',
  qif: 'parfois (QIF Quicken)',
  cmi: 'oui (CyberMut CM)',
  cfonb: 'oui (CFONB 120)',
};

const PAPERASSE_HINTS = {
  csv: 'import.js (CM)',
  ofx: 'analyze (OFX)',
  qif: 'analyze (QIF)',
  cmi: 'analyze (CMI CM)',
};

const IBAN_COURANT = 'FR7610278073360002055620143';
const NUM_EPARGNE = '00020556203';

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const ent of entries) {
    const p = path.join(dir, ent.name);
    if (ent.name.startsWith('.') || ent.name === 'README.txt') continue;
    if (ent.isDirectory()) walk(p, acc);
    else if (ent.isFile()) acc.push(p);
  }
  return acc;
}

function guessAccountFromPath(filePath, sample) {
  const text = sample + filePath.toLowerCase();
  if (text.includes(IBAN_COURANT.toLowerCase()) || text.includes('00020556201')) {
    return 'courant (CM)';
  }
  if (text.includes(NUM_EPARGNE) || /epargne|cmep|livret/i.test(text)) {
    return 'epargne (CMEP)';
  }
  return 'compte à identifier';
}

function accountLabel(analysis, fallback) {
  if (!analysis?.supported || !analysis.accounts?.length) return fallback;
  if (analysis.accounts.length === 1) {
    const a = analysis.accounts[0];
    const num = a.accountNumber || '?';
    const type = a.accountType === 'epargne' ? 'CMEP' : 'CM';
    return `${type} ${num}`;
  }
  return `${analysis.accounts.length} comptes`;
}

function main() {
  const args = process.argv.slice(2);
  let root = path.join(process.cwd(), 'data/imports/credit-mutuel');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dir' && args[i + 1]) root = path.resolve(args[++i]);
  }

  const formats = Object.keys(PARSERS).join(', ');
  const files = walk(root);
  if (!files.length) {
    console.log(`Aucun fichier sous ${root}`);
    console.log('Déposez les exports CM dans inbox/, puis organize-inbox.sh');
    process.exit(1);
  }

  console.log(`=== Exports Crédit Mutuel (${files.length} fichiers) ===`);
  console.log(`Parseurs : ${formats} (génériques integrations/parsers/ + CM credit-mutuel/parsers/)\n`);
  console.log(
    'Fichier'.padEnd(42),
    'Compte'.padEnd(22),
    'Mvts'.padEnd(6),
    'Paperasse'.padEnd(12),
    'Dolibarr'
  );
  console.log('-'.repeat(95));

  for (const f of files.sort()) {
    if (!fs.statSync(f).isFile()) continue;
    const rel = path.relative(root, f);
    const fmt = detectFormat(f);
    const analysis = fmt && PARSERS[fmt] ? analyzeFile(f) : null;
    let sample = '';
    try {
      sample = fs.readFileSync(f).slice(0, 4000).toString('latin1');
    } catch {
      sample = '';
    }
    const fallbackAccount = guessAccountFromPath(f, sample);
    const account = accountLabel(analysis, fallbackAccount);
    const mvts =
      analysis?.accounts?.reduce((n, a) => n + (a.transactionCount || 0), 0) ?? '—';
    const paperasse = fmt ? PAPERASSE_HINTS[fmt] || '?' : '?';
    const dolibarr = fmt ? DOLIBARR_HINTS[fmt] || '?' : '?';

    console.log(
      rel.padEnd(42).slice(0, 42),
      account.padEnd(22),
      String(mvts).padEnd(6),
      String(paperasse).padEnd(12),
      dolibarr
    );

    if (analysis?.supported) {
      for (const acc of analysis.accounts) {
        const p = acc.period;
        const period = p ? `${p.start} → ${p.end}` : '—';
        console.log(
          `  → ${acc.accountNumber || '?'} : ${acc.transactionCount} mvts (${period})` +
            (acc.balance != null ? ` solde ${acc.balance}` : '')
        );
      }
      for (const w of analysis.warnings || []) console.log(`  ⚠ ${w}`);
    } else if (fmt === 'cfonb') {
      console.log('  → Import natif Dolibarr (non parsé Paperasse)');
    } else if (['.xls', '.xlsx'].includes(path.extname(f).toLowerCase())) {
      console.log('  → Convertir en CSV UTF-8 ; pour Paperasse');
    } else if (!fmt || !PARSERS[fmt]) {
      console.log(`  → Pas de parseur (formats : ${formats})`);
    }
  }

  console.log('\n=== Suite ===');
  console.log('CSV → npm run import:credit-mutuel');
  console.log('Analyse détaillée → node integrations/credit-mutuel/analyze.js --dir …');
  console.log('Classer → bash integrations/credit-mutuel/organize-inbox.sh');
}

main();
