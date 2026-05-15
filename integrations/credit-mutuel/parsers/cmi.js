const { parseDate, parseFrenchNumber, periodFromTransactions } = require('../../lib/bank-statement');

function parseCmiDate(raw) {
  return parseDate(raw) || null;
}

function parse(content, fileName) {
  const warnings = [];
  if (!/CyberMUT/i.test(content)) warnings.push('format CyberMut/CMI non reconnu');

  const accounts = [];
  let current = null;
  let inTx = false;
  let tx = null;

  const flushTx = () => {
    if (current && tx?.date != null && tx.amount != null) {
      current.transactions.push({
        date: tx.date,
        amount: tx.amount,
        label: tx.label || 'Sans libelle',
        reference: tx.reference || null,
      });
    }
    tx = null;
    inTx = false;
  };

  const flushAccount = () => {
    flushTx();
    if (current) {
      current.transactionCount = current.transactions.length;
      current.period = periodFromTransactions(current.transactions);
      accounts.push(current);
    }
    current = null;
  };

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('[')) {
      flushAccount();
      const section = line.slice(1).replace(/\]$/, '');
      current = {
        accountNumber: null,
        accountType: /depot|epargne|livret/i.test(section) ? 'epargne' : 'courant',
        section,
        label: null,
        balance: null,
        currency: 'EUR',
        transactions: [],
      };
      continue;
    }

    if (line === ']') {
      flushAccount();
      continue;
    }

    if (!current) continue;

    if (line.startsWith('C') && /^C\d{11}/.test(line)) {
      current.accountNumber = line.slice(1, 12);
      continue;
    }
    if (line.startsWith('LC/') || (line.startsWith('L') && line[1] !== 'C' && !line.startsWith('LV'))) {
      if (line.startsWith('L')) current.label = line.slice(1).trim();
      continue;
    }
    if (line.startsWith('I')) {
      current.balance = parseFrenchNumber(line.slice(1));
      continue;
    }
    if (line === '$EUR' || line.startsWith('$')) {
      current.currency = line.slice(1) || 'EUR';
      continue;
    }
    if (line === '|') {
      flushTx();
      inTx = true;
      tx = { date: null, amount: null, label: null, reference: null };
      continue;
    }

    if (!inTx || !tx) continue;

    const tag = line[0];
    const val = line.slice(1).trim();
    if (tag === 'D') tx.date = parseCmiDate(val);
    else if (tag === 'M') tx.amount = parseFrenchNumber(val);
    else if (tag === 'L') tx.label = (tx.label ? `${tx.label} ` : '') + val;
    else if (tag === 'F') tx.reference = val;
    else if (tag === 'C' && !/^C\d{11}/.test(line)) {
      tx.label = (tx.label ? `${tx.label} ` : '') + val;
    }
  }
  flushAccount();

  return { format: 'cmi', fileName, accounts, warnings };
}

module.exports = { parse };
