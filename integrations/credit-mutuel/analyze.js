#!/usr/bin/env node
/**
 * Analyse les exports déposés (CSV CM, OFX, QIF, CMI, …).
 *
 * Parseurs génériques : integrations/parsers/ (OFX, QIF, …)
 * Parseurs CM : integrations/credit-mutuel/parsers/ (csv, cmi)
 *
 * Usage:
 *   node integrations/credit-mutuel/analyze.js <fichier>
 *   node integrations/credit-mutuel/analyze.js --dir data/imports/credit-mutuel
 */

const fs = require('fs');
const path = require('path');
const { detectFormat } = require('../lib/detect-format');

const PARSER_DIRS = [
  path.join(__dirname, '../parsers'),
  path.join(__dirname, 'parsers'),
];

function loadParsersFrom(dir) {
  const parsers = {};
  if (!fs.existsSync(dir)) return parsers;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.js')) continue;
    const fmt = path.basename(file, '.js');
    parsers[fmt] = () => require(path.join(dir, file));
  }
  return parsers;
}

function loadParsers() {
  const merged = {};
  for (const dir of PARSER_DIRS) {
    Object.assign(merged, loadParsersFrom(dir));
  }
  return merged;
}

const PARSERS = loadParsers();

function readFileContent(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b) {
    return { error: 'fichier binaire (XLSX/ZIP) — convertir en CSV' };
  }
  const asUtf8 = buf.toString('utf-8');
  if (asUtf8.includes('\uFFFD') && buf.some((b) => b >= 0x80)) {
    return { content: buf.toString('latin1') };
  }
  return { content: asUtf8 };
}

function analyzeFile(filePath) {
  const format = detectFormat(filePath);
  if (!format || !PARSERS[format]) {
    return { file: path.basename(filePath), format, supported: false };
  }
  const loaded = readFileContent(filePath);
  if (loaded.error) {
    return { file: path.basename(filePath), format, supported: false, error: loaded.error };
  }
  const parser = PARSERS[format]();
  const result = parser.parse(loaded.content, path.basename(filePath));
  return { ...result, file: path.basename(filePath), path: filePath, supported: true };
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.name.startsWith('.') || ent.name === 'README.txt') continue;
    if (ent.isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}

function printReport(result) {
  if (!result.supported) {
    console.log(`${result.file}: format ${result.format || '?'} — pas de parseur`);
    if (result.error) console.log(`  → ${result.error}`);
    return;
  }
  console.log(`\n=== ${result.file} (${result.format.toUpperCase()}) ===`);
  if (result.warnings?.length) {
    for (const w of result.warnings) console.log(`  ⚠ ${w}`);
  }
  for (const acc of result.accounts || []) {
    const p = acc.period;
    const period = p ? `${p.start} → ${p.end}` : '—';
    console.log(
      `  Compte ${acc.accountNumber || '?'}` +
        (acc.accountType ? ` (${acc.accountType})` : '') +
        ` — ${acc.transactionCount} mvts — ${period}` +
        (acc.balance != null ? ` — solde ${acc.balance} ${acc.currency || 'EUR'}` : '')
    );
    if (acc.label) console.log(`    ${acc.label}`);
  }
  const total = (result.accounts || []).reduce((n, a) => n + (a.transactionCount || 0), 0);
  console.log(`  Total : ${total} mouvement(s) sur ${(result.accounts || []).length} compte(s)`);
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.log('Usage: node integrations/credit-mutuel/analyze.js <fichier|dossier>');
    process.exit(1);
  }

  let paths = [];
  if (args[0] === '--dir' && args[1]) {
    paths = walk(path.resolve(args[1]));
  } else {
    paths = args.map((a) => path.resolve(a));
  }

  const results = paths.map(analyzeFile).filter((r) => r.format);
  if (!results.length) {
    console.log('Aucun fichier analysable.');
    process.exit(1);
  }
  for (const r of results) printReport(r);
}

module.exports = { analyzeFile, PARSERS, loadParsers };

if (require.main === module) main();
