const crypto = require('crypto');

function parseFrenchNumber(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const s = String(raw).replace(/\s/g, '').replace(/\u00a0/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** jj/mm/aaaa ou yyyy-mm-dd */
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

/** OFX (Open Financial Exchange) : yyyymmdd[hhmmss] */
function parseOfxDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  const m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) return parseDate(s);
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** QIF (Quicken Interchange Format) : D16/03/26 */
function parseQifDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!dmy) return null;
  const y = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
  return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
}

function makeTransactionId(seed) {
  return `bk-${crypto.createHash('sha1').update(seed).digest('hex').slice(0, 12)}`;
}

function periodFromTransactions(transactions) {
  const dates = transactions.map((t) => t.date).filter(Boolean).sort();
  if (!dates.length) return null;
  return { start: dates[0], end: dates[dates.length - 1] };
}

function toPaperasseTransaction(
  { date, amount, label, reference, bankId, file, fitid, raw, source },
  meta = {}
) {
  const idSeed = `${date}|${amount}|${label}|${file}|${fitid || ''}`;
  return {
    id: makeTransactionId(idSeed),
    source: source || meta.source || 'bank-import',
    date: `${date}T12:00:00Z`,
    amount,
    currency: meta.currency || 'EUR',
    label: label || 'Sans libelle',
    reference: reference || null,
    counterparty: label || null,
    our_category: null,
    status: 'completed',
    bank_id: bankId || meta.bankId || null,
    import_file: file,
    raw: raw || null,
    dolibarr_ref: meta.dolibarr_ref || null,
  };
}

module.exports = {
  parseFrenchNumber,
  parseDate,
  parseOfxDate,
  parseQifDate,
  makeTransactionId,
  periodFromTransactions,
  toPaperasseTransaction,
};
