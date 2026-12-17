import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import XLSX from 'xlsx';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { createEmptyDb, buildInitialCategories } from './seed.js';
import { parseImportBuffer, makeId } from './importer.js';
import {
  parseNumber,
  normalizeValidato,
  normalizeCategoria,
  normalizeUnico,
  computeDatePeriod,
  shiftDateYear,
  inferCategoryGroup,
  inferCategoryTypeHint,
  OPTIMIZED_CATEGORIES,
  mapLegacyToOptimized,
} from './utils.js';

const _currentDir = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(_currentDir, '..');
const dataDir = process.env.FLOWFINANCE_DATA_DIR || path.join(rootDir, 'data');
const backupDir = path.join(dataDir, 'backup');
const dbPath = path.join(dataDir, 'finance-db.json');
const sqlitePath = path.join(dataDir, 'finance.db');

let _sqlite = null;
function getSqlite() {
  if (!_sqlite) {
    fs.mkdirSync(dataDir, { recursive: true });
    _sqlite = new DatabaseSync(sqlitePath);
    _sqlite.exec('PRAGMA journal_mode = WAL;');
    _sqlite.exec('CREATE TABLE IF NOT EXISTS store (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  }
  return _sqlite;
}

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '25mb' }));

function dehydrateRecord(item) {
  const copy = { ...item };
  let signed;
  if (copy.entrate !== undefined || copy.uscite !== undefined || copy.type !== undefined) {
    const isIncome = copy.type === 'ENTRATA' || Number(copy.entrate || 0) > 0;
    const mag = isIncome ? Number(copy.entrate || copy.amount || 0) : Number(copy.uscite || copy.amount || 0);
    signed = isIncome ? Math.abs(mag) : -Math.abs(mag);
  } else {
    signed = Number(copy.amount || 0);
  }
  copy.amount = Math.round(signed * 100) / 100;
  delete copy.entrate;
  delete copy.uscite;
  delete copy.type;
  return copy;
}

function hydrateRecord(item) {
  if (item.entrate !== undefined && item.uscite !== undefined && item.type !== undefined) {
    return item;
  }
  const signed = Number(item.amount || 0);
  const isIncome = signed >= 0;
  return {
    ...item,
    type: isIncome ? 'ENTRATA' : 'USCITA',
    entrate: isIncome ? Math.abs(signed) : 0,
    uscite: isIncome ? 0 : Math.abs(signed),
    amount: signed,
  };
}

function readDb() {
  const sql = getSqlite();
  const row = sql.prepare('SELECT value FROM store WHERE key = ?').get('main');
  let db;
  if (row && row.value) {
    db = JSON.parse(row.value);
  } else if (fs.existsSync(dbPath)) {
    db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
    writeDb(db);
  } else {
    db = createEmptyDb();
    writeDb(db);
  }
  if (!db.categories) {
    db.categories = buildInitialCategories(db.transactions || [], db.creditCardMovements || []);
  }
  if (!db.accountingYears) {
    const yrs = [...new Set([...(db.transactions || []), ...(db.creditCardMovements || [])].map(r => Number(r.bgtYear)).filter(Boolean))].sort();
    db.accountingYears = yrs.map(y => ({ year: y, status: 'open' }));
  }
  if (!Array.isArray(db.bankAccounts)) {
    db.bankAccounts = [];
  }
  if (!Array.isArray(db.creditCards)) {
    db.creditCards = [];
  }
  if (!Array.isArray(db.investments)) {
    db.investments = [];
  }
  const defaultBaId = db.bankAccounts[0]?.id;
  const defaultCcId = db.creditCards[0]?.id;
  if (defaultBaId) {
    for (const t of db.transactions || []) {
      if (!t.bankAccountId) t.bankAccountId = defaultBaId;
    }
  }
  if (defaultCcId) {
    for (const c of db.creditCardMovements || []) {
      if (!c.creditCardId) c.creditCardId = defaultCcId;
      if (c.deferToNextMonth === undefined) c.deferToNextMonth = false;
    }
  }
  if (!db.settings) {
    db.settings = { currency: 'EUR', thousandsSeparator: '.' };
  }
  if (!db.autoRules) {
    db.autoRules = [];
  }
  if (Number(db.schemaVersion || 0) < 3) {
    db.categories = OPTIMIZED_CATEGORIES.map(c => ({
      id: makeId('cat'),
      name: c.name,
      group: c.group,
      scope: 'ALL',
      typeHint: c.typeHint,
      subcategories: [...c.subcategories],
    }));
    const migrateItem = (item, isCC) => {
      const mapped = mapLegacyToOptimized(item.categoriaPrincipale, item.noteSpesa);
      const wasM13 = item.bgtMonth === 13 || item.isBgtAnnual;
      const period = computeDatePeriod(item.data, {
        isCreditCard: isCC,
        deferToNextMonth: Boolean(item.deferToNextMonth),
      });
      return {
        ...item,
        categoriaPrincipale: mapped.categoriaPrincipale || item.categoriaPrincipale,
        sottoCategoria: item.sottoCategoria || mapped.sottoCategoria || '',
        isExtraordinary: Boolean(item.isExtraordinary || wasM13),
        isBgtAnnual: false,
        bgtMonth: period.bgtMonth,
        bgtYear: period.bgtYear,
      };
    };
    db.transactions = (db.transactions || []).map(t => migrateItem(t, false));
    db.creditCardMovements = (db.creditCardMovements || []).map(c => migrateItem(c, true));
    db.schemaVersion = 3;
    writeDb(db);
  }
  if (Number(db.schemaVersion || 0) < 4) {
    const cleanRecord = (item, isCC) => {
      const copy = { ...item };
      copy.amount = Number(copy.type === 'ENTRATA' ? copy.entrate : copy.uscite) || 0;
      delete copy.noteSpesa;
      delete copy.isBgtAnnual;
      if (isCC && copy.creditCardId) {
        delete copy.cardNumber;
      }
      return copy;
    };
    db.transactions = (db.transactions || []).map(t => cleanRecord(t, false));
    db.creditCardMovements = (db.creditCardMovements || []).map(c => cleanRecord(c, true));
    db.schemaVersion = 4;
    writeDb(db);
  }
  if (Number(db.schemaVersion || 0) < 5) {
    db.transactions = (db.transactions || []).map(dehydrateRecord);
    db.creditCardMovements = (db.creditCardMovements || []).map(dehydrateRecord);
    db.schemaVersion = 5;
    writeDb(db);
  }
  db.transactions = (db.transactions || []).map(hydrateRecord);
  db.creditCardMovements = (db.creditCardMovements || []).map(hydrateRecord);
  const validBankIds = new Set((db.bankAccounts || []).map(b => b.id));
  const fallbackBankId = db.bankAccounts[0]?.id || '';
  let repairedCardBank = false;
  if (fallbackBankId) {
    for (const card of db.creditCards || []) {
      if (!card.bankAccountId || !validBankIds.has(card.bankAccountId)) {
        card.bankAccountId = fallbackBankId;
        repairedCardBank = true;
      }
    }
    for (const inv of db.investments || []) {
      if (!inv.bankAccountId || !validBankIds.has(inv.bankAccountId)) {
        inv.bankAccountId = fallbackBankId;
        repairedCardBank = true;
      }
    }
    for (const tx of db.transactions || []) {
      if (!tx.bankAccountId || !validBankIds.has(tx.bankAccountId)) {
        tx.bankAccountId = fallbackBankId;
        repairedCardBank = true;
      }
    }
  }
  const needsSettlementSync =
    repairedCardBank ||
    ((db.creditCardMovements || []).length > 0 &&
      !(db.transactions || []).some(t => String(t.id || '').startsWith('cc_settle_'))) ||
    (db.transactions || []).some(
      t => String(t.id || '').startsWith('cc_settle_') && t.categoriaPrincipale !== 'Carta di Credito'
    );
  if (needsSettlementSync) {
    syncCardSettlementTransactions(db);
    writeDb(db);
  }
  return db;
}

