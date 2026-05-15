const path = require('path');

/** Extension → identifiant parseur (générique ou connecteur banque) */
const FORMAT_BY_EXT = {
  '.csv': 'csv',
  '.txt': 'csv',
  '.ofx': 'ofx',
  '.qif': 'qif',
  '.cmi': 'cmi',
  '.cfonb': 'cfonb',
  '.sta': 'cfonb',
};

function detectFormat(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return FORMAT_BY_EXT[ext] || null;
}

module.exports = { detectFormat, FORMAT_BY_EXT };
