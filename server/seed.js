import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { makeId } from './importer.js';
import { inferCategoryGroup, inferCategoryTypeHint, normalizeCategoria, OPTIMIZED_CATEGORIES } from './utils.js';

const _currentDir = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(_currentDir, '..');
const dataDir = path.join(rootDir, 'data');
const dbPath = path.join(dataDir, 'finance-db.json');

export function buildInitialCategories(transactions, creditCardMovements) {
  const bankCats = new Set(transactions.map(t => normalizeCategoria(t.categoriaPrincipale)).filter(Boolean));
  const ccCats = new Set(creditCardMovements.map(c => normalizeCategoria(c.categoriaPrincipale)).filter(Boolean));
  const all = [...new Set([...bankCats, ...ccCats])].sort((a, b) => a.localeCompare(b));

  return all.map(name => {
    const inBank = bankCats.has(name);
    const inCC = ccCats.has(name);
    const scope = inBank && inCC ? 'ALL' : inCC && !inBank ? 'CREDIT_CARD' : 'ALL';
    return {
      id: makeId('cat'),
      name,
      group: inferCategoryGroup(name),
      scope,
      typeHint: inferCategoryTypeHint(name),
    };
  });
}

export function createEmptyDb() {
  const currentYear = new Date().getFullYear();
  const emptyDb = {
    transactions: [],
    creditCardMovements: [],
    categories: OPTIMIZED_CATEGORIES.map(c => ({
      id: makeId('cat'),
      name: c.name,
      group: c.group,
      scope: 'ALL',
      typeHint: c.typeHint,
      subcategories: [...c.subcategories],
    })).sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' })),
    accountingYears: [
      { year: currentYear, status: 'open' },
      { year: currentYear + 1, status: 'open' },
    ],
    bankAccounts: [],
    creditCards: [],
    investments: [],
    autoRules: [],
    expensePlans: [],
    importHistory: [],
    settings: {
      currency: 'EUR',
      thousandsSeparator: '.',
      language: 'it',
    },
    schemaVersion: 5,
    seededAt: new Date().toISOString(),
  };
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'backup'), { recursive: true });
  fs.writeFileSync(dbPath, JSON.stringify(emptyDb, null, 2));
  return emptyDb;
}