function syncCardSettlementTransactions(db) {
  const cards = db.creditCards || [];
  const ccMovs = db.creditCardMovements || [];
  const buckets = new Map();
  for (const m of ccMovs) {
    if (m.isSettlement) continue;
    const card = cards.find(c => c.id === m.creditCardId) || cards[0];
    if (!card || !card.bankAccountId) continue;
    const yr = Number(m.bgtYear);
    const mo = Number(m.bgtMonth);
    if (!yr || !mo || mo < 1 || mo > 12) continue;
    const key = `cc_settle_${card.id}_${yr}_${mo}`;
    if (!buckets.has(key)) {
      buckets.set(key, { key, card, year: yr, month: mo, total: 0, count: 0, allValidated: true });
    }
    const b = buckets.get(key);
    b.total += Number(m.uscite || 0) - Number(m.entrate || 0);
    b.count += 1;
    if (m.validato !== 'SI') b.allValidated = false;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const existingMap = new Map(
    (db.transactions || [])
      .filter(t => String(t.id || '').startsWith('cc_settle_'))
      .map(t => [t.id, t])
  );
  const nonSettlementTx = (db.transactions || []).filter(t => !String(t.id || '').startsWith('cc_settle_'));
  const syncedSettlements = [];

  for (const b of buckets.values()) {
    if (b.total <= 0) continue;
    const day = Math.max(1, Math.min(28, Number(b.card.billingDay || 5)));
    const dateIso = `${b.year}-${String(b.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const prev = existingMap.get(b.key);
    const validato = prev?.validato === 'SI' ? 'SI' : b.allValidated && dateIso <= todayIso ? 'SI' : 'NO';
    const amt = Math.round(b.total * 100) / 100;
    syncedSettlements.push({
      id: b.key,
      type: 'USCITA',
      entrate: 0,
      uscite: amt,
      amount: amt,
      validato,
      data: dateIso,
      regMonth: b.month,
      regYear: b.year,
      bgtMonth: b.month,
      bgtYear: b.year,
      categoriaPrincipale: 'Carta di Credito',
      sottoCategoria: b.card.name,
      isExtraordinary: false,
      unico: '',
      mandanteRicevente: `Addebito ${b.card.name}`,
      ricorrente: false,
      note: `Saldo mensile carta (${b.count} movimenti)`,
      isCardSettlement: true,
      bankAccountId: b.card.bankAccountId,
      creditCardId: b.card.id,
      createdAt: prev?.createdAt || new Date().toISOString(),
    });
  }

  if (syncedSettlements.length > 0) {
    ensureCategoryExists(db, 'Carta di Credito', false);
  }
  db.transactions = [...syncedSettlements, ...nonSettlementTx];
}

function writeDb(db) {
  syncCardSettlementTransactions(db);
  const toPersist = {
    ...db,
    schemaVersion: Math.max(5, Number(db.schemaVersion || 0)),
    transactions: (db.transactions || []).map(dehydrateRecord),
    creditCardMovements: (db.creditCardMovements || []).map(dehydrateRecord),
  };
  const sql = getSqlite();
  const payload = JSON.stringify(toPersist);
  sql.exec('BEGIN IMMEDIATE');
  try {
    sql.prepare('INSERT INTO store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('main', payload);
    sql.exec('COMMIT');
  } catch (err) {
    sql.exec('ROLLBACK');
    throw err;
  }
}

function getYearStatus(db, year) {
  const found = (db.accountingYears || []).find(y => Number(y.year) === Number(year));
  return found ? found.status : 'open';
}

function ensureYearOpen(db, year) {
  const status = getYearStatus(db, year);
  if (status === 'closed') {
    throw new Error(`L'anno contabile ${year} è chiuso. Riaprilo dalla sezione "Anni Contabili" per apportare modifiche.`);
  }
}

function ensureAccountingYearExists(db, year) {
  const yr = Number(year);
  if (!yr || isNaN(yr)) return;
  if (!(db.accountingYears || []).some(y => Number(y.year) === yr)) {
    db.accountingYears.push({ year: yr, status: 'open' });
    db.accountingYears.sort((a, b) => a.year - b.year);
  }
}

function ensureCategoryExists(db, catName, isCC = false) {
  const clean = normalizeCategoria(catName);
  if (!clean) return;
  if (!(db.categories || []).some(c => c.name.toLowerCase() === clean.toLowerCase())) {
    db.categories.push({
      id: makeId('cat'),
      name: clean,
      group: inferCategoryGroup(clean),
      scope: isCC ? 'CREDIT_CARD' : 'ALL',
      typeHint: inferCategoryTypeHint(clean),
    });
    db.categories.sort((a, b) => a.name.localeCompare(b.name));
  }
}

function buildDictionaries(db) {
  const all = [...(db.transactions || []), ...(db.creditCardMovements || [])];
  const uniq = arr =>
    [...new Set(arr.filter(v => v !== null && v !== undefined && String(v).trim() !== '').map(v => String(v).trim()))].sort((a, b) =>
      a.localeCompare(b)
    );

  const years = [
    ...new Set([
      ...(db.accountingYears || []).map(y => Number(y.year)),
      ...all.map(r => Number(r.bgtYear)).filter(Boolean),
    ]),
  ].sort((a, b) => a - b);

  const categoryNames = uniq((db.categories || []).map(c => c.name));

  return {
    categories: categoryNames,
    unicos: uniq(all.map(r => r.unico)),
    mandanti: uniq(all.map(r => r.mandanteRicevente)),
    noteSpesaOptions: uniq(all.map(r => r.noteSpesa)),
    cards: uniq((db.creditCardMovements || []).map(c => c.cardNumber)),
    years,
  };
}

function addMonthsISO(isoDate, monthsToAdd) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + monthsToAdd, 1, 12, 0, 0));
  const maxDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0, 12, 0, 0)).getUTCDate();
  const safeDay = Math.min(d, maxDay);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function buildRecordFromBody(body, isCreditCard = false, monthOffset = 0) {
  const baseDate = body.data || new Date().toISOString().slice(0, 10);
  const data = monthOffset === 0 ? baseDate : addMonthsISO(baseDate, monthOffset);
  const deferToNextMonth = Boolean(body.deferToNextMonth);
  const isExtraordinary = Boolean(body.isExtraordinary);

  const type = body.type === 'ENTRATA' ? 'ENTRATA' : 'USCITA';
  const amount = Math.abs(parseNumber(body.amount ?? (type === 'ENTRATA' ? body.entrate : body.uscite)));
  const entrate = type === 'ENTRATA' ? amount : 0;
  const uscite = type === 'USCITA' ? amount : 0;
  const validato = normalizeValidato(body.validato || 'SI');
  const period = computeDatePeriod(data, { isCreditCard, deferToNextMonth });

  const record = {
    id: makeId(isCreditCard ? 'cc' : 'tx'),
    type,
    entrate,
    uscite,
    validato,
    data,
    isExtraordinary,
    regMonth: period.month,
    regYear: period.year,
    bgtMonth: body.bgtMonth ? Number(body.bgtMonth) : period.bgtMonth,
    bgtYear: body.bgtYear ? Number(body.bgtYear) : period.bgtYear,
    categoriaPrincipale: normalizeCategoria(body.categoriaPrincipale || ''),
    sottoCategoria: String(body.sottoCategoria || '').trim(),
    unico: normalizeUnico(body.unico || ''),
    noteSpesa: String(body.noteSpesa || '').trim(),
    mandanteRicevente: String(body.mandanteRicevente || '').trim(),
    ricorrente: Boolean(body.ricorrente),
    note: String(body.note || '').trim(),
    sourceFile: 'Manuale',
    createdAt: new Date().toISOString(),
  };

  if (isCreditCard) {
    return {
      ...record,
      creditCardId: body.creditCardId || '',
      deferToNextMonth,
      cardNumber: String(body.cardNumber || '5364236400033394').trim(),
      causale: String(body.causale || body.noteSpesa || body.mandanteRicevente || body.note || 'Movimento Manuale').trim(),
      isSettlement: Boolean(body.isSettlement),
      settlementAmount: body.isSettlement ? amount : 0,
    };
  }
  return {
    ...record,
    bankAccountId: body.bankAccountId || '',
    isInternalTransfer: Boolean(
      body.isInternalTransfer &&
        ((body.targetBankAccountId && body.targetBankAccountId !== body.bankAccountId) || body.targetInvestmentId)
    ),
    targetBankAccountId: body.isInternalTransfer && !body.targetInvestmentId ? String(body.targetBankAccountId || '') : '',
    targetInvestmentId: body.isInternalTransfer ? String(body.targetInvestmentId || '') : '',
  };
}

function buildMirrorTransfer(source) {
  const isSourceEntrata = source.type === 'ENTRATA';
  const amount = isSourceEntrata ? source.entrate : source.uscite;
  return {
    ...source,
    id: makeId('txm'),
    type: isSourceEntrata ? 'USCITA' : 'ENTRATA',
    entrate: isSourceEntrata ? 0 : amount,
    uscite: isSourceEntrata ? amount : 0,
    bankAccountId: source.targetBankAccountId,
    targetBankAccountId: source.bankAccountId,
    isInternalTransfer: false,
    isMirrorTransfer: true,
    linkedTransferId: source.id,
    createdAt: new Date().toISOString(),
  };
}

app.get('/api/bootstrap', (req, res) => {
  const db = readDb();
  res.json({
    transactions: db.transactions || [],
    creditCardMovements: db.creditCardMovements || [],
    categories: db.categories || [],
    accountingYears: db.accountingYears || [],
    bankAccounts: db.bankAccounts || [],
    creditCards: db.creditCards || [],
    investments: db.investments || [],
    autoRules: db.autoRules || [],
    expensePlans: db.expensePlans || [],
    settings: db.settings || { currency: 'EUR', thousandsSeparator: '.' },
    funds: db.funds || [],
    payrollSnapshots: db.payrollSnapshots || {},
    importHistory: db.importHistory || [],
    dictionaries: buildDictionaries(db),
  });
});

