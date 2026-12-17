import XLSX from 'xlsx';
import crypto from 'crypto';
import {
  parseAnyDate,
  parseNumber,
  normalizeValidato,
  normalizeCategoria,
  normalizeUnico,
  resolveCategoryFromLegacy,
  computeDatePeriod,
  mergeNotes,
  decodeHtmlEntities,
  suggestClassification,
  buildHistoricalIndex,
  daysDiff,
} from './utils.js';

export function makeId(prefix = 'tx') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * Parse Master Workbook (.xlsm / .xlsx) into separated Conto vs Carta di Credito,
 * removing Data Budget and Origine/Conto by porting Origine -> Categoria Principale.
 */
export function parseMasterWorkbook(workbook, { maxYear = 2026 } = {}) {
  const ws = workbook.Sheets['Transazioni'];
  if (!ws) throw new Error('Sheet "Transazioni" non trovato nel file.');

  const rows = XLSX.utils.sheet_to_json(ws, { range: 10, defval: null });
  const transactions = [];
  const creditCardMovements = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const entrate = parseNumber(r['Entrate']);
    const uscite = parseNumber(r['Uscite']);
    if (entrate === 0 && uscite === 0 && !r['Categoria Principale'] && !r['Origine']) continue;

    const rawOrigine = String(r['Origine'] || '').trim();
    const isCC = rawOrigine.toLowerCase() === 'carta di credito';
    const isBgtAnnual = rawOrigine.toUpperCase() === 'BGT' || Number(r['Mese BGT']) === 13;

    // Single date (prefer Data Registrazione, fallback Data BUDGET)
    const data = parseAnyDate(r['Data Registrazione']) || parseAnyDate(r['Data BUDGET']);
    if (!data) continue;

    const period = computeDatePeriod(data, { isBgtAnnual, isCreditCard: isCC });
    const explicitBgtYear = Number(r['Anno Assegnazione BGT']);
    const effectiveYear = explicitBgtYear || period.bgtYear;

    if (maxYear && (effectiveYear > maxYear || period.year > maxYear)) {
      continue;
    }

    const validato = normalizeValidato(r['Validato']);
    const idType =
      entrate !== 0 && uscite === 0
        ? 'ENTRATA'
        : uscite !== 0
        ? 'USCITA'
        : r['ID'] === 'ENTRATA'
        ? 'ENTRATA'
        : 'USCITA';

    const noteSpesa = r['NOTE SPESA'] ? decodeHtmlEntities(String(r['NOTE SPESA'])) : '';
    const note1 = r['NOTE 1'] ? decodeHtmlEntities(String(r['NOTE 1'])) : '';
    const rawNote = r['NOTE'] ? decodeHtmlEntities(String(r['NOTE'])) : '';
    const unifiedNote = mergeNotes(note1, rawNote);
    const categoriaPrincipale = resolveCategoryFromLegacy(rawOrigine, r['Categoria Principale']);

    const baseRecord = {
      id: makeId(isCC ? 'cc' : 'tx'),
      type: idType,
      entrate,
      uscite,
      validato,
      data,
      isBgtAnnual,
      regMonth: period.month,
      regYear: period.year,
      bgtMonth: Number(r['Mese BGT']) || period.bgtMonth,
      bgtYear: effectiveYear,
      categoriaPrincipale,
      unico: normalizeUnico(r['UNICO']),
      noteSpesa,
      mandanteRicevente: r['Mandante Ricevente'] ? decodeHtmlEntities(String(r['Mandante Ricevente'])) : '',
      ricorrente: Boolean(
        r['Ricorrente'] === true ||
          String(r['Ricorrente']).toUpperCase() === 'TRUE' ||
          String(r['Ricorrente']).toUpperCase() === 'X'
      ),
      note: unifiedNote || noteSpesa,
      sourceFile: 'Master Workbook',
      createdAt: new Date().toISOString(),
    };

    if (isCC) {
      const cardMatch = `${noteSpesa} ${unifiedNote}`.match(/\b(5\d{15}|4\d{15})\b/);
      creditCardMovements.push({
        ...baseRecord,
        cardNumber: cardMatch ? cardMatch[1] : '5364236400033394',
        causale: noteSpesa || baseRecord.mandanteRicevente || unifiedNote || 'Movimento Carta',
        isSettlement: /mese precedente/i.test(noteSpesa),
        settlementAmount: /mese precedente/i.test(noteSpesa) ? Math.max(entrate, uscite) : 0,
      });
    } else {
      transactions.push(baseRecord);
    }
  }

  const funds = [];
  if (workbook.Sheets['PAC-FONDI']) {
    const pacMatrix = XLSX.utils.sheet_to_json(workbook.Sheets['PAC-FONDI'], { header: 1, defval: null });
    const hIdx = pacMatrix.findIndex(r => r && r.some(c => String(c || '').trim() === 'FONDO'));
    if (hIdx >= 0) {
      const hdr = pacMatrix[hIdx].map(c => String(c || '').trim());
      const idx = name => hdr.indexOf(name);
      for (let i = hIdx + 1; i < pacMatrix.length; i++) {
        const pr = pacMatrix[i];
        if (!pr) continue;
        const ccVal = String(pr[idx('CC')] || '').trim();
        const fondoVal = String(pr[idx('FONDO')] || '').trim();
        if (!ccVal || ccVal === 'Total') continue;
        funds.push({
          cc: ccVal,
          fondo: fondoVal || ccVal,
          actual: parseNumber(pr[idx('ACTUAL')]),
          fullForecast: parseNumber(pr[idx('Full Forecast')]),
          forecastAtDate: parseNumber(pr[idx('Forecast at Date')]),
          actualBbva: parseNumber(pr[idx('ACTUAL BBVA')]),
          forecastBbva: parseNumber(pr[idx('FORECAST')]),
          status: pr[idx('STATUS')] ? String(pr[idx('STATUS')]).trim() : '-',
        });
      }
    }
  }

  const payrollSnapshots = {};
  if (workbook.Sheets['SPENDING CURVE']) {
    const sc = XLSX.utils.sheet_to_json(workbook.Sheets['SPENDING CURVE'], { header: 1, defval: null });
    const yearCell = sc[1]?.[1];
    const row14 = sc[13];
    if (yearCell && row14 && String(row14[1] || '').includes('PayRoll')) {
      const yr = Number(yearCell);
      if (!maxYear || yr <= maxYear) {
        payrollSnapshots[yr] = {};
        for (let m = 1; m <= 12; m++) {
          const val = parseNumber(row14[m + 1]);
          if (val !== 0) payrollSnapshots[yr][m] = val;
        }
      }
    }
  }

  return { transactions, creditCardMovements, funds, payrollSnapshots };
}

