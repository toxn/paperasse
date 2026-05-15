/**
 * QIF — Quicken Interchange Format (Intuit).
 * Export historique Quicken ; encore proposé par certaines banques.
 */
const { parseQifDate, periodFromTransactions } = require('../lib/bank-statement');

function accountNumberFromFileName(fileName) {
  const m = String(fileName).match(/(\d{6,})/);
  return m ? m[1] : null;
}

function parse(content, fileName) {
  const warnings = [];
  if (!/^!Type:/im.test(content)) warnings.push('en-tête !Type: absent');

  let accountLabel = null;
  const headerMatch = content.match(/^!Account:([^\r\n]+)/im);
  if (headerMatch) accountLabel = headerMatch[1].trim();

  const transactions = [];
  const chunks = content.split(/^\^/m);
  for (const chunk of chunks) {
    const lines = chunk.trim().split(/\r?\n/);
    let date = null;
    let amount = null;
    let label = null;
    for (const line of lines) {
      if (!line) continue;
      const tag = line[0];
      const val = line.slice(1).trim();
      if (tag === 'D') date = parseQifDate(val);
      else if (tag === 'T') amount = parseFloat(val.replace(',', '.'));
      else if (tag === 'P' || tag === 'M') label = val;
    }
    if (date && Number.isFinite(amount)) {
      transactions.push({ date, amount, label: label || 'Sans libelle' });
    }
  }

  const accountNumber = accountNumberFromFileName(fileName);
  const account = {
    accountNumber,
    accountType: null,
    label: accountLabel,
    balance: null,
    currency: 'EUR',
    transactionCount: transactions.length,
    period: periodFromTransactions(transactions),
    transactions,
  };

  return { format: 'qif', accounts: [account], warnings };
}

module.exports = { parse };