// ================= TRANSACTIONS (CONTO) =================
app.post('/api/transactions', (req, res) => {
  try {
    const db = readDb();
    const body = req.body || {};
    const count = Math.max(1, Math.min(60, Number(body.recurrenceCount || 1)));
    const stepMonths = body.recurrenceFrequency === 'yearly' ? 12 : body.recurrenceFrequency === 'quarterly' ? 3 : 1;

    const created = [];
    for (let i = 0; i < count; i++) {
      const rec = buildRecordFromBody({ ...body, ricorrente: count > 1 ? true : body.ricorrente }, false, i * stepMonths);
      ensureYearOpen(db, rec.bgtYear);
      ensureAccountingYearExists(db, rec.bgtYear);
      ensureCategoryExists(db, rec.categoriaPrincipale, false);
      if (rec.isInternalTransfer && rec.targetBankAccountId) {
        const mirror = buildMirrorTransfer(rec);
        rec.linkedTransferId = mirror.id;
        created.push(mirror);
      }
      created.push(rec);
    }
    db.transactions.unshift(...created.reverse());
    writeDb(db);
    res.json({ created, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/transactions/:id', (req, res) => {
  try {
    const db = readDb();
    const { id } = req.params;
    const idx = db.transactions.findIndex(t => t.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Transazione non trovata' });

    const prev = db.transactions[idx];
    if (prev.isMirrorTransfer) {
      return res.status(400).json({ error: 'Questa è una copia speculare di un giroconto: modifica la transazione di partenza.' });
    }
    ensureYearOpen(db, prev.bgtYear);

    const body = req.body || {};
    const data = body.data ?? prev.data;
    const isBgtAnnual = body.isBgtAnnual !== undefined ? Boolean(body.isBgtAnnual) : Boolean(prev.isBgtAnnual);
    const type = body.type ?? prev.type;
    const entrate =
      body.entrate !== undefined
        ? parseNumber(body.entrate)
        : type === 'ENTRATA'
        ? body.amount !== undefined
          ? Math.abs(parseNumber(body.amount))
          : prev.entrate
        : 0;
    const uscite =
      body.uscite !== undefined
        ? parseNumber(body.uscite)
        : type === 'USCITA'
        ? body.amount !== undefined
          ? Math.abs(parseNumber(body.amount))
          : prev.uscite
        : 0;
    const validato = body.validato !== undefined ? normalizeValidato(body.validato) : prev.validato;
    const period = computeDatePeriod(data, { isBgtAnnual, isCreditCard: false });

    const nextBgtYear = body.bgtYear !== undefined ? Number(body.bgtYear) : period.bgtYear;
    ensureYearOpen(db, nextBgtYear);
    ensureAccountingYearExists(db, nextBgtYear);

    const nextCat = body.categoriaPrincipale !== undefined ? normalizeCategoria(body.categoriaPrincipale) : prev.categoriaPrincipale;
    ensureCategoryExists(db, nextCat, false);

    const nextIsTransfer =
      body.isInternalTransfer !== undefined ? Boolean(body.isInternalTransfer) : Boolean(prev.isInternalTransfer);
    const nextTargetBankId =
      body.targetBankAccountId !== undefined ? String(body.targetBankAccountId || '') : String(prev.targetBankAccountId || '');
    const nextBankId = body.bankAccountId !== undefined ? String(body.bankAccountId || '') : String(prev.bankAccountId || '');
    const validTransfer = nextIsTransfer && nextTargetBankId && nextTargetBankId !== nextBankId;

    const updated = {
      ...prev,
      ...body,
      type,
      entrate,
      uscite,
      validato,
      data,
      isBgtAnnual,
      bankAccountId: nextBankId,
      isInternalTransfer: validTransfer,
      targetBankAccountId: validTransfer ? nextTargetBankId : '',
      categoriaPrincipale: nextCat,
      unico: body.unico !== undefined ? normalizeUnico(body.unico) : prev.unico,
      regMonth: period.month,
      regYear: period.year,
      bgtMonth: body.bgtMonth !== undefined ? Number(body.bgtMonth) : period.bgtMonth,
      bgtYear: nextBgtYear,
      updatedAt: new Date().toISOString(),
    };

    db.transactions[idx] = updated;

    // Sync mirror transfer
    if (prev.linkedTransferId) {
      db.transactions = db.transactions.filter(t => t.id !== prev.linkedTransferId);
    }
    if (validTransfer) {
      const mirror = buildMirrorTransfer(updated);
      updated.linkedTransferId = mirror.id;
      db.transactions[db.transactions.findIndex(t => t.id === updated.id)] = updated;
      db.transactions.unshift(mirror);
    } else {
      delete updated.linkedTransferId;
    }

    writeDb(db);
    res.json({ updated, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/transactions/bulk', (req, res) => {
  try {
    const db = readDb();
    const { ids = [], action, payload = {} } = req.body || {};
    const idSet = new Set(ids);

    // Check closed years
    for (const item of [...db.transactions, ...db.creditCardMovements]) {
      if (idSet.has(item.id)) {
        ensureYearOpen(db, item.bgtYear);
      }
    }

    if (action === 'delete') {
      db.transactions = db.transactions.filter(t => !idSet.has(t.id));
      db.creditCardMovements = db.creditCardMovements.filter(c => !idSet.has(c.id));
    } else {
      if (payload.categoriaPrincipale) ensureCategoryExists(db, payload.categoriaPrincipale, false);
      const updateList = list =>
        list.map(item => {
          if (!idSet.has(item.id)) return item;
          const next = { ...item };
          if (action === 'validate') next.validato = 'SI';
          if (action === 'unvalidate') next.validato = 'NO';
          if (action === 'categorize') {
            if (payload.categoriaPrincipale !== undefined) next.categoriaPrincipale = normalizeCategoria(payload.categoriaPrincipale);
            if (payload.unico !== undefined) next.unico = normalizeUnico(payload.unico);
            if (payload.note !== undefined) next.note = payload.note;
          }
          next.updatedAt = new Date().toISOString();
          return next;
        });
      db.transactions = updateList(db.transactions);
      db.creditCardMovements = updateList(db.creditCardMovements);
    }

    writeDb(db);
    res.json({ ok: true, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/transactions/:id', (req, res) => {
  try {
    const db = readDb();
    const { id } = req.params;
    const item = db.transactions.find(t => t.id === id);
    if (item?.isMirrorTransfer) {
      return res.status(400).json({ error: 'Questa è una copia speculare di un giroconto: elimina la transazione di partenza.' });
    }
    if (item) ensureYearOpen(db, item.bgtYear);
    const linkedId = item?.linkedTransferId;
    db.transactions = db.transactions.filter(t => t.id !== id && (!linkedId || t.id !== linkedId));
    writeDb(db);
    res.json({ ok: true, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ================= CREDIT CARD (SEPARATE) =================
app.post('/api/credit-card', (req, res) => {
  try {
    const db = readDb();
    const body = req.body || {};
    const count = Math.max(1, Math.min(60, Number(body.recurrenceCount || 1)));
    const stepMonths = body.recurrenceFrequency === 'yearly' ? 12 : body.recurrenceFrequency === 'quarterly' ? 3 : 1;

    const created = [];
    for (let i = 0; i < count; i++) {
      const rec = buildRecordFromBody({ ...body, ricorrente: count > 1 ? true : body.ricorrente }, true, i * stepMonths);
      ensureYearOpen(db, rec.regYear);
      ensureAccountingYearExists(db, rec.bgtYear);
      ensureCategoryExists(db, rec.categoriaPrincipale, true);
      created.push(rec);
    }
    db.creditCardMovements.unshift(...created.reverse());
    writeDb(db);
    res.json({ created, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/credit-card/:id', (req, res) => {
  try {
    const db = readDb();
    const { id } = req.params;
    const idx = db.creditCardMovements.findIndex(c => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Movimento Carta non trovato' });

    const prev = db.creditCardMovements[idx];
    ensureYearOpen(db, prev.regYear);

    const body = req.body || {};
    const data = body.data ?? prev.data;
    const type = body.type ?? prev.type;
    const entrate =
      body.entrate !== undefined
        ? parseNumber(body.entrate)
        : type === 'ENTRATA'
        ? body.amount !== undefined
          ? Math.abs(parseNumber(body.amount))
          : prev.entrate
        : 0;
    const uscite =
      body.uscite !== undefined
        ? parseNumber(body.uscite)
        : type === 'USCITA'
        ? body.amount !== undefined
          ? Math.abs(parseNumber(body.amount))
          : prev.uscite
        : 0;
    const validato = body.validato !== undefined ? normalizeValidato(body.validato) : prev.validato;
    const deferToNextMonth = body.deferToNextMonth !== undefined ? Boolean(body.deferToNextMonth) : Boolean(prev.deferToNextMonth);
    const period = computeDatePeriod(data, { isCreditCard: true, deferToNextMonth });
    ensureYearOpen(db, period.year);
    ensureAccountingYearExists(db, period.bgtYear);

    const nextCat = body.categoriaPrincipale !== undefined ? normalizeCategoria(body.categoriaPrincipale) : prev.categoriaPrincipale;
    ensureCategoryExists(db, nextCat, true);

    const updated = {
      ...prev,
      ...body,
      type,
      entrate,
      uscite,
      validato,
      data,
      deferToNextMonth,
      creditCardId: body.creditCardId !== undefined ? body.creditCardId : prev.creditCardId,
      categoriaPrincipale: nextCat,
      unico: body.unico !== undefined ? normalizeUnico(body.unico) : prev.unico,
      regMonth: period.month,
      regYear: period.year,
      bgtMonth: body.bgtMonth !== undefined ? Number(body.bgtMonth) : period.bgtMonth,
      bgtYear: body.bgtYear !== undefined ? Number(body.bgtYear) : period.bgtYear,
      updatedAt: new Date().toISOString(),
    };

    db.creditCardMovements[idx] = updated;
    writeDb(db);
    res.json({ updated, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/credit-card/:id', (req, res) => {
  try {
    const db = readDb();
    const { id } = req.params;
    const item = db.creditCardMovements.find(c => c.id === id);
    if (item) ensureYearOpen(db, item.regYear);
    db.creditCardMovements = db.creditCardMovements.filter(c => c.id !== id);
    writeDb(db);
    res.json({ ok: true, dictionaries: buildDictionaries(db) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ================= BANK ACCOUNTS & CREDIT CARDS SETTINGS =================
app.post('/api/bank-accounts', (req, res) => {
  const db = readDb();
  const bankName = String(req.body?.bankName || '').trim();
  if (!bankName) return res.status(400).json({ error: 'Nome Banca obbligatorio.' });
  const item = {
    id: makeId('ba'),
    bankName,
    accountHolder: String(req.body?.accountHolder || '').trim(),
    iban: String(req.body?.iban || '').trim().toUpperCase(),
    notes: String(req.body?.notes || '').trim(),
    initialBalance: parseNumber(req.body?.initialBalance || 0),
  };
  db.bankAccounts.push(item);
  writeDb(db);
  res.json({ bankAccount: item, bankAccounts: db.bankAccounts });
});

app.put('/api/bank-accounts/:id', (req, res) => {
  const db = readDb();
  const idx = db.bankAccounts.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Conto corrente non trovato.' });
  const prev = db.bankAccounts[idx];
  db.bankAccounts[idx] = {
    ...prev,
    bankName: req.body?.bankName !== undefined ? String(req.body.bankName).trim() : prev.bankName,
    accountHolder: req.body?.accountHolder !== undefined ? String(req.body.accountHolder).trim() : prev.accountHolder,
    iban: req.body?.iban !== undefined ? String(req.body.iban).trim().toUpperCase() : prev.iban,
    notes: req.body?.notes !== undefined ? String(req.body.notes).trim() : prev.notes,
    initialBalance: req.body?.initialBalance !== undefined ? parseNumber(req.body.initialBalance) : (prev.initialBalance || 0),
  };
  writeDb(db);
  res.json({ bankAccounts: db.bankAccounts });
});

app.delete('/api/bank-accounts/:id', (req, res) => {
  const db = readDb();
  if (db.bankAccounts.length <= 1) {
    return res.status(400).json({ error: 'Deve rimanere almeno un conto corrente configurato.' });
  }
  db.bankAccounts = db.bankAccounts.filter(b => b.id !== req.params.id);
  writeDb(db);
  res.json({ bankAccounts: db.bankAccounts });
});

app.post('/api/credit-cards', (req, res) => {
  const db = readDb();
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nome Carta obbligatorio.' });
  const item = {
    id: makeId('card'),
    name,
    holderName: String(req.body?.holderName || '').trim(),
    cardNumber: String(req.body?.cardNumber || '').trim(),
    billingDay: Math.max(1, Math.min(28, Number(req.body?.billingDay || 5))),
    bankAccountId: String(req.body?.bankAccountId || db.bankAccounts[0]?.id || ''),
  };
  db.creditCards.push(item);
  writeDb(db);
  res.json({ creditCard: item, creditCards: db.creditCards });
});

app.put('/api/credit-cards/:id', (req, res) => {
  const db = readDb();
  const idx = db.creditCards.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Carta di credito non trovata.' });
  const prev = db.creditCards[idx];
  db.creditCards[idx] = {
    ...prev,
    name: req.body?.name !== undefined ? String(req.body.name).trim() : prev.name,
    holderName: req.body?.holderName !== undefined ? String(req.body.holderName).trim() : prev.holderName,
    cardNumber: req.body?.cardNumber !== undefined ? String(req.body.cardNumber).trim() : prev.cardNumber,
    billingDay: req.body?.billingDay !== undefined ? Math.max(1, Math.min(28, Number(req.body.billingDay))) : prev.billingDay,
    bankAccountId: req.body?.bankAccountId !== undefined ? String(req.body.bankAccountId) : prev.bankAccountId,
  };
  writeDb(db);
  res.json({ creditCards: db.creditCards });
});

app.delete('/api/credit-cards/:id', (req, res) => {
  const db = readDb();
  const deleteMovements = req.query.deleteMovements === 'true';
  const target = (db.creditCards || []).find(c => c.id === req.params.id);
  db.creditCards = (db.creditCards || []).filter(c => c.id !== req.params.id);
  let deletedMovements = 0;
  if (deleteMovements && target) {
    const before = (db.creditCardMovements || []).length;
    db.creditCardMovements = (db.creditCardMovements || []).filter(
      m => m.creditCardId !== target.id && (!target.cardNumber || m.cardNumber !== target.cardNumber)
    );
    deletedMovements = before - db.creditCardMovements.length;
  }
  writeDb(db);
  res.json({ creditCards: db.creditCards, deletedMovements });
});

app.post('/api/investments', (req, res) => {
  const db = readDb();
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nome Investimento / PAC obbligatorio.' });
  const item = {
    id: makeId('inv'),
    name,
    type: String(req.body?.type || 'PAC'),
    isin: String(req.body?.isin || '').trim(),
    holderName: String(req.body?.holderName || '').trim(),
    bankAccountId: String(req.body?.bankAccountId || db.bankAccounts[0]?.id || ''),
    monthlyContribution: Number(req.body?.monthlyContribution || 0),
    billingDay: Math.max(1, Math.min(28, Number(req.body?.billingDay || 1))),
    initialBalance: Number(req.body?.initialBalance || 0),
    notes: String(req.body?.notes || '').trim(),
  };
  db.investments.push(item);
  writeDb(db);
  res.json({ investment: item, investments: db.investments });
});

app.put('/api/investments/:id', (req, res) => {
  const db = readDb();
  const idx = (db.investments || []).findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Investimento non trovato.' });
  const prev = db.investments[idx];
  db.investments[idx] = {
    ...prev,
    name: req.body?.name !== undefined ? String(req.body.name).trim() : prev.name,
    type: req.body?.type !== undefined ? String(req.body.type) : prev.type,
    isin: req.body?.isin !== undefined ? String(req.body.isin).trim() : prev.isin,
    holderName: req.body?.holderName !== undefined ? String(req.body.holderName).trim() : prev.holderName,
    bankAccountId: req.body?.bankAccountId !== undefined ? String(req.body.bankAccountId) : prev.bankAccountId,
    monthlyContribution:
      req.body?.monthlyContribution !== undefined ? Number(req.body.monthlyContribution || 0) : prev.monthlyContribution,
    billingDay:
      req.body?.billingDay !== undefined ? Math.max(1, Math.min(28, Number(req.body.billingDay))) : prev.billingDay,
    initialBalance: req.body?.initialBalance !== undefined ? Number(req.body.initialBalance || 0) : prev.initialBalance,
    notes: req.body?.notes !== undefined ? String(req.body.notes).trim() : prev.notes,
  };
  writeDb(db);
  res.json({ investments: db.investments });
});

app.delete('/api/investments/:id', (req, res) => {
  const db = readDb();
  db.investments = (db.investments || []).filter(i => i.id !== req.params.id);
  writeDb(db);
  res.json({ investments: db.investments });
});

// ================= EXPENSE PLANS (SPESE & SCADENZE) =================
app.post('/api/expense-plans', (req, res) => {
  const db = readDb();
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nome preventivo obbligatorio.' });
  const plan = {
    id: makeId('plan'),
    name,
    category: normalizeCategoria(req.body?.category || 'Casa & Utenze'),
    defaultBankAccountId: req.body?.defaultBankAccountId || '',
    year: Number(req.body?.year) || new Date().getFullYear(),
    notes: String(req.body?.notes || '').trim(),
    createdAt: new Date().toISOString(),
  };
  db.expensePlans = [...(db.expensePlans || []), plan];
  writeDb(db);
  res.json({ plan });
});

app.put('/api/expense-plans/:id', (req, res) => {
  const db = readDb();
  const idx = (db.expensePlans || []).findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Piano non trovato.' });
  db.expensePlans[idx] = {
    ...db.expensePlans[idx],
    name: req.body?.name !== undefined ? String(req.body.name).trim() : db.expensePlans[idx].name,
    category: req.body?.category !== undefined ? normalizeCategoria(req.body.category) : db.expensePlans[idx].category,
    defaultBankAccountId: req.body?.defaultBankAccountId !== undefined ? req.body.defaultBankAccountId : db.expensePlans[idx].defaultBankAccountId,
    year: req.body?.year !== undefined ? Number(req.body.year) : db.expensePlans[idx].year,
    notes: req.body?.notes !== undefined ? String(req.body.notes).trim() : db.expensePlans[idx].notes,
  };
  writeDb(db);
  res.json({ plan: db.expensePlans[idx] });
});

app.delete('/api/expense-plans/:id', (req, res) => {
  const db = readDb();
  const id = req.params.id;
  const deleteUnvalidated = req.query.deleteUnvalidated === 'true';
  db.expensePlans = (db.expensePlans || []).filter(p => p.id !== id);
  if (deleteUnvalidated) {
    db.transactions = (db.transactions || []).filter(t => !(t.planId === id && t.validato === 'NO'));
    db.creditCardMovements = (db.creditCardMovements || []).filter(c => !(c.planId === id && c.validato === 'NO'));
  }
  db.transactions = (db.transactions || []).map(t => (t.planId === id ? { ...t, planId: undefined } : t));
  db.creditCardMovements = (db.creditCardMovements || []).map(c => (c.planId === id ? { ...c, planId: undefined } : c));
  writeDb(db);
  res.json({ ok: true });
});

app.post('/api/expense-plans/:id/items', (req, res) => {
  const db = readDb();
  const planId = req.params.id;
  const plan = (db.expensePlans || []).find(p => p.id === planId);
  if (!plan) return res.status(404).json({ error: 'Piano non trovato.' });

  const items = Array.isArray(req.body?.items) ? req.body.items : [req.body];
  const created = [];
  for (const item of items) {
    const data = String(item?.data || new Date().toISOString().slice(0, 10));
    const period = computeDatePeriod(data);
    const amountVal = Math.abs(parseNumber(item?.amount ?? item?.uscite ?? 0));
    if (!amountVal) continue;
    const method = ['BANK', 'CREDIT_CARD', 'CASH'].includes(item?.paymentMethod) ? item.paymentMethod : 'BANK';
    const validato = normalizeValidato(item?.validato || 'NO');
    const baseRec = {
      id: makeId(method === 'CREDIT_CARD' ? 'cc' : 'tx'),
      data,
      validato,
      type: 'USCITA',
      entrate: 0,
      uscite: amountVal,
      amount: -amountVal,
      categoriaPrincipale: normalizeCategoria(item?.categoriaPrincipale || plan.category || 'Casa & Utenze'),
      sottoCategoria: String(item?.sottoCategoria || '').trim(),
      mandanteRicevente: String(item?.mandanteRicevente || plan.name).trim(),
      noteSpesa: String(item?.noteSpesa || '').trim(),
      note: String(item?.note || '').trim(),
      unico: normalizeUnico(item?.unico || plan.name),
      anno: period.anno,
      mese: period.mese,
      bgtYear: Number(item?.bgtYear || plan.year || period.anno),
      bgtMonth: Number(item?.bgtMonth || period.mese),
      ricorrente: false,
      planId,
      paymentMethod: method,
      createdAt: new Date().toISOString(),
    };
    if (method === 'CREDIT_CARD') {
      const card = (db.creditCards || []).find(c => c.id === item?.creditCardId) || (db.creditCards || [])[0];
      const ccRec = {
        ...baseRec,
        creditCardId: card?.id || '',
        cardNumber: card?.cardNumber || '',
        causale: baseRec.mandanteRicevente,
      };
      db.creditCardMovements = [...(db.creditCardMovements || []), ccRec];
      created.push(ccRec);
    } else {
      const txRec = {
        ...baseRec,
        bankAccountId: method === 'CASH' ? '' : (item?.bankAccountId || plan.defaultBankAccountId || ''),
      };
      db.transactions = [...(db.transactions || []), txRec];
      created.push(txRec);
    }
  }
  writeDb(db);
  res.json({ created });
});

app.post('/api/expense-plans/move-item', (req, res) => {
  const db = readDb();
  const { id, paymentMethod, bankAccountId, creditCardId, validato } = req.body || {};
  if (!id) return res.status(400).json({ error: 'ID movimento mancante.' });

  const txIdx = (db.transactions || []).findIndex(t => t.id === id);
  const ccIdx = (db.creditCardMovements || []).findIndex(c => c.id === id);
  if (txIdx === -1 && ccIdx === -1) return res.status(404).json({ error: 'Voce non trovata.' });

  const current = txIdx !== -1 ? db.transactions[txIdx] : db.creditCardMovements[ccIdx];
  const nextMethod = ['BANK', 'CREDIT_CARD', 'CASH'].includes(paymentMethod)
    ? paymentMethod
    : current.paymentMethod || (ccIdx !== -1 ? 'CREDIT_CARD' : 'BANK');
  const nextValidato = validato ? normalizeValidato(validato) : current.validato;

  const updatedBase = {
    ...current,
    paymentMethod: nextMethod,
    validato: nextValidato,
  };

  // Remove from current ledger
  if (txIdx !== -1) db.transactions.splice(txIdx, 1);
  if (ccIdx !== -1) db.creditCardMovements.splice(ccIdx, 1);

  if (nextMethod === 'CREDIT_CARD') {
    const card = (db.creditCards || []).find(c => c.id === (creditCardId || current.creditCardId)) || (db.creditCards || [])[0];
    const ccRec = {
      ...updatedBase,
      creditCardId: card?.id || '',
      cardNumber: card?.cardNumber || current.cardNumber || '',
      causale: current.causale || current.mandanteRicevente || '',
      bankAccountId: undefined,
    };
    db.creditCardMovements.push(ccRec);
    writeDb(db);
    return res.json({ item: ccRec });
  } else {
    const txRec = {
      ...updatedBase,
      bankAccountId: nextMethod === 'CASH' ? '' : (bankAccountId !== undefined ? bankAccountId : (current.bankAccountId || '')),
      creditCardId: undefined,
      cardNumber: undefined,
      causale: undefined,
    };
    db.transactions.push(txRec);
    writeDb(db);
    return res.json({ item: txRec });
  }
});

app.put('/api/settings', (req, res) => {
  const db = readDb();
  const prev = db.settings || { currency: 'EUR', thousandsSeparator: '.', language: 'it', theme: 'light' };
  db.settings = {
    currency: ['EUR', 'USD', 'GBP', 'CHF'].includes(req.body?.currency) ? req.body.currency : prev.currency,
    thousandsSeparator: ['.', ',', ' ', ''].includes(req.body?.thousandsSeparator)
      ? req.body.thousandsSeparator
      : prev.thousandsSeparator,
    language: ['it', 'en'].includes(req.body?.language) ? req.body.language : prev.language || 'it',
    theme: ['light', 'dark'].includes(req.body?.theme) ? req.body.theme : prev.theme || 'light',
  };
  writeDb(db);
  res.json({ settings: db.settings });
});

app.post('/api/rules', (req, res) => {
  const db = readDb();
  const keyword = String(req.body?.keyword || '').trim();
  const categoriaPrincipale = normalizeCategoria(req.body?.categoriaPrincipale || '');
  if (!keyword || !categoriaPrincipale) {
    return res.status(400).json({ error: 'Parola chiave e Categoria sono obbligatorie.' });
  }
  const rule = {
    id: makeId('rule'),
    keyword,
    categoriaPrincipale,
    sottoCategoria: String(req.body?.sottoCategoria || '').trim(),
    unico: normalizeUnico(req.body?.unico || ''),
  };
  db.autoRules.push(rule);
  writeDb(db);
  res.json({ rule, autoRules: db.autoRules });
});

app.delete('/api/rules/:id', (req, res) => {
  const db = readDb();
  db.autoRules = (db.autoRules || []).filter(r => r.id !== req.params.id);
  writeDb(db);
  res.json({ autoRules: db.autoRules });
});

// ================= ACCOUNTING YEARS MANAGEMENT =================
app.post('/api/years/open', (req, res) => {
  const db = readDb();
  const year = Number(req.body?.year);
  if (!year || year < 2000 || year > 2100) {
    return res.status(400).json({ error: 'Anno non valido.' });
  }
  const existing = db.accountingYears.find(y => Number(y.year) === year);
  if (existing) {
    existing.status = 'open';
    delete existing.closedAt;
    if (req.body?.note !== undefined) existing.note = req.body.note;
  } else {
    db.accountingYears.push({ year, status: 'open', note: req.body?.note || '' });
    db.accountingYears.sort((a, b) => a.year - b.year);
  }
  writeDb(db);
  res.json({ accountingYears: db.accountingYears, dictionaries: buildDictionaries(db) });
});

app.post('/api/years/:year/close', (req, res) => {
  const db = readDb();
  const year = Number(req.params.year);
  ensureAccountingYearExists(db, year);
  const entry = db.accountingYears.find(y => Number(y.year) === year);
  entry.status = 'closed';
  entry.closedAt = new Date().toISOString();
  writeDb(db);
  res.json({ accountingYears: db.accountingYears });
});

app.post('/api/years/:year/reopen', (req, res) => {
  const db = readDb();
  const year = Number(req.params.year);
  ensureAccountingYearExists(db, year);
  const entry = db.accountingYears.find(y => Number(y.year) === year);
  entry.status = 'open';
  delete entry.closedAt;
  writeDb(db);
  res.json({ accountingYears: db.accountingYears });
});

app.delete('/api/years/:year', (req, res) => {
  try {
    const db = readDb();
    const year = Number(req.params.year);
    const removeYear = req.query.removeYear === 'true';
    ensureYearOpen(db, year);

    const beforeTx = db.transactions.length;
    const beforeCC = db.creditCardMovements.length;
    db.transactions = db.transactions.filter(t => Number(t.bgtYear) !== year && Number(t.regYear) !== year);
    db.creditCardMovements = db.creditCardMovements.filter(c => Number(c.regYear) !== year && Number(c.bgtYear) !== year);

    if (removeYear) {
      db.accountingYears = db.accountingYears.filter(y => Number(y.year) !== year);
    } else {
      ensureAccountingYearExists(db, year);
    }

    writeDb(db);
    res.json({
      deletedTx: beforeTx - db.transactions.length,
      deletedCC: beforeCC - db.creditCardMovements.length,
      accountingYears: db.accountingYears,
      dictionaries: buildDictionaries(db),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/years/copy', (req, res) => {
  try {
    const db = readDb();
    const {
      sourceYear,
      targetYear,
      transactionIds = [],
      creditCardIds = [],
      setValidato = 'NO',
    } = req.body || {};

    const srcYr = Number(sourceYear);
    const tgtYr = Number(targetYear);
    if (!srcYr || !tgtYr || srcYr === tgtYr) {
      return res.status(400).json({ error: 'Anno sorgente e destinazione devono essere validi e diversi.' });
    }

    ensureYearOpen(db, tgtYr);
    ensureAccountingYearExists(db, tgtYr);

    const txIdSet = new Set(transactionIds);
    const ccIdSet = new Set(creditCardIds);

    const copiedTx = [];
    for (const t of db.transactions) {
      if (!txIdSet.has(t.id)) continue;
      const newDate = shiftDateYear(t.data, tgtYr);
      const period = computeDatePeriod(newDate, { isBgtAnnual: Boolean(t.isBgtAnnual), isCreditCard: false });
      copiedTx.push({
        ...t,
        id: makeId('tx'),
        data: newDate,
        regMonth: period.month,
        regYear: period.year,
        bgtMonth: t.bgtMonth === 13 ? 13 : period.bgtMonth,
        bgtYear: tgtYr,
        validato: setValidato === 'KEEP' ? t.validato : setValidato,
        sourceFile: `Copia da ${srcYr}`,
        createdAt: new Date().toISOString(),
      });
    }

    const copiedCC = [];
    for (const c of db.creditCardMovements) {
      if (!ccIdSet.has(c.id)) continue;
      const newDate = shiftDateYear(c.data, tgtYr);
      const period = computeDatePeriod(newDate, { isCreditCard: true });
      copiedCC.push({
        ...c,
        id: makeId('cc'),
        data: newDate,
        regMonth: period.month,
        regYear: period.year,
        bgtMonth: period.bgtMonth,
        bgtYear: period.bgtYear,
        validato: setValidato === 'KEEP' ? c.validato : setValidato,
        sourceFile: `Copia da ${srcYr}`,
        createdAt: new Date().toISOString(),
      });
    }

    db.transactions.unshift(...copiedTx);
    db.creditCardMovements.unshift(...copiedCC);
    writeDb(db);

    res.json({
      copiedTxCount: copiedTx.length,
      copiedCCCount: copiedCC.length,
      accountingYears: db.accountingYears,
      dictionaries: buildDictionaries(db),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ================= BACKUP & RESTORE YEARS =================
app.post('/api/years/backup', (req, res) => {
  try {
    const db = readDb();
    const years = (req.body?.years || []).map(Number).filter(Boolean);
    if (years.length === 0) {
      return res.status(400).json({ error: 'Seleziona almeno un anno da includere nel backup.' });
    }
    const yearSet = new Set(years);
    const transactions = (db.transactions || []).filter(t => yearSet.has(Number(t.bgtYear)));
    const creditCardMovements = (db.creditCardMovements || []).filter(
      c => yearSet.has(Number(c.regYear)) || yearSet.has(Number(c.bgtYear))
    );
    const accountingYears = (db.accountingYears || []).filter(y => yearSet.has(Number(y.year)));

    const backup = {
      app: 'FlowLedger',
      version: 1,
      createdAt: new Date().toISOString(),
      years: years.sort((a, b) => a - b),
      accountingYears,
      categories: db.categories || [],
      transactions,
      creditCardMovements,
    };

    const label = years.sort((a, b) => a - b).join('-');
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    res.setHeader('Content-Disposition', `attachment; filename="FlowLedger_Backup_${label}_${stamp}.json"`);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(backup, null, 2));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/years/restore', upload.single('file'), (req, res) => {
  try {
    const db = readDb();
    let backup;
    if (req.file) {
      backup = JSON.parse(req.file.buffer.toString('utf-8'));
    } else if (req.body?.backup) {
      backup = req.body.backup;
    } else {
      return res.status(400).json({ error: 'Nessun file di backup fornito.' });
    }

    if (!backup || backup.app !== 'FlowLedger' || !Array.isArray(backup.years)) {
      return res.status(400).json({ error: 'File di backup FlowLedger non valido.' });
    }

    const mode = req.body?.mode || 'replace';
    const yearSet = new Set(backup.years.map(Number));

    if (mode === 'replace') {
      db.transactions = (db.transactions || []).filter(t => !yearSet.has(Number(t.bgtYear)));
      db.creditCardMovements = (db.creditCardMovements || []).filter(
        c => !yearSet.has(Number(c.regYear)) && !yearSet.has(Number(c.bgtYear))
      );
      db.accountingYears = (db.accountingYears || []).filter(y => !yearSet.has(Number(y.year)));
    }

    const existingTxIds = new Set((db.transactions || []).map(t => t.id));
    const existingCcIds = new Set((db.creditCardMovements || []).map(c => c.id));

    let restoredTx = 0;
    for (const t of backup.transactions || []) {
      if (!existingTxIds.has(t.id)) {
        db.transactions.push(t);
        existingTxIds.add(t.id);
        restoredTx++;
      }
    }

    let restoredCC = 0;
    for (const c of backup.creditCardMovements || []) {
      if (!existingCcIds.has(c.id)) {
        db.creditCardMovements.push(c);
        existingCcIds.add(c.id);
        restoredCC++;
      }
    }

    for (const ay of backup.accountingYears || []) {
      if (!db.accountingYears.some(y => Number(y.year) === Number(ay.year))) {
        db.accountingYears.push(ay);
      }
    }
    db.accountingYears.sort((a, b) => a.year - b.year);

    for (const cat of backup.categories || []) {
      if (!db.categories.some(c => c.name.toLowerCase() === String(cat.name || '').toLowerCase())) {
        db.categories.push(cat);
      }
    }
    db.categories.sort((a, b) => a.name.localeCompare(b.name));

    writeDb(db);
    res.json({
      years: backup.years,
      restoredTx,
      restoredCC,
      accountingYears: db.accountingYears,
      dictionaries: buildDictionaries(db),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Errore ripristino backup.' });
  }
});

// ================= CATEGORIES MANAGEMENT =================
app.post('/api/categories', (req, res) => {
  const db = readDb();
  const name = normalizeCategoria(req.body?.name);
  if (!name) return res.status(400).json({ error: 'Nome categoria obbligatorio.' });
  if (db.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
    return res.status(400).json({ error: `La categoria "${name}" esiste già.` });
  }
  const cat = {
    id: makeId('cat'),
    name,
    group: req.body?.group || inferCategoryGroup(name),
    scope: req.body?.scope || 'ALL',
    typeHint: req.body?.typeHint || inferCategoryTypeHint(name),
    subcategories: Array.isArray(req.body?.subcategories) ? req.body.subcategories : [],
  };
  db.categories.push(cat);
  db.categories.sort((a, b) => a.name.localeCompare(b.name));
  writeDb(db);
  res.json({ category: cat, categories: db.categories, dictionaries: buildDictionaries(db) });
});

app.post('/api/categories/restore-defaults', (req, res) => {
  const db = readDb();
  let added = 0;
  for (const def of OPTIMIZED_CATEGORIES) {
    const existing = db.categories.find(c => c.name.toLowerCase() === def.name.toLowerCase());
    if (!existing) {
      db.categories.push({
        id: makeId('cat'),
        name: def.name,
        group: def.group,
        scope: 'ALL',
        typeHint: def.typeHint,
        subcategories: [...def.subcategories],
      });
      added++;
    } else {
      const mergedSubs = new Set([...(existing.subcategories || []), ...def.subcategories]);
      existing.subcategories = [...mergedSubs];
    }
  }
  db.categories.sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
  writeDb(db);
  res.json({ added, categories: db.categories, dictionaries: buildDictionaries(db) });
});

app.put('/api/categories/:id', (req, res) => {
  const db = readDb();
  const idx = db.categories.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Categoria non trovata.' });

  const prev = db.categories[idx];
  const nextName = req.body?.name !== undefined ? normalizeCategoria(req.body.name) : prev.name;
  if (!nextName) return res.status(400).json({ error: 'Nome categoria non valido.' });

  if (nextName.toLowerCase() !== prev.name.toLowerCase()) {
    if (db.categories.some((c, i) => i !== idx && c.name.toLowerCase() === nextName.toLowerCase())) {
      return res.status(400).json({ error: `Esiste già una categoria chiamata "${nextName}". Usa "Unisci" per accorparle.` });
    }
    // Cascade rename across all movements
    for (const t of db.transactions) {
      if (t.categoriaPrincipale === prev.name) t.categoriaPrincipale = nextName;
    }
    for (const c of db.creditCardMovements) {
      if (c.categoriaPrincipale === prev.name) c.categoriaPrincipale = nextName;
    }
  }

  db.categories[idx] = {
    ...prev,
    name: nextName,
    group: req.body?.group ?? prev.group,
    scope: req.body?.scope ?? prev.scope,
    typeHint: req.body?.typeHint ?? prev.typeHint,
    subcategories: Array.isArray(req.body?.subcategories) ? req.body.subcategories : prev.subcategories || [],
    monthlyBudget: req.body?.monthlyBudget !== undefined ? parseNumber(req.body.monthlyBudget) : (prev.monthlyBudget || 0),
  };
  db.categories.sort((a, b) => a.name.localeCompare(b.name));
  writeDb(db);
  res.json({ categories: db.categories, dictionaries: buildDictionaries(db) });
});

app.post('/api/categories/merge', (req, res) => {
  const db = readDb();
  const { sourceId, targetId } = req.body || {};
  const src = db.categories.find(c => c.id === sourceId);
  const tgt = db.categories.find(c => c.id === targetId);
  if (!src || !tgt || src.id === tgt.id) {
    return res.status(400).json({ error: 'Seleziona due categorie distinte per l\'unione.' });
  }

  let movedCount = 0;
  for (const t of db.transactions) {
    if (t.categoriaPrincipale === src.name) {
      t.categoriaPrincipale = tgt.name;
      movedCount++;
    }
  }
  for (const c of db.creditCardMovements) {
    if (c.categoriaPrincipale === src.name) {
      c.categoriaPrincipale = tgt.name;
      movedCount++;
    }
  }

  db.categories = db.categories.filter(c => c.id !== src.id);
  writeDb(db);
  res.json({ movedCount, categories: db.categories, dictionaries: buildDictionaries(db) });
});

app.delete('/api/categories/:id', (req, res) => {
  const db = readDb();
  const cat = db.categories.find(c => c.id === req.params.id);
  if (!cat) return res.status(404).json({ error: 'Categoria non trovata.' });

  const reassignTo = req.query.reassignTo ? normalizeCategoria(String(req.query.reassignTo)) : '';
  for (const t of db.transactions) {
    if (t.categoriaPrincipale === cat.name) t.categoriaPrincipale = reassignTo;
  }
  for (const c of db.creditCardMovements) {
    if (c.categoriaPrincipale === cat.name) c.categoriaPrincipale = reassignTo;
  }

  db.categories = db.categories.filter(c => c.id !== cat.id);
  writeDb(db);
  res.json({ categories: db.categories, dictionaries: buildDictionaries(db) });
});

// ================= IMPORT / EXPORT =================
app.post('/api/import/preview', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nessun file caricato.' });
    const db = readDb();
    const forcedType = req.body?.forcedType || 'auto';
    const preview = parseImportBuffer(req.file.buffer, req.file.originalname, db, forcedType);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Errore lettura file.' });
  }
});

app.post('/api/import/inspect', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nessun file caricato.' });
    const wb = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true, raw: false });
    const sheets = wb.SheetNames.map(name => {
      const sheet = wb.Sheets[name];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });
      const rows = rawRows
        .map(r => (Array.isArray(r) ? r.map(c => (c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? '').trim())) : []))
        .filter(r => r.some(cell => cell !== ''))
        .slice(0, 2500);
      return { name, rows };
    }).filter(s => s.rows.length > 0);

    if (sheets.length === 0) {
      return res.status(400).json({ error: 'Il file non contiene dati tabellari leggibili.' });
    }
    res.json({ filename: req.file.originalname, sheets });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Errore lettura file.' });
  }
});

app.post('/api/import/commit', (req, res) => {
  try {
    const db = readDb();
    const { rows = [], filename = 'Import', detectedType = 'unknown', skipCardSettlements = false } = req.body || {};

    let addedTx = 0;
    let addedCC = 0;

    for (const r of rows) {
      if (skipCardSettlements && (r.isCardSettlement || r.isSettlement)) continue;
      const targetYear = r.targetLedger === 'credit_card' ? Number(r.regYear) : Number(r.bgtYear);
      ensureYearOpen(db, targetYear);
      ensureAccountingYearExists(db, r.bgtYear);

      const cat = normalizeCategoria(r.categoriaPrincipale);
      const isCC = r.targetLedger === 'credit_card';
      ensureCategoryExists(db, cat, isCC);

      const cleanRow = {
        ...r,
        id: r.id || makeId(isCC ? 'cc' : 'tx'),
        categoriaPrincipale: cat,
        unico: normalizeUnico(r.unico),
        validato: normalizeValidato(r.validato || 'SI'),
        createdAt: new Date().toISOString(),
      };
      delete cleanRow.selected;
      delete cleanRow.isDuplicate;
      delete cleanRow.duplicateReason;
      delete cleanRow.targetLedger;
      delete cleanRow.confidence;

      if (isCC) {
        db.creditCardMovements.unshift(cleanRow);
        addedCC++;
      } else {
        db.transactions.unshift(cleanRow);
        addedTx++;
      }
    }

    db.importHistory.unshift({
      id: makeId('imp'),
      filename,
      type: detectedType,
      importedAt: new Date().toISOString(),
      transactionsCount: addedTx,
      creditCardCount: addedCC,
    });

    writeDb(db);
    res.json({
      addedTx,
      addedCC,
      dictionaries: buildDictionaries(db),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/export/xlsx', (req, res) => {
  const db = readDb();
  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: 'FlowFinance — Movimenti Conto Corrente',
    Author: 'Paolo Scalia',
    Company: 'Paolo Scalia — UnsuspectableStudio',
    Comments: 'Generated by FlowFinance (Proprietary Freeware — All Rights Reserved)',
  };
  const {
    startDate = '',
    endDate = '',
    bankAccountId = '',
    categoriaPrincipale = '',
    sottoCategoria = '',
    controparte = '',
    onlyBank = '',
  } = req.query || {};

  const bankNameMap = new Map((db.bankAccounts || []).map(b => [b.id, b.bankName]));
  const cardNameMap = new Map((db.creditCards || []).map(c => [c.id, c.name]));
  const cpQuery = String(controparte || '').trim().toLowerCase();

  // Compute running balance per bank account chronologically
  const runningBalanceMap = new Map();
  const txByBank = new Map();
  for (const t of db.transactions || []) {
    const bid = t.bankAccountId || '';
    if (!txByBank.has(bid)) txByBank.set(bid, []);
    txByBank.get(bid).push(t);
  }
  for (const [bid, list] of txByBank.entries()) {
    const ba = (db.bankAccounts || []).find(b => b.id === bid);
    let running = Number(ba?.initialBalance || 0);
    const sorted = [...list].sort(
      (a, b) =>
        String(a.data || '').localeCompare(String(b.data || '')) ||
        String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
        String(a.id || '').localeCompare(String(b.id || ''))
    );
    for (const item of sorted) {
      running += Number(item.entrate || 0) - Number(item.uscite || 0);
      runningBalanceMap.set(item.id, Math.round(running * 100) / 100);
    }
  }

  const filteredTx = (db.transactions || [])
    .filter(t => {
      if (startDate && String(t.data || '') < String(startDate)) return false;
      if (endDate && String(t.data || '') > String(endDate)) return false;
      if (bankAccountId && bankAccountId !== 'ALL' && t.bankAccountId !== bankAccountId) return false;
      if (categoriaPrincipale && categoriaPrincipale !== 'ALL' && t.categoriaPrincipale !== categoriaPrincipale) return false;
      if (sottoCategoria && sottoCategoria !== 'ALL' && (t.sottoCategoria || '') !== sottoCategoria) return false;
      if (cpQuery && !String(t.mandanteRicevente || '').toLowerCase().includes(cpQuery)) return false;
      return true;
    })
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

  const txSheetData = filteredTx.map(t => {
    const signedAmount =
      t.type === 'ENTRATA' ? Number(t.entrate || t.amount || 0) : -Math.abs(Number(t.uscite || t.amount || 0));
    return {
      Data: t.data,
      Importo: Math.round(signedAmount * 100) / 100,
      'Saldo Conto Corrente': runningBalanceMap.has(t.id) ? runningBalanceMap.get(t.id) : '',
      Stato: t.validato === 'SI' ? 'Contabilizzato' : 'Previsto',
      'Conto Corrente': bankNameMap.get(t.bankAccountId || '') || '',
      'Categoria Principale': t.categoriaPrincipale || '',
      'Sotto-Categoria': t.sottoCategoria || '',
      Controparte: t.mandanteRicevente || '',
      Tag: t.unico || '',
      Note: t.note || '',
    };
  });

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(txSheetData), 'Movimenti Conto Corrente');

  if (onlyBank !== 'true') {
    const ccSheetData = (db.creditCardMovements || [])
      .filter(c => {
        if (startDate && String(c.data || '') < String(startDate)) return false;
        if (endDate && String(c.data || '') > String(endDate)) return false;
        if (categoriaPrincipale && categoriaPrincipale !== 'ALL' && c.categoriaPrincipale !== categoriaPrincipale) return false;
        if (sottoCategoria && sottoCategoria !== 'ALL' && (c.sottoCategoria || '') !== sottoCategoria) return false;
        if (cpQuery && !String(c.causale || c.mandanteRicevente || '').toLowerCase().includes(cpQuery)) return false;
        return true;
      })
      .map(c => {
        const signedAmount =
          c.type === 'ENTRATA' ? Number(c.entrate || c.amount || 0) : -Math.abs(Number(c.uscite || c.amount || 0));
        return {
          Data: c.data,
          Importo: Math.round(signedAmount * 100) / 100,
          Stato: c.validato === 'SI' ? 'Contabilizzato' : 'Previsto',
          Carta: cardNameMap.get(c.creditCardId || '') || c.cardNumber || '',
          'Categoria Principale': c.categoriaPrincipale || '',
          'Sotto-Categoria': c.sottoCategoria || '',
          Controparte: c.causale || c.mandanteRicevente || '',
          Tag: c.unico || '',
          Note: c.note || '',
        };
      });

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ccSheetData), 'Carte di Credito');
  }

  const outBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="FlowFinance_Movimenti_Export.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(outBuf);
});

app.post('/api/reset-seed', (req, res) => {
  const db = createEmptyDb();
  res.json({
    ok: true,
    transactionsCount: db.transactions.length,
    creditCardCount: db.creditCardMovements.length,
  });
});

function sanitizeBackupSlug(str) {
  return String(str || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

app.get('/api/backups', (req, res) => {
  fs.mkdirSync(backupDir, { recursive: true });
  const files = fs
    .readdirSync(backupDir)
    .filter(f => f.toLowerCase().endsWith('.json'))
    .map(f => {
      const st = fs.statSync(path.join(backupDir, f));
      return {
        filename: f,
        size: st.size,
        createdAt: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ backupDir, files });
});

app.post('/api/backups/create', (req, res) => {
  try {
    fs.mkdirSync(backupDir, { recursive: true });
    const db = readDb();
    const {
      mode = 'fulldb',
      year = '',
      bankAccountId = '',
      creditCardId = '',
      investmentId = '',
    } = req.body || {};

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

    const isFull = mode === 'fulldb' || (!year && !bankAccountId && !creditCardId && !investmentId);
    const tagParts = [];
    let payload;

    if (isFull) {
      tagParts.push('fulldb');
      payload = {
        backupMeta: {
          app: 'FlowFinance',
          author: 'Paolo Scalia (UnsuspectableStudio)',
          license: 'Proprietaria Freeware (All Rights Reserved)',
          mode: 'fulldb',
          createdAt: now.toISOString(),
          filters: {},
        },
        ...db,
      };
    } else {
      if (year) tagParts.push(`year_${Number(year)}`);
      const ba = bankAccountId ? (db.bankAccounts || []).find(b => b.id === bankAccountId) : null;
      if (ba) tagParts.push(`cc_${sanitizeBackupSlug(ba.bankName) || ba.id}`);
      const cc = creditCardId ? (db.creditCards || []).find(c => c.id === creditCardId) : null;
      if (cc) tagParts.push(`card_${sanitizeBackupSlug(cc.name) || cc.id}`);
      const inv = investmentId ? (db.investments || []).find(i => i.id === investmentId) : null;
      if (inv) tagParts.push(`inv_${sanitizeBackupSlug(inv.name) || inv.id}`);
      if (tagParts.length === 0) tagParts.push('filtered');

      const yrNum = year ? Number(year) : null;
      const filteredTx = (db.transactions || []).filter(t => {
        if (yrNum && Number(t.bgtYear) !== yrNum) return false;
        if (bankAccountId && t.bankAccountId !== bankAccountId) return false;
        if (investmentId && t.targetInvestmentId !== investmentId) return false;
        if (creditCardId && !bankAccountId && !investmentId) return false;
        return true;
      });
      const filteredCC = (db.creditCardMovements || []).filter(c => {
        if (yrNum && Number(c.bgtYear) !== yrNum) return false;
        if (creditCardId && c.creditCardId !== creditCardId) return false;
        if (bankAccountId && !creditCardId) {
          const cardObj = (db.creditCards || []).find(card => card.id === c.creditCardId);
          if (!cardObj || cardObj.bankAccountId !== bankAccountId) return false;
        }
        if (investmentId && !creditCardId && !bankAccountId) return false;
        return true;
      });

      payload = {
        backupMeta: {
          app: 'FlowFinance',
          author: 'Paolo Scalia (UnsuspectableStudio)',
          license: 'Proprietaria Freeware (All Rights Reserved)',
          mode: 'filtered',
          createdAt: now.toISOString(),
          filters: {
            year: yrNum,
            bankAccountId: bankAccountId || null,
            creditCardId: creditCardId || null,
            investmentId: investmentId || null,
          },
        },
        transactions: filteredTx,
        creditCardMovements: filteredCC,
        categories: db.categories || [],
        accountingYears: yrNum
          ? (db.accountingYears || []).filter(y => Number(y.year) === yrNum)
          : db.accountingYears || [],
        bankAccounts: ba ? [ba] : db.bankAccounts || [],
        creditCards: cc ? [cc] : db.creditCards || [],
        investments: inv ? [inv] : db.investments || [],
        autoRules: db.autoRules || [],
        settings: db.settings || { currency: 'EUR', thousandsSeparator: '.', language: 'it' },
      };
    }

    const filename = `FlowFinance_Backup_${datePart}_${timePart}_${tagParts.join('_')}.json`;
    const targetPath = path.join(backupDir, filename);
    fs.writeFileSync(targetPath, JSON.stringify(payload, null, 2), 'utf-8');
    res.json({
      filename,
      size: fs.statSync(targetPath).size,
      createdAt: now.toISOString(),
      transactionsCount: (payload.transactions || []).length,
      creditCardCount: (payload.creditCardMovements || []).length,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Errore creazione backup.' });
  }
});

app.get('/api/backups/download/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fpath = path.join(backupDir, safeName);
  if (!fs.existsSync(fpath)) return res.status(404).json({ error: 'Backup non trovato.' });
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(fs.readFileSync(fpath, 'utf-8'));
});

app.delete('/api/backups/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fpath = path.join(backupDir, safeName);
  if (fs.existsSync(fpath)) fs.unlinkSync(fpath);
  res.json({ ok: true });
});

app.post('/api/backups/restore/:filename', (req, res) => {
  try {
    const safeName = path.basename(req.params.filename);
    const fpath = path.join(backupDir, safeName);
    if (!fs.existsSync(fpath)) return res.status(404).json({ error: 'Backup non trovato.' });
    const parsed = JSON.parse(fs.readFileSync(fpath, 'utf-8'));
    const mode = req.body?.mode === 'merge' ? 'merge' : 'replace';

    if (mode === 'replace') {
      const db = readDb();
      db.transactions = Array.isArray(parsed.transactions) ? parsed.transactions : db.transactions;
      db.creditCardMovements = Array.isArray(parsed.creditCardMovements) ? parsed.creditCardMovements : db.creditCardMovements;
      if (Array.isArray(parsed.categories) && parsed.categories.length > 0) db.categories = parsed.categories;
      if (Array.isArray(parsed.bankAccounts) && parsed.backupMeta?.mode === 'fulldb') db.bankAccounts = parsed.bankAccounts;
      if (Array.isArray(parsed.creditCards) && parsed.backupMeta?.mode === 'fulldb') db.creditCards = parsed.creditCards;
      if (Array.isArray(parsed.investments) && parsed.backupMeta?.mode === 'fulldb') db.investments = parsed.investments;
      if (Array.isArray(parsed.accountingYears) && parsed.backupMeta?.mode === 'fulldb') db.accountingYears = parsed.accountingYears;
      writeDb(db);
      return res.json({ ok: true, mode: 'replace' });
    }

    const db = readDb();
    const existingTxIds = new Set((db.transactions || []).map(t => t.id));
    const existingCcIds = new Set((db.creditCardMovements || []).map(c => c.id));
    let added = 0;
    for (const t of parsed.transactions || []) {
      if (!existingTxIds.has(t.id)) {
        db.transactions.push(t);
        added++;
      }
    }
    for (const c of parsed.creditCardMovements || []) {
      if (!existingCcIds.has(c.id)) {
        db.creditCardMovements.push(c);
        added++;
      }
    }
    writeDb(db);
    res.json({ ok: true, mode: 'merge', added });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Errore ripristino backup.' });
  }
});

app.post('/api/backups/import', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nessun file selezionato.' });
    let parsed;
    try {
      parsed = JSON.parse(req.file.buffer.toString('utf-8'));
    } catch {
      return res.status(400).json({ error: 'Il file selezionato non è un JSON valido.' });
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return res.status(400).json({ error: 'Formato file non valido: atteso oggetto JSON di backup FlowFinance.' });
    }

    const hasTx = Array.isArray(parsed.transactions);
    const hasCC = Array.isArray(parsed.creditCardMovements);
    if (!hasTx && !hasCC) {
      return res.status(400).json({
        error: 'File non compatibile con FlowFinance: mancano le sezioni "transactions" e "creditCardMovements".',
      });
    }

    const txList = hasTx ? parsed.transactions : [];
    const ccList = hasCC ? parsed.creditCardMovements : [];
    const sample = txList[0] || ccList[0];
    if (
      sample &&
      (typeof sample !== 'object' ||
        (!sample.data && !sample.id) ||
        (sample.amount === undefined && sample.entrate === undefined && sample.uscite === undefined))
    ) {
      return res.status(400).json({
        error: 'File non compatibile: la struttura dei movimenti non corrisponde al tracciato FlowFinance.',
      });
    }

    const summary = {
      compatible: true,
      filename: req.file.originalname,
      app: parsed.backupMeta?.app || 'FlowFinance',
      mode: parsed.backupMeta?.mode || (parsed.years ? 'annual_backup' : 'standard'),
      createdAt: parsed.backupMeta?.createdAt || parsed.exportedAt || null,
      transactionsCount: txList.length,
      creditCardCount: ccList.length,
      bankAccountsCount: Array.isArray(parsed.bankAccounts) ? parsed.bankAccounts.length : 0,
      creditCardsCount: Array.isArray(parsed.creditCards) ? parsed.creditCards.length : 0,
      investmentsCount: Array.isArray(parsed.investments) ? parsed.investments.length : 0,
      categoriesCount: Array.isArray(parsed.categories) ? parsed.categories.length : 0,
    };

    if (req.query.dryRun === 'true') {
      return res.json(summary);
    }

    const restoreMode = req.query.mode === 'replace' ? 'replace' : 'merge';
    const db = readDb();
    let added = 0;

    if (restoreMode === 'replace') {
      db.transactions = txList;
      db.creditCardMovements = ccList;
      if (Array.isArray(parsed.categories) && parsed.categories.length > 0) db.categories = parsed.categories;
      if (Array.isArray(parsed.bankAccounts)) db.bankAccounts = parsed.bankAccounts;
      if (Array.isArray(parsed.creditCards)) db.creditCards = parsed.creditCards;
      if (Array.isArray(parsed.investments)) db.investments = parsed.investments;
      if (Array.isArray(parsed.accountingYears) && parsed.accountingYears.length > 0) {
        db.accountingYears = parsed.accountingYears;
      }
      if (Array.isArray(parsed.autoRules)) db.autoRules = parsed.autoRules;
      added = txList.length + ccList.length;
    } else {
      const existingTxIds = new Set((db.transactions || []).map(t => t.id));
      const existingCcIds = new Set((db.creditCardMovements || []).map(c => c.id));
      for (const t of txList) {
        if (!existingTxIds.has(t.id)) {
          db.transactions.push(t);
          added++;
        }
      }
      for (const c of ccList) {
        if (!existingCcIds.has(c.id)) {
          db.creditCardMovements.push(c);
          added++;
        }
      }
      if (Array.isArray(parsed.bankAccounts)) {
        const baIds = new Set((db.bankAccounts || []).map(b => b.id));
        for (const ba of parsed.bankAccounts) {
          if (!baIds.has(ba.id)) db.bankAccounts.push(ba);
        }
      }
      if (Array.isArray(parsed.creditCards)) {
        const ccIds = new Set((db.creditCards || []).map(c => c.id));
        for (const card of parsed.creditCards) {
          if (!ccIds.has(card.id)) db.creditCards.push(card);
        }
      }
      if (Array.isArray(parsed.investments)) {
        const invIds = new Set((db.investments || []).map(i => i.id));
        for (const inv of parsed.investments) {
          if (!invIds.has(inv.id)) db.investments.push(inv);
        }
      }
    }

    writeDb(db);
    res.json({ ok: true, mode: restoreMode, added, ...summary });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Errore importazione backup.' });
  }
});

app.get('/api/manual/:lang', (req, res) => {
  const isEn = req.params.lang === 'en';
  const fname = isEn ? 'USER_MANUAL.md' : 'MANUALE_UTENTE.md';
  const fpath = path.join(rootDir, 'docs', fname);
  if (!fs.existsSync(fpath)) {
    return res.status(404).send('Manuale non trovato.');
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(fs.readFileSync(fpath, 'utf-8'));
});

app.get('/api/license', (req, res) => {
  const fpath = path.join(rootDir, 'docs', 'LICENSE.txt');
  if (!fs.existsSync(fpath)) return res.status(404).send('Licenza non trovata.');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(fs.readFileSync(fpath, 'utf-8'));
});

app.get('/api/privacy', (req, res) => {
  const fpath = path.join(rootDir, 'docs', 'PRIVACY_POLICY.txt');
  if (!fs.existsSync(fpath)) return res.status(404).send('Privacy Policy non trovata.');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(fs.readFileSync(fpath, 'utf-8'));
});

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

app.get('/api/updates/check', async (req, res) => {
  const currentVersion = String(req.query.current || '1.0.5').replace(/^v/i, '');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const ghRes = await fetch('https://api.github.com/repos/UnsuspectableStudio/FlowFinance/releases/latest', {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'FlowFinance-Updater',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!ghRes.ok) {
      return res.json({ hasUpdate: false, currentVersion, offline: true });
    }
    const rel = await ghRes.json();
    const latestVersion = String(rel.tag_name || '').replace(/^v/i, '');
    const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const exeAsset =
      assets.find(a => /setup.*\.exe$/i.test(a.name)) ||
      assets.find(a => /\.exe$/i.test(a.name)) ||
      assets[0];
    return res.json({
      hasUpdate,
      currentVersion,
      latestVersion,
      releaseUrl: rel.html_url || 'https://github.com/UnsuspectableStudio/FlowFinance/releases/latest',
      downloadUrl: exeAsset?.browser_download_url || '',
      assetName: exeAsset?.name || '',
      releaseNotes: rel.body || '',
    });
  } catch {
    return res.json({ hasUpdate: false, currentVersion, offline: true });
  }
});

app.post('/api/updates/download-and-run', async (req, res) => {
  const downloadUrl = String(req.body?.downloadUrl || '');
  const rawName = String(req.body?.assetName || 'FlowFinance-Setup.exe');
  const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_') || 'FlowFinance-Setup.exe';
  if (
    !downloadUrl.startsWith('https://github.com/UnsuspectableStudio/FlowFinance/') &&
    !downloadUrl.startsWith('https://objects.githubusercontent.com/')
  ) {
    return res.status(400).json({ error: 'URL di aggiornamento non valido.' });
  }
  try {
    const dlRes = await fetch(downloadUrl, {
      headers: { 'User-Agent': 'FlowFinance-Updater' },
    });
    if (!dlRes.ok) {
      return res.status(502).json({ error: `Download fallito (HTTP ${dlRes.status})` });
    }
    const buf = Buffer.from(await dlRes.arrayBuffer());
    const destPath = path.join(os.tmpdir(), safeName);
    fs.writeFileSync(destPath, buf);
    const child = spawn(destPath, [], { detached: true, stdio: 'ignore' });
    child.unref();
    return res.json({ ok: true, path: destPath });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Errore durante il download dell\'aggiornamento.' });
  }
});

const distDir = path.join(rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, '127.0.0.1', () => {
  console.log(`FlowFinance API server running on http://127.0.0.1:${PORT}`);
});