export function parseImportBuffer(buffer, filename, existingDb, forcedType = 'auto') {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const historicalIndex = buildHistoricalIndex(existingDb.transactions || [], existingDb.creditCardMovements || []);

  if (forcedType === 'master' || (forcedType === 'auto' && wb.SheetNames.includes('Transazioni'))) {
    const parsed = parseMasterWorkbook(wb, { maxYear: 9999 });
    const rows = [
      ...parsed.transactions.map(t => ({ ...t, targetLedger: 'transactions' })),
      ...parsed.creditCardMovements.map(c => ({ ...c, targetLedger: 'credit_card' })),
    ];
    return markDuplicates(rows, 'master', filename, existingDb);
  }

  const firstSheetName = wb.SheetNames[0];
  const ws = wb.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

  let headerIdx = -1;
  let detectedType = forcedType;

  for (let i = 0; i < Math.min(rawMatrix.length, 20); i++) {
    const rowStr = (rawMatrix[i] || []).map(c => String(c || '').trim().toLowerCase());
    if (rowStr.includes('parola chiave') && rowStr.includes('importo') && rowStr.includes('disponibile')) {
      headerIdx = i;
      if (detectedType === 'auto') detectedType = 'bbva_bank';
      break;
    }
    if (rowStr.includes('carta') && rowStr.includes('causale') && rowStr.includes('importo')) {
      headerIdx = i;
      if (detectedType === 'auto') detectedType = 'bbva_cc';
      break;
    }
    if (rowStr.includes('data') && rowStr.includes('importo')) {
      headerIdx = i;
      if (detectedType === 'auto') detectedType = rowStr.includes('carta') ? 'bbva_cc' : 'bbva_bank';
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error('Formato file non riconosciuto. Carica un export BBVA Banca, BBVA Carta di Credito o un file con foglio Transazioni.');
  }

  const headers = rawMatrix[headerIdx].map(h => String(h || '').trim());
  const colIdx = name => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());

  const rows = [];

  if (detectedType === 'bbva_bank') {
    const idxData = colIdx('Data') >= 0 ? colIdx('Data') : colIdx('Data valuta');
    const idxDataVal = colIdx('Data valuta');
    const idxParola = colIdx('Parola chiave');
    const idxMov = colIdx('Movimento');
    const idxImporto = colIdx('Importo');
    const idxDisp = colIdx('Disponibile');
    const idxOss = colIdx('Osservazioni');

    for (let i = headerIdx + 1; i < rawMatrix.length; i++) {
      const r = rawMatrix[i];
      if (!r || r.every(c => c === null || c === '')) continue;

      const dateIso = parseAnyDate(r[idxData]) || parseAnyDate(r[idxDataVal]);
      if (!dateIso) continue;

      const amount = parseNumber(r[idxImporto]);
      if (amount === 0) continue;

      const parola = decodeHtmlEntities(String(r[idxParola] || ''));
      const movimento = decodeHtmlEntities(String(r[idxMov] || ''));
      const osservazioni = decodeHtmlEntities(String(r[idxOss] || ''));
      const disponibile = idxDisp >= 0 ? parseNumber(r[idxDisp]) : null;

      const combinedText = `${parola} | ${movimento} | ${osservazioni}`;
      const suggestion = suggestClassification(combinedText, amount, historicalIndex, existingDb.autoRules || []);
      const period = computeDatePeriod(dateIso, { isCreditCard: false });

      const isEntrata = amount > 0;
      rows.push({
        id: makeId('tx'),
        targetLedger: 'transactions',
        type: isEntrata ? 'ENTRATA' : 'USCITA',
        entrate: isEntrata ? Math.abs(amount) : 0,
        uscite: isEntrata ? 0 : Math.abs(amount),
        validato: 'SI',
        data: dateIso,
        isBgtAnnual: false,
        regMonth: period.month,
        regYear: period.year,
        bgtMonth: period.bgtMonth,
        bgtYear: period.bgtYear,
        categoriaPrincipale: normalizeCategoria(suggestion.categoriaPrincipale),
        unico: normalizeUnico(suggestion.unico),
        noteSpesa: suggestion.noteSpesa || movimento || parola,
        mandanteRicevente: suggestion.mandanteRicevente || parola,
        ricorrente: suggestion.ricorrente,
        note: [parola, movimento, osservazioni].filter(Boolean).filter((v, idx, arr) => arr.indexOf(v) === idx).join(' · '),
        disponibile,
        isCardSettlement: suggestion.isCardSettlement,
        confidence: suggestion.confidence,
        sourceFile: filename,
      });
    }
  } else if (detectedType === 'bbva_cc') {
    const idxData = colIdx('Data');
    const idxCarta = colIdx('Carta');
    const idxCausale = colIdx('Causale');
    const idxImporto = colIdx('Importo');

    for (let i = headerIdx + 1; i < rawMatrix.length; i++) {
      const r = rawMatrix[i];
      if (!r || r.every(c => c === null || c === '')) continue;

      const dateIso = parseAnyDate(r[idxData]);
      if (!dateIso) continue;

      const amount = parseNumber(r[idxImporto]);
      if (amount === 0) continue;

      const cardNumber = String(r[idxCarta] || '5364236400033394').trim();
      const causale = decodeHtmlEntities(String(r[idxCausale] || ''));

      const suggestion = suggestClassification(causale, amount, historicalIndex, existingDb.autoRules || []);
      const period = computeDatePeriod(dateIso, { isCreditCard: true });

      const isSettlement = /ricevuta mese precedente|ricevuta precedente/i.test(causale);
      const isPositive = amount > 0;

      rows.push({
        id: makeId('cc'),
        targetLedger: 'credit_card',
        cardNumber,
        causale,
        type: isPositive ? 'ENTRATA' : 'USCITA',
        entrate: isPositive && !isSettlement ? Math.abs(amount) : 0,
        uscite: isPositive ? (isSettlement ? 0 : -Math.abs(amount)) : Math.abs(amount),
        settlementAmount: isSettlement ? Math.abs(amount) : 0,
        isSettlement,
        validato: 'SI',
        data: dateIso,
        isBgtAnnual: false,
        regMonth: period.month,
        regYear: period.year,
        bgtMonth: period.bgtMonth,
        bgtYear: period.bgtYear,
        categoriaPrincipale: normalizeCategoria(suggestion.categoriaPrincipale),
        unico: normalizeUnico(suggestion.unico),
        noteSpesa: suggestion.noteSpesa || causale,
        mandanteRicevente: suggestion.mandanteRicevente || causale,
        ricorrente: suggestion.ricorrente,
        note: causale,
        confidence: suggestion.confidence,
        sourceFile: filename,
      });
    }
  }

  return markDuplicates(rows, detectedType, filename, existingDb);
}

