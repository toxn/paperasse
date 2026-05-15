/**
 * Connecteur Crédit Mutuel (import relevés)
 *
 * Pas d'API bancaire : export CSV depuis l'espace client CM,
 * dépôt dans data/imports/credit-mutuel/ (ou import_dir du compte dans company.json).
 *
 * Usage :
 *   node integrations/credit-mutuel/import.js
 *   node integrations/credit-mutuel/import.js --file data/imports/credit-mutuel/releve-2025-01.csv
 *   node integrations/credit-mutuel/import.js --start 2025-01-01 --end 2025-12-31
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PAPERASSE_ROOT = path.join(__dirname, '../..');

function findCompanyPath() {
  const candidates = [
    process.env.PAPERASSE_COMPANY_JSON,
    path.join(process.cwd(), 'company.json'),
    path.join(PAPERASSE_ROOT, 'company.json'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return path.resolve(p);
  }
  return null;
}

function projectRoot(companyPath) {
  return companyPath ? path.dirname(companyPath) : process.cwd();
}

function loadCompany() {
  const p = findCompanyPath();
  if (!p) return { data: null, path: null, root: process.cwd() };
  return {
    data: JSON.parse(fs.readFileSync(p, 'utf-8')),
    path: p,
    root: projectRoot(p),
  };
}

function getCreditMutuelBank(company) {
  if (!company?.banks?.length) return null;
  return (
    company.banks.find((b) => b.id === 'credit-mutuel') ||
    company.banks.find((b) => /mutuel/i.test(b.name || '')) ||
    company.banks.find((b) => b.type === 'import' && /mutuel/i.test(b.id || ''))
  );
}

function resolveImportDir(company, projectRootDir, override) {
  if (override) {
    return path.isAbsolute(override) ? override : path.join(projectRootDir, override);
  }
  const bank = getCreditMutuelBank(company);
  const dir = bank?.import_dir || 'data/imports/credit-mutuel/';
  return path.isAbsolute(dir) ? dir : path.join(projectRootDir, dir);
}

function detectDelimiter(headerLine) {
  const semi = (headerLine.match(/;/g) || []).length;
  const comma = (headerLine.match(/,/g) || []).length;
  return semi >= comma ? ';' : ',';
}

function parseCsvLine(line, delimiter) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && c === delimiter) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeHeader(h) {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const DATE_KEYS = ['date', 'date_operation', 'date_oper', 'date_comptable', 'date_de_comptabilisation', 'date_val'];
const LABEL_KEYS = ['libelle', 'libelle_operation', 'libelle_complet', 'designation', 'intitule'];
const DEBIT_KEYS = ['debit', 'montant_debit'];
const CREDIT_KEYS = ['credit', 'montant_credit'];
const AMOUNT_KEYS = ['montant', 'amount', 'montant_eur'];

function pick(row, keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== '') return row[k];
  }
  return '';
}

function parseFrenchNumber(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const s = String(raw).replace(/\s/g, '').replace(/\u00a0/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmy) {
    const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

function rowToTransaction(row, meta) {
  const dateRaw = pick(row, DATE_KEYS);
  const date = parseDate(dateRaw);
  if (!date) return null;

  const label = pick(row, LABEL_KEYS) || 'Sans libelle';
  const debit = parseFrenchNumber(pick(row, DEBIT_KEYS));
  const credit = parseFrenchNumber(pick(row, CREDIT_KEYS));
  let amount = parseFrenchNumber(pick(row, AMOUNT_KEYS));

  if (amount === null) {
    if (credit !== null && debit !== null) amount = credit - debit;
    else if (credit !== null) amount = credit;
    else if (debit !== null) amount = -Math.abs(debit);
    else return null;
  }

  const idSeed = `${date}|${amount}|${label}|${meta.file}`;
  const id = `cm-${crypto.createHash('sha1').update(idSeed).digest('hex').slice(0, 12)}`;

  return {
    id,
    source: 'credit-mutuel',
    date: `${date}T12:00:00Z`,
    amount,
    currency: 'EUR',
    label,
    reference: pick(row, ['reference', 'ref', 'numero_operation', 'n_operation']) || null,
    counterparty: label,
    our_category: null,
    status: 'completed',
    bank_id: meta.bankId || 'credit-mutuel',
    import_file: meta.file,
    raw: row,
  };
}

function parseCsvContent(content, fileName) {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(lines[0]);
  const headers = parseCsvLine(lines[0], delimiter).map(normalizeHeader);
  const meta = { file: fileName, bankId: 'credit-mutuel' };
  const txs = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    if (cols.length < 2) continue;
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });
    const tx = rowToTransaction(row, meta);
    if (tx) txs.push(tx);
  }
  return txs;
}

function filterByDate(transactions, start, end) {
  if (!start && !end) return transactions;
  return transactions.filter((t) => {
    const d = t.date.slice(0, 10);
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  });
}

function listCsvFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(csv|txt)$/i.test(f))
    .map((f) => path.join(dir, f));
}

function main() {
  const args = process.argv.slice(2);
  let fileArg = null;
  let importDir = null;
  let start = null;
  let end = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--file' && args[i + 1]) {
      fileArg = args[++i];
    } else if (args[i] === '--dir' && args[i + 1]) {
      importDir = args[++i];
    } else if (args[i] === '--start' && args[i + 1]) {
      start = args[++i];
    } else if (args[i] === '--end' && args[i + 1]) {
      end = args[++i];
    }
  }

  const loaded = loadCompany();
  const company = loaded.data;
  const projectRootDir = loaded.root || process.cwd();
  const bank = getCreditMutuelBank(company);
  if (!bank && !fileArg && !importDir) {
    console.log(
      'Aucun compte credit-mutuel dans company.json. Ajoutez banks[].id = "credit-mutuel" type "import".'
    );
    process.exit(1);
  }

  const dir = resolveImportDir(company, projectRootDir, importDir);
  const files = fileArg ? [path.resolve(fileArg)] : listCsvFiles(dir);

  if (!files.length) {
    console.log(`Aucun fichier CSV dans ${dir}`);
    console.log('Exportez un relevé depuis le CM et nommez-le releve-YYYY-MM.csv');
    process.exit(1);
  }

  let all = [];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf-8');
    const txs = parseCsvContent(content, path.basename(file));
    console.log(`${path.basename(file)} : ${txs.length} mouvements`);
    all = all.concat(txs);
  }

  all = filterByDate(all, start, end);
  all.sort((a, b) => a.date.localeCompare(b.date));

  const outDir = path.join(projectRootDir, 'data/transactions');
  fs.mkdirSync(outDir, { recursive: true });
  const slug = bank?.id || 'credit-mutuel';
  const outFile = path.join(outDir, `${slug}.json`);
  fs.writeFileSync(outFile, JSON.stringify(all, null, 2));
  console.log(`\n${all.length} transactions → ${outFile}`);
}

module.exports = {
  parseCsvContent,
  rowToTransaction,
  resolveImportDir,
};

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error('Erreur :', err.message);
    process.exit(1);
  }
}
