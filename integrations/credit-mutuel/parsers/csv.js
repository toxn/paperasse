const { parseFrenchNumber, parseDate, periodFromTransactions } = require('../../lib/bank-statement');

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

const DATE_KEYS = ['date', 'date_operation', 'date_oper', 'date_comptable', 'date_val'];
const DEBIT_KEYS = ['debit', 'montant_debit', 'd_bit', 'debit_eur'];
const CREDIT_KEYS = ['credit', 'montant_credit', 'cr_dit', 'credit_eur'];
const LABEL_KEYS = ['libelle', 'libelle_operation', 'designation', 'intitule', 'libell', 'libelle_e'];

function pick(row, keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== '') return row[k];
  }
  return '';
}

function rowToMovement(row) {
  const date = parseDate(pick(row, DATE_KEYS));
  if (!date) return null;
  const label = pick(row, LABEL_KEYS) || 'Sans libelle';
  const debit = parseFrenchNumber(pick(row, DEBIT_KEYS));
  const credit = parseFrenchNumber(pick(row, CREDIT_KEYS));
  let amount = parseFrenchNumber(pick(row, ['montant', 'amount']));
  if (amount === null) {
    if (credit !== null && debit !== null) amount = credit - debit;
    else if (credit !== null) amount = credit;
    else if (debit !== null) amount = -Math.abs(debit);
    else return null;
  }
  const balance = parseFrenchNumber(pick(row, ['solde']));
  return { date, amount, label, balance };
}

function accountNumberFromFileName(fileName) {
  const m = String(fileName).match(/(\d{11})/);
  return m ? m[1] : null;
}

function parse(content, fileName) {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const warnings = [];
  if (lines.length < 2) {
    return { format: 'csv', accounts: [], warnings: ['fichier vide ou sans données'] };
  }

  const delimiter = detectDelimiter(lines[0]);
  const headers = parseCsvLine(lines[0], delimiter).map(normalizeHeader);
  if (headers.includes('d_bit') || headers.includes('cr_dit')) {
    warnings.push('encodage Latin-1 détecté (colonnes Débit/Crédit)');
  }

  const transactions = [];
  let lastBalance = null;
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });
    const mv = rowToMovement(row);
    if (mv) {
      if (mv.balance != null) lastBalance = mv.balance;
      transactions.push({ date: mv.date, amount: mv.amount, label: mv.label });
    }
  }

  const accountNumber = accountNumberFromFileName(fileName);
  const account = {
    accountNumber,
    accountType: accountNumber === '00020556203' ? 'epargne' : accountNumber ? 'courant' : null,
    label: null,
    balance: lastBalance,
    currency: 'EUR',
    transactionCount: transactions.length,
    period: periodFromTransactions(transactions),
    transactions,
  };

  return { format: 'csv', accounts: [account], warnings };
}

module.exports = { parse };