function markDuplicates(rows, detectedType, filename, existingDb) {
  const existingTx = existingDb.transactions || [];
  const existingCC = existingDb.creditCardMovements || [];

  const enriched = rows.map(row => {
    const pool = row.targetLedger === 'credit_card' ? existingCC : existingTx;
    const rowAmt = row.isSettlement ? row.settlementAmount : (row.type === 'ENTRATA' ? row.entrate : row.uscite);

    const dup = pool.find(ex => {
      const exAmt = ex.isSettlement ? ex.settlementAmount : (ex.type === 'ENTRATA' ? ex.entrate : ex.uscite);
      if (Math.abs(Math.abs(exAmt) - Math.abs(rowAmt)) > 0.02) return false;
      if (daysDiff(ex.data, row.data) > 2) return false;
      return true;
    });

    return {
      ...row,
      isDuplicate: Boolean(dup),
      duplicateReason: dup ? `Match con voce esistente (${dup.data} · ${dup.noteSpesa || dup.causale || dup.mandanteRicevente})` : null,
      selected: !dup,
    };
  });

  return {
    detectedType,
    filename,
    totalRows: enriched.length,
    duplicateCount: enriched.filter(r => r.isDuplicate).length,
    newCount: enriched.filter(r => !r.isDuplicate).length,
    rows: enriched,
  };
}
