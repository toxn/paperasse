/**
 * OFX — Open Financial Exchange (SGML 1.x, souvent sans balises fermantes).
 * Proposé par de nombreuses banques ; historiquement lié à Quicken / Microsoft Money.
 */
const { parseOfxDate, periodFromTransactions } = require('../lib/bank-statement');

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : null;
}

function parseStatementBlock(block) {
  const accountNumber = extractTag(block, 'ACCTID');
  if (!accountNumber) return null;

  const currency = extractTag(block, 'CURDEF') || 'EUR';
  const balance = parseFloat(extractTag(block, 'BALAMT'));
  const acctType = extractTag(block, 'ACCTTYPE');
  const transactions = [];

  const txnParts = block.split(/<STMTTRN>/i).slice(1);
  for (const tp of txnParts) {
    const amount = parseFloat(extractTag(tp, 'TRNAMT'));
    const date = parseOfxDate(extractTag(tp, 'DTPOSTED') || extractTag(tp, 'DTUSER'));
    const label = extractTag(tp, 'NAME') || extractTag(tp, 'MEMO') || 'Sans libelle';
    const reference = extractTag(tp, 'FITID');
    if (!date || !Number.isFinite(amount)) continue;
    transactions.push({ date, amount, label, reference });
  }

  return {
    accountNumber,
    accountType: acctType ? acctType.toLowerCase() : null,
    label: null,
    balance: Number.isFinite(balance) ? balance : null,
    currency,
    transactionCount: transactions.length,
    period: periodFromTransactions(transactions),
    transactions,
  };
}

function parse(content, fileName) {
  const warnings = [];
  if (!/<OFX>/i.test(content)) warnings.push('en-tête OFX absent ou incomplet');

  const accounts = [];
  const parts = content.split(/<STMTTRNRS>/i).slice(1);
  for (const part of parts) {
    const stmt = parseStatementBlock(part);
    if (stmt) accounts.push(stmt);
  }

  if (!accounts.length) {
    const fallback = parseStatementBlock(content);
    if (fallback) accounts.push(fallback);
  }

  return { format: 'ofx', fileName, accounts, warnings };
}

module.exports = { parse, extractTag };
