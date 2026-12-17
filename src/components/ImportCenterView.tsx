import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  CreditCard,
  Building2,
  AlertTriangle,
  CheckCircle2,
  History,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AutoRule,
  BankAccount,
  CategoryItem,
  CreditCardConfig,
  Dictionaries,
  ImportHistoryItem,
  ImportPreviewRow,
  ValidatoStatus,
} from '../types';
import { formatDateIT, formatEUR } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';

interface Props {
  dictionaries: Dictionaries;
  categories?: CategoryItem[];
  autoRules?: AutoRule[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  importHistory: ImportHistoryItem[];
  onImportCommitted: () => Promise<void>;
}

interface InspectedSheet {
  name: string;
  rows: string[][];
}

type DateFormatMode = 'auto' | 'dmy' | 'ymd' | 'mdy';
type DecimalMode = 'auto' | 'comma' | 'dot';
type AmountMode = 'single' | 'split';

function parseFlexibleDate(raw: string, mode: DateFormatMode): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);

  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (m) {
    let a = Number(m[1]);
    let b = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    let day = a;
    let month = b;
    if (mode === 'mdy' || (mode === 'auto' && b > 12 && a <= 12)) {
      month = a;
      day = b;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

function parseFlexibleNumber(raw: string, mode: DecimalMode): number {
  let s = String(raw || '').replace(/[^\d.,\-+]/g, '').trim();
  if (!s) return 0;
  if (mode === 'comma') {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (mode === 'dot') {
    s = s.replace(/,/g, '');
  } else {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function guessColumnIndex(headers: string[], patterns: RegExp[]): number {
  for (const p of patterns) {
    const idx = headers.findIndex(h => p.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

export const ImportCenterView: React.FC<Props> = ({
  dictionaries,
  categories = [],
  autoRules = [],
  bankAccounts,
  creditCards,
  importHistory,
  onImportCommitted,
}) => {
  const { tr, tc } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [filename, setFilename] = useState<string>('');
  const [sheets, setSheets] = useState<InspectedSheet[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerRowIdx, setHeaderRowIdx] = useState(0);

  // Target & Mapping
  const [targetLedger, setTargetLedger] = useState<'transactions' | 'credit_card'>('transactions');
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>(bankAccounts[0]?.id || '');
  const [selectedCreditCardId, setSelectedCreditCardId] = useState<string>(creditCards[0]?.id || '');
  const [defaultValidato, setDefaultValidato] = useState<ValidatoStatus>('SI');
  const [dateFormat, setDateFormat] = useState<DateFormatMode>('auto');
  const [decimalMode, setDecimalMode] = useState<DecimalMode>('auto');
  const [amountMode, setAmountMode] = useState<AmountMode>('single');
  const [invertSign, setInvertSign] = useState(false);

  const [colDate, setColDate] = useState<number>(0);
  const [colDesc, setColDesc] = useState<number>(1);
  const [colAmount, setColAmount] = useState<number>(2);
  const [colEntrate, setColEntrate] = useState<number>(-1);
  const [colUscite, setColUscite] = useState<number>(-1);
  const [colCategory, setColCategory] = useState<number>(-1);
  const [colSubCategory, setColSubCategory] = useState<number>(-1);
  const [colTag, setColTag] = useState<number>(-1);
  const [colStatus, setColStatus] = useState<number>(-1);
  const [colNotes, setColNotes] = useState<number>(-1);
  const [applyAutoRules, setApplyAutoRules] = useState<boolean>(true);
  const [defaultTag, setDefaultTag] = useState<string>('');

  const [excludedIdx, setExcludedIdx] = useState<Set<number>>(new Set());
  const [rowOverrides, setRowOverrides] = useState<Record<number, Partial<ImportPreviewRow>>>({});

  const currentSheet = sheets[sheetIdx] || null;
  const headers = useMemo(() => {
    if (!currentSheet) return [];
    return (currentSheet.rows[headerRowIdx] || []).map((h, i) => h || `Colonna ${i + 1}`);
  }, [currentSheet, headerRowIdx]);

  const applyAutoMapping = (hdrs: string[]) => {
    const dIdx = guessColumnIndex(hdrs, [/data/i, /date/i, /valuta/i, /contabile/i]);
    const descIdx = guessColumnIndex(hdrs, [/descriz/i, /causale/i, /dettagli/i, /controparte/i, /beneficiar/i, /merchant/i, /esercente/i]);
    const entIdx = guessColumnIndex(hdrs, [/entrat/i, /avere/i, /credit/i, /accredit/i]);
    const uscIdx = guessColumnIndex(hdrs, [/uscit/i, /dare/i, /debit/i, /addebit/i]);
    const amtIdx = guessColumnIndex(hdrs, [/importo/i, /amount/i, /valore/i, /saldo/i]);
    const catIdx = guessColumnIndex(hdrs, [/categor/i]);
    const subIdx = guessColumnIndex(hdrs, [/sotto/i, /sub/i]);
    const tagIdx = guessColumnIndex(hdrs, [/\btag\b/i, /unico/i, /etichett/i]);
    const statusIdx = guessColumnIndex(hdrs, [/stato/i, /status/i, /validat/i]);
    const noteIdx = guessColumnIndex(hdrs, [/note/i, /memo/i, /riferiment/i]);

    setColDate(dIdx >= 0 ? dIdx : 0);
    setColDesc(descIdx >= 0 ? descIdx : Math.min(1, hdrs.length - 1));
    if (entIdx >= 0 && uscIdx >= 0 && entIdx !== uscIdx) {
      setAmountMode('split');
      setColEntrate(entIdx);
      setColUscite(uscIdx);
    } else {
      setAmountMode('single');
      setColAmount(amtIdx >= 0 ? amtIdx : Math.min(2, hdrs.length - 1));
    }
    setColCategory(catIdx);
    setColSubCategory(subIdx);
    setColTag(tagIdx);
    setColStatus(statusIdx);
    setColNotes(noteIdx);
  };

  const handleFileUpload = async (file: File) => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/import/inspect', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore lettura file');
      setFilename(data.filename || file.name);
      setSheets(data.sheets || []);
      setSheetIdx(0);
      setHeaderRowIdx(0);
      setExcludedIdx(new Set());
      setRowOverrides({});
      const firstHeaders = (data.sheets?.[0]?.rows?.[0] || []).map((h: string, i: number) => h || `Colonna ${i + 1}`);
      applyAutoMapping(firstHeaders);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const parsedRows = useMemo<ImportPreviewRow[]>(() => {
    if (!currentSheet) return [];
    const dataRows = currentSheet.rows.slice(headerRowIdx + 1);
    const out: ImportPreviewRow[] = [];

    dataRows.forEach((raw, i) => {
      const dateIso = parseFlexibleDate(raw[colDate] || '', dateFormat);
      if (!dateIso) return;

      let entrate = 0;
      let uscite = 0;
      if (amountMode === 'single') {
        let val = parseFlexibleNumber(raw[colAmount] || '', decimalMode);
        if (invertSign) val = -val;
        if (val >= 0) entrate = val;
        else uscite = Math.abs(val);
      } else {
        entrate = Math.abs(parseFlexibleNumber(raw[colEntrate] || '', decimalMode));
        uscite = Math.abs(parseFlexibleNumber(raw[colUscite] || '', decimalMode));
      }

      if (entrate === 0 && uscite === 0) return;

      const d = new Date(`${dateIso}T00:00:00`);
      const regMonth = d.getMonth() + 1;
      const regYear = d.getFullYear();
      const desc = String(raw[colDesc] || '').trim() || 'Movimento importato';
      const notes = colNotes >= 0 ? String(raw[colNotes] || '').trim() : '';
      let cat = colCategory >= 0 ? String(raw[colCategory] || '').trim() : '';
      let subCat = colSubCategory >= 0 ? String(raw[colSubCategory] || '').trim() : '';
      let tagVal = colTag >= 0 ? String(raw[colTag] || '').trim() : '';

      let rowStatus: ValidatoStatus = defaultValidato;
      if (colStatus >= 0) {
        const rawSt = String(raw[colStatus] || '').trim().toLowerCase();
        if (rawSt.includes('prev') || rawSt === 'no' || rawSt === 'forecast') rowStatus = 'NO';
        else if (rawSt.includes('contab') || rawSt === 'si' || rawSt === 'booked') rowStatus = 'SI';
      }

      if (applyAutoRules && autoRules.length > 0) {
        const hay = `${desc} ${notes}`.toLowerCase();
        const matchedRule = autoRules.find(r => r.keyword && hay.includes(r.keyword.toLowerCase()));
        if (matchedRule) {
          if (!cat && matchedRule.categoriaPrincipale) cat = matchedRule.categoriaPrincipale;
          if (!subCat && matchedRule.sottoCategoria) subCat = matchedRule.sottoCategoria;
          if (!tagVal && matchedRule.unico) tagVal = matchedRule.unico;
        }
      }
      if (!cat) cat = 'Da Categorizzare';
      if (!tagVal && defaultTag.trim()) tagVal = defaultTag.trim();

      const base: ImportPreviewRow = {
        id: `imp-${i}`,
        targetLedger,
        type: entrate > 0 ? 'ENTRATA' : 'USCITA',
        entrate,
        uscite,
        validato: rowStatus,
        data: dateIso,
        regMonth,
        regYear,
        bgtMonth: regMonth,
        bgtYear: regYear,
        categoriaPrincipale: cat,
        sottoCategoria: subCat,
        unico: tagVal,
        noteSpesa: '',
        mandanteRicevente: desc,
        ricorrente: false,
        note: notes,
        bankAccountId: targetLedger === 'transactions' ? selectedBankAccountId || undefined : undefined,
        creditCardId: targetLedger === 'credit_card' ? selectedCreditCardId || undefined : undefined,
        cardNumber: targetLedger === 'credit_card' ? (creditCards.find(c => c.id === selectedCreditCardId)?.cardNumber || '') : '',
        causale: targetLedger === 'credit_card' ? desc : '',
        selected: !excludedIdx.has(i),
        isDuplicate: false,
        duplicateReason: null,
        confidence: 'high',
        ...rowOverrides[i],
      };
      out.push(base);
    });

    return out;
  }, [
    currentSheet,
    headerRowIdx,
    colDate,
    colDesc,
    colAmount,
    colEntrate,
    colUscite,
    colCategory,
    colSubCategory,
    colTag,
    colStatus,
    colNotes,
    applyAutoRules,
    autoRules,
    defaultTag,
    dateFormat,
    decimalMode,
    amountMode,
    invertSign,
    targetLedger,
    selectedBankAccountId,
    selectedCreditCardId,
    creditCards,
    defaultValidato,
    excludedIdx,
    rowOverrides,
  ]);

  const selectedRows = useMemo(() => parsedRows.filter(r => r.selected), [parsedRows]);
  const totals = useMemo(() => {
    const ent = selectedRows.reduce((s, r) => s + r.entrate, 0);
    const usc = selectedRows.reduce((s, r) => s + r.uscite, 0);
    return { ent, usc, net: ent - usc };
  }, [selectedRows]);

  const handleCommit = async () => {
    if (selectedRows.length === 0) return;
    setCommitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: selectedRows,
          filename: filename || 'Importazione',
          detectedType: targetLedger === 'credit_card' ? 'Carta di Credito (Generico)' : 'Conto Corrente (Generico)',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore importazione');
      setSuccessMsg(`Importati ${data.addedTx} movimenti di conto e ${data.addedCC} movimenti carta di credito.`);
      setSheets([]);
      setFilename('');
      await onImportCommitted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dark Fintech Import Header + File Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-6 text-white shadow-sm border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                {tr('Importa Excel / CSV', 'Import Excel / CSV')}
              </h2>
              <p className="text-xs text-slate-400">
                {tr(
                  "Abbina le colonne del tuo estratto conto e applica le regole automatiche di categorizzazione e Tag.",
                  'Map columns from your bank statement and apply automatic categorization and tagging rules.'
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,.xlsm"
              className="hidden"
              onChange={e => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
                e.currentTarget.value = '';
              }}
            />
            {currentSheet && (
              <button
                type="button"
                onClick={handleCommit}
                disabled={committing || selectedRows.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-400 disabled:opacity-50 transition"
              >
                <CheckCircle2 className="h-4 w-4" />
                {committing
                  ? tr('Importazione...', 'Importing...')
                  : tr(`Importa ${selectedRows.length} Movimenti`, `Import ${selectedRows.length} Rows`)}
              </button>
            )}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
                currentSheet
                  ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-indigo-500 text-white hover:bg-indigo-400 shadow-xs'
              }`}
            >
              <Upload className="h-4 w-4" />
              {loading
                ? tr('Lettura file...', 'Reading file...')
                : currentSheet
                  ? tr('Cambia file', 'Change file')
                  : tr('Seleziona File (CSV / Excel)', 'Select File (CSV / Excel)')}
            </button>
          </div>
        </div>

        {currentSheet && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-800/70 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white truncate">{filename}</span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    {parsedRows.length} righe rilevate
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Foglio attivo: <strong className="text-slate-200">{currentSheet.name}</strong> &bull; {selectedRows.length} selezionate per l&apos;importazione
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span className="text-emerald-300 font-semibold">+{formatEUR(totals.ent)}</span>
              <span className="text-rose-300 font-semibold">-{formatEUR(totals.usc)}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {currentSheet && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
              <span>Configurazione & Mappatura Colonne — {filename}</span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Destinazione</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetLedger('transactions')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                      targetLedger === 'transactions' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" /> Conto
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetLedger('credit_card')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                      targetLedger === 'credit_card' ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" /> Carta
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {targetLedger === 'transactions' ? 'Conto Corrente' : 'Carta di Credito'}
                </label>
                {targetLedger === 'transactions' ? (
                  <select
                    value={selectedBankAccountId}
                    onChange={e => setSelectedBankAccountId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">-- Nessun conto specifico --</option>
                    {bankAccounts.map(a => (
                      <option key={a.id} value={a.id}>{a.bankName} ({a.accountHolder})</option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={selectedCreditCardId}
                    onChange={e => setSelectedCreditCardId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">-- Nessuna carta specifica --</option>
                    {creditCards.map(c => (
                      <option key={c.id} value={c.id}>{c.name} ({c.cardNumber})</option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Foglio / Riga Intestazione</label>
                <div className="flex gap-2">
                  <select
                    value={sheetIdx}
                    onChange={e => {
                      const idx = Number(e.target.value);
                      setSheetIdx(idx);
                      setHeaderRowIdx(0);
                      applyAutoMapping((sheets[idx]?.rows?.[0] || []).map((h, i) => h || `Colonna ${i + 1}`));
                    }}
                    className="w-1/2 rounded-lg border border-slate-200 px-2 py-2 text-xs"
                  >
                    {sheets.map((s, i) => (
                      <option key={s.name} value={i}>{s.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, currentSheet.rows.length - 2)}
                    value={headerRowIdx}
                    onChange={e => {
                      const r = Math.max(0, Number(e.target.value));
                      setHeaderRowIdx(r);
                      applyAutoMapping((currentSheet.rows[r] || []).map((h, i) => h || `Colonna ${i + 1}`));
                    }}
                    className="w-1/2 rounded-lg border border-slate-200 px-2 py-2 text-xs"
                    title="Indice riga intestazione (0 = prima riga)"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Stato Predefinito</label>
                <select
                  value={defaultValidato}
                  onChange={e => setDefaultValidato(e.target.value as ValidatoStatus)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="SI">Contabilizzato</option>
                  <option value="NO">Previsto</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-5 border-t border-slate-100 pt-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Data *</label>
                <select value={colDate} onChange={e => setColDate(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Descrizione *</label>
                <select value={colDesc} onChange={e => setColDesc(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Modalità Importo</label>
                <select value={amountMode} onChange={e => setAmountMode(e.target.value as AmountMode)} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  <option value="single">Colonna Unica (+/-)</option>
                  <option value="split">Entrate / Uscite Separate</option>
                </select>
              </div>
              {amountMode === 'single' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Importo *</label>
                  <select value={colAmount} onChange={e => setColAmount(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                    {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Entrate</label>
                    <select value={colEntrate} onChange={e => setColEntrate(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                      <option value={-1}>-- Nessuna --</option>
                      {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Uscite</label>
                    <select value={colUscite} onChange={e => setColUscite(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                      <option value={-1}>-- Nessuna --</option>
                      {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Categoria (opz.)</label>
                <select value={colCategory} onChange={e => setColCategory(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  <option value={-1}>-- Nessuna --</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Sotto-Categoria (opz.)</label>
                <select value={colSubCategory} onChange={e => setColSubCategory(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  <option value={-1}>-- Nessuna --</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Tag (opz.)</label>
                <select value={colTag} onChange={e => setColTag(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  <option value={-1}>-- Nessuna --</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Colonna Stato (opz.)</label>
                <select value={colStatus} onChange={e => setColStatus(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs">
                  <option value={-1}>-- Nessuna --</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
              <div className="lg:col-span-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <label className="flex items-center gap-2">
                  <span>Formato Data:</span>
                  <select value={dateFormat} onChange={e => setDateFormat(e.target.value as DateFormatMode)} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
                    <option value="auto">Auto</option>
                    <option value="dmy">DD/MM/YYYY</option>
                    <option value="ymd">YYYY-MM-DD</option>
                    <option value="mdy">MM/DD/YYYY</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <span>Decimali:</span>
                  <select value={decimalMode} onChange={e => setDecimalMode(e.target.value as DecimalMode)} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
                    <option value="auto">Auto</option>
                    <option value="comma">Virgola (,)</option>
                    <option value="dot">Punto (.)</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={invertSign} onChange={e => setInvertSign(e.target.checked)} />
                  <span>Inverti Segno</span>
                </label>
                <label className="flex items-center gap-2">
                  <span>Colonna Note:</span>
                  <select value={colNotes} onChange={e => setColNotes(Number(e.target.value))} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
                    <option value={-1}>-- Nessuna --</option>
                    {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </select>
                </label>
              </div>

              {/* Auto-Categorizzazione Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Auto-Categorizzazione</span>
                  <button
                    type="button"
                    onClick={() => setApplyAutoRules(v => !v)}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                      applyAutoRules
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {applyAutoRules ? `Regole attive (${autoRules.length})` : 'Disattivata'}
                  </button>
                </div>
                {applyAutoRules && autoRules.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-16 overflow-y-auto">
                    {autoRules.slice(0, 6).map(rule => (
                      <span
                        key={rule.id}
                        className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] text-slate-700"
                      >
                        <strong>{rule.keyword}</strong>
                        <span className="text-slate-400">&rarr;</span>
                        <span className="text-indigo-700 font-medium">{rule.categoriaPrincipale || rule.unico}</span>
                      </span>
                    ))}
                  </div>
                )}
                <label className="flex items-center justify-between gap-2 text-xs text-slate-600 pt-1">
                  <span>Tag Predefinito:</span>
                  <input
                    type="text"
                    value={defaultTag}
                    onChange={e => setDefaultTag(e.target.value)}
                    placeholder="Es. PERSONALE"
                    className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm">
                <span className="font-semibold text-slate-900">Anteprima ({selectedRows.length} / {parsedRows.length} selezionati)</span>
                <span className="text-emerald-600 font-medium">Entrate: {formatEUR(totals.ent)}</span>
                <span className="text-rose-600 font-medium">Uscite: {formatEUR(totals.usc)}</span>
                <span className="text-slate-700 font-medium">Saldo: {formatEUR(totals.net)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExcludedIdx(new Set())}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {tr('Seleziona Tutti', 'Select All')}
                </button>
                <button
                  type="button"
                  onClick={() => setExcludedIdx(new Set(parsedRows.map((_, i) => i)))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {tr('Deseleziona Tutti', 'Deselect All')}
                </button>
                <button
                  type="button"
                  disabled={committing || selectedRows.length === 0}
                  onClick={handleCommit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {committing ? 'Importazione...' : `Importa ${selectedRows.length} Movimenti`}
                </button>
              </div>
            </div>

            <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium text-slate-600">Sel.</th>
                    <th className="px-3 py-2 text-left font-medium text-slate-600">Data</th>
                    <th className="px-3 py-2 text-left font-medium text-slate-600">Controparte / Descrizione</th>
                    <th className="px-3 py-2 text-left font-medium text-slate-600">Categoria Principale</th>
                    <th className="px-3 py-2 text-left font-medium text-slate-600">Sotto-Categoria</th>
                    <th className="px-3 py-2 text-left font-medium text-slate-600">Tag</th>
                    <th className="px-3 py-2 text-right font-medium text-slate-600">Entrate</th>
                    <th className="px-3 py-2 text-right font-medium text-slate-600">Uscite</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {parsedRows.slice(0, 200).map((r, i) => (
                    <tr key={r.id} className={r.selected ? '' : 'opacity-40 bg-slate-50'}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={!!r.selected}
                          onChange={e => {
                            const next = new Set(excludedIdx);
                            if (e.target.checked) next.delete(i);
                            else next.add(i);
                            setExcludedIdx(next);
                          }}
                        />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-700">{formatDateIT(r.data)}</td>
                      <td className="px-3 py-2 text-slate-900">{r.mandanteRicevente}</td>
                      <td className="px-3 py-2">
                        <input
                          list="import-cat-list"
                          value={r.categoriaPrincipale}
                          onChange={e => setRowOverrides(prev => ({ ...prev, [i]: { ...prev[i], categoriaPrincipale: e.target.value } }))}
                          className="w-40 rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={r.sottoCategoria}
                          onChange={e => setRowOverrides(prev => ({ ...prev, [i]: { ...prev[i], sottoCategoria: e.target.value } }))}
                          placeholder="—"
                          className="w-32 rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={r.unico}
                          onChange={e => setRowOverrides(prev => ({ ...prev, [i]: { ...prev[i], unico: e.target.value } }))}
                          placeholder="—"
                          className="w-28 rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-emerald-600">
                        {r.entrate > 0 ? formatEUR(r.entrate) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-rose-600">
                        {r.uscite > 0 ? formatEUR(r.uscite) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <datalist id="import-cat-list">
                {dictionaries.categories.map(c => <option key={c} value={c} />)}
              </datalist>
            </div>
          </div>
        </>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-3">
          <History className="h-4 w-4 text-slate-500" />
          <span>Storico Importazioni</span>
        </div>
        {importHistory.length === 0 ? (
          <p className="text-xs text-slate-500">Nessuna importazione eseguita.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {importHistory.slice(0, 10).map(h => (
              <div key={h.id} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-slate-400" />
                  <span className="font-medium text-slate-800">{h.filename}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">{h.type}</span>
                </div>
                <div className="text-slate-500">
                  {h.transactionsCount} conto · {h.creditCardCount} carta · {new Date(h.importedAt).toLocaleString('it-IT')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
