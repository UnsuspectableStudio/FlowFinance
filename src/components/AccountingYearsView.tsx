import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Lock,
  Unlock,
  Trash2,
  Copy,
  Plus,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Wallet,
  Download,
  Upload,
  Archive,
} from 'lucide-react';
import type {
  AccountingYear,
  CreditCardMovement,
  Dictionaries,
  TransactionRecord,
} from '../types';
import { formatDateIT, formatEUR } from '../utils/finance';

interface Props {
  accountingYears: AccountingYear[];
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  dictionaries: Dictionaries;
  onRefresh: () => Promise<void>;
}

export const AccountingYearsView: React.FC<Props> = ({
  accountingYears,
  transactions,
  creditCardMovements,
  dictionaries,
  onRefresh,
}) => {
  const [newYear, setNewYear] = useState('2028');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Copy Wizard State
  const [sourceYear, setSourceYear] = useState<number>(2026);
  const [targetYear, setTargetYear] = useState<number>(2027);
  const [copyScope, setCopyScope] = useState<'ALL' | 'BANK' | 'CC'>('ALL');
  const [onlyRecurring, setOnlyRecurring] = useState(false);
  const [copyCatFilter, setCopyCatFilter] = useState('ALL');
  const [setValidato, setSetValidato] = useState<'NO' | 'SI' | 'KEEP'>('NO');
  const [selectedTxIds, setSelectedTxIds] = useState<Set<string>>(new Set());
  const [selectedCcIds, setSelectedCcIds] = useState<Set<string>>(new Set());

  // Backup & Restore State
  const backupFileRef = useRef<HTMLInputElement>(null);
  const [backupYears, setBackupYears] = useState<number[]>(() => dictionaries.years.filter(y => y <= 2026));
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [selectedYearsToDelete, setSelectedYearsToDelete] = useState<number[]>([]);

  const yearStats = useMemo(() => {
    return accountingYears.map(ay => {
      const txs = transactions.filter(t => Number(t.bgtYear) === ay.year);
      const ccs = creditCardMovements.filter(c => Number(c.regYear) === ay.year);
      const ent = txs.reduce((s, t) => s + Number(t.entrate || 0), 0);
      const usc = txs.reduce((s, t) => s + Number(t.uscite || 0), 0);
      const ccSpend = ccs.filter(c => !c.isSettlement).reduce((s, c) => s + Number(c.uscite || 0), 0);
      return { ...ay, txCount: txs.length, ccCount: ccs.length, ent, usc, ccSpend };
    });
  }, [accountingYears, transactions, creditCardMovements]);

  const sourcePool = useMemo(() => {
    const txs =
      copyScope === 'CC'
        ? []
        : transactions
            .filter(t => Number(t.bgtYear) === sourceYear)
            .filter(t => (!onlyRecurring ? true : t.ricorrente))
            .filter(t => (copyCatFilter === 'ALL' ? true : t.categoriaPrincipale === copyCatFilter));

    const ccs =
      copyScope === 'BANK'
        ? []
        : creditCardMovements
            .filter(c => !c.isSettlement && Number(c.regYear) === sourceYear)
            .filter(c => (!onlyRecurring ? true : c.ricorrente))
            .filter(c => (copyCatFilter === 'ALL' ? true : c.categoriaPrincipale === copyCatFilter));

    return { txs, ccs };
  }, [transactions, creditCardMovements, sourceYear, copyScope, onlyRecurring, copyCatFilter]);

  const callApi = async (url: string, options?: RequestInit) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch(url, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Operazione fallita');
      await onRefresh();
      return data;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleOpenYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Number(newYear);
    if (!yr) return;
    const res = await callApi('/api/years/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: yr }),
    });
    if (res) setMsg(`Anno contabile ${yr} aperto.`);
  };

  const handleToggleClose = async (ay: AccountingYear) => {
    const action = ay.status === 'open' ? 'close' : 'reopen';
    const res = await callApi(`/api/years/${ay.year}/${action}`, { method: 'POST' });
    if (res) setMsg(`Anno ${ay.year} ${action === 'close' ? 'chiuso (sola lettura)' : 'riaperto'}.`);
  };

  const handleClearYear = async (year: number) => {
    if (!window.confirm(`Sei sicuro di voler azzerare TUTTI i movimenti (Conto e Carta di Credito) dell'anno ${year}?`)) return;
    const res = await callApi(`/api/years/${year}`, { method: 'DELETE' });
    if (res) setMsg(`Anno ${year} azzerato (${res.deletedTx} Conto, ${res.deletedCC} Carta eliminati).`);
  };

  const handleDeleteYear = async (year: number) => {
    if (!window.confirm(`Sei sicuro di voler eliminare definitivamente l'anno contabile ${year} e tutti i suoi movimenti?`)) return;
    const res = await callApi(`/api/years/${year}?removeYear=true`, { method: 'DELETE' });
    if (res) {
      setSelectedYearsToDelete(prev => prev.filter(y => y !== year));
      setMsg(`Anno contabile ${year} eliminato (${res.deletedTx} Conto, ${res.deletedCC} Carta rimossi).`);
    }
  };

  const handleDeleteSelectedYears = async () => {
    if (selectedYearsToDelete.length === 0) return;
    const listStr = [...selectedYearsToDelete].sort((a, b) => a - b).join(', ');
    if (!window.confirm(`Sei sicuro di voler eliminare definitivamente gli anni contabili selezionati (${listStr}) e tutti i rispettivi dati?`)) {
      return;
    }
    let totalTx = 0;
    let totalCC = 0;
    for (const yr of selectedYearsToDelete) {
      const res = await callApi(`/api/years/${yr}?removeYear=true`, { method: 'DELETE' });
      if (res) {
        totalTx += res.deletedTx || 0;
        totalCC += res.deletedCC || 0;
      }
    }
    setSelectedYearsToDelete([]);
    setMsg(`Eliminati gli anni contabili ${listStr} (${totalTx} Conto, ${totalCC} Carta rimossi).`);
  };

  const selectAllSource = () => {
    setSelectedTxIds(new Set(sourcePool.txs.map(t => t.id)));
    setSelectedCcIds(new Set(sourcePool.ccs.map(c => c.id)));
  };

  const clearSelection = () => {
    setSelectedTxIds(new Set());
    setSelectedCcIds(new Set());
  };

  const handleCopy = async () => {
    if (selectedTxIds.size === 0 && selectedCcIds.size === 0) return;
    const res = await callApi('/api/years/copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceYear,
        targetYear,
        transactionIds: Array.from(selectedTxIds),
        creditCardIds: Array.from(selectedCcIds),
        setValidato,
      }),
    });
    if (res) {
      setMsg(`Copiate ${res.copiedTxCount} voci Conto e ${res.copiedCCCount} voci Carta da ${sourceYear} a ${targetYear}.`);
      clearSelection();
    }
  };

  const toggleBackupYear = (yr: number) => {
    setBackupYears(prev => (prev.includes(yr) ? prev.filter(y => y !== yr) : [...prev, yr].sort((a, b) => a - b)));
  };

  const handleDownloadBackup = async () => {
    if (backupYears.length === 0) return;
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/years/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ years: backupYears }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Errore creazione backup');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `FlowFinance_Backup_${backupYears.join('-')}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(`Backup scaricato per gli anni: ${backupYears.join(', ')}.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (file: File) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', restoreMode);
      const res = await fetch('/api/years/restore', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore ripristino backup');
      await onRefresh();
      setMsg(
        `Ripristino completato (${data.years.join(', ')}): ${data.restoredTx} movimenti Conto e ${data.restoredCC} movimenti Carta ripristinati.`
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Open New Year */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
            <CalendarRange className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Gestione Anni Contabili <span className="ml-1.5 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">{accountingYears.length}</span>
            </h2>
            <p className="text-xs text-slate-500">
              Apri o chiudi anni contabili, azzera un anno o copia selettivamente voci da un anno precedente.
            </p>
          </div>
        </div>

        <form onSubmit={handleOpenYear} className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 gap-1.5">
          <input
            type="number"
            min={2020}
            max={2050}
            value={newYear}
            onChange={e => setNewYear(e.target.value)}
            className="w-20 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none border border-slate-200 focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Apri Anno
          </button>
        </form>
      </div>

      {err && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {err}
        </div>
      )}
      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {msg}
        </div>
      )}

      {/* Accounting Years Grid */}
      {selectedYearsToDelete.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5">
          <span className="text-xs font-semibold text-rose-900">
            {selectedYearsToDelete.length} {selectedYearsToDelete.length === 1 ? 'anno selezionato' : 'anni selezionati'} per l&apos;eliminazione
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedYearsToDelete([])}
              className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Annulla selezione
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDeleteSelectedYears}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Elimina Anni Selezionati
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {yearStats.map(ay => {
          const isClosed = ay.status === 'closed';
          const isChecked = selectedYearsToDelete.includes(ay.year);
          return (
            <div
              key={ay.year}
              className={`rounded-2xl border p-4 shadow-2xs space-y-3 ${
                isClosed ? 'border-slate-300 bg-slate-50/80' : isChecked ? 'border-rose-400 bg-rose-50/20' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isClosed}
                    checked={isChecked}
                    onChange={e => {
                      setSelectedYearsToDelete(prev =>
                        e.target.checked ? [...prev, ay.year] : prev.filter(y => y !== ay.year)
                      );
                    }}
                    title={isClosed ? 'Riapri anno per selezionarlo' : 'Seleziona per eliminazione multipla'}
                    className="h-4 w-4 rounded border-slate-300 text-rose-600 disabled:opacity-40"
                  />
                  <span className="text-lg font-bold text-slate-900 tabular-nums">{ay.year}</span>
                </label>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isClosed ? 'bg-slate-200 text-slate-700' : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isClosed ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  {isClosed ? 'Chiuso' : 'Aperto'}
                </span>
              </div>

              <div className="space-y-1 text-xs tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Movimenti Conto:</span>
                  <strong className="text-slate-900">{ay.txCount}</strong>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Movimenti Carta:</span>
                  <strong className="text-violet-700">{ay.ccCount}</strong>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Entrate Conto:</span>
                  <strong className="text-emerald-700">{formatEUR(ay.ent)}</strong>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Uscite Conto:</span>
                  <strong className="text-rose-600">{formatEUR(ay.usc)}</strong>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  disabled={busy}
                  onClick={() => handleToggleClose(ay)}
                  className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    isClosed
                      ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {isClosed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {isClosed ? 'Riapri' : 'Chiudi'}
                </button>
                <button
                  disabled={busy || isClosed || (ay.txCount === 0 && ay.ccCount === 0)}
                  onClick={() => handleClearYear(ay.year)}
                  title={isClosed ? 'Riapri anno prima di azzerare' : 'Azzera tutti i movimenti dell\'anno'}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                >
                  Azzera
                </button>
                <button
                  disabled={busy || isClosed}
                  onClick={() => handleDeleteYear(ay.year)}
                  title={isClosed ? 'Riapri anno prima di eliminare' : 'Elimina definitivamente questo anno contabile'}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Elimina
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selective Copy Year Wizard */}
      <div className="rounded-2xl border border-indigo-200 bg-white shadow-2xs overflow-hidden">
        <div className="bg-indigo-50/70 px-5 py-4 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Copy className="h-5 w-5 text-indigo-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Copia Voci da Anno Precedente</h3>
              <p className="text-xs text-slate-600">
                Seleziona esattamente quali movimenti Conto e/o Carta di Credito copiare nel nuovo anno.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-600">Da:</span>
              <select
                value={sourceYear}
                onChange={e => {
                  setSourceYear(Number(e.target.value));
                  clearSelection();
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
              >
                {dictionaries.years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-600">A:</span>
              <select
                value={targetYear}
                onChange={e => setTargetYear(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
              >
                {dictionaries.years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <select
              value={setValidato}
              onChange={e => setSetValidato(e.target.value as 'NO' | 'SI' | 'KEEP')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="NO">Imposta come Forecast (NO)</option>
              <option value="SI">Imposta come Consuntivo (SI)</option>
              <option value="KEEP">Mantieni stato originale</option>
            </select>
            <button
              disabled={busy || (selectedTxIds.size === 0 && selectedCcIds.size === 0) || sourceYear === targetYear}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5" />
              Copia {selectedTxIds.size + selectedCcIds.size} Voci in {targetYear}
            </button>
          </div>
        </div>

        {/* Filters for Source Items */}
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs">
              {(['ALL', 'BANK', 'CC'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setCopyScope(s)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    copyScope === s ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {s === 'ALL' ? 'Conto + Carta' : s === 'BANK' ? 'Solo Conto' : 'Solo Carta'}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyRecurring}
                onChange={e => setOnlyRecurring(e.target.checked)}
                className="h-3.5 w-3.5 rounded text-indigo-600"
              />
              Solo Ricorrenti
            </label>

            <select
              value={copyCatFilter}
              onChange={e => setCopyCatFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">Tutte le Categorie</option>
              {dictionaries.categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button onClick={selectAllSource} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-50">
              Seleziona Tutte ({sourcePool.txs.length + sourcePool.ccs.length})
            </button>
            <button onClick={clearSelection} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-50">
              Deseleziona
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
              <tr>
                <th className="py-2 px-3 w-8 text-left">Sel</th>
                <th className="py-2 px-2 text-left">Tipo</th>
                <th className="py-2 px-2 text-left">Data ({sourceYear})</th>
                <th className="py-2 px-2 text-left">Categoria Principale</th>
                <th className="py-2 px-2 text-left">Tag / Note</th>
                <th className="py-2 px-3 text-right">Importo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sourcePool.txs.map(t => {
                const amt = t.type === 'ENTRATA' ? t.entrate : t.uscite;
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={selectedTxIds.has(t.id)}
                        onChange={e => {
                          setSelectedTxIds(prev => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(t.id);
                            else next.delete(t.id);
                            return next;
                          });
                        }}
                        className="h-3.5 w-3.5 rounded text-indigo-600"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        <Wallet className="h-3 w-3" /> Conto
                      </span>
                    </td>
                    <td className="py-2 px-2 tabular-nums">{formatDateIT(t.data)}</td>
                    <td className="py-2 px-2 font-semibold text-slate-800">{t.categoriaPrincipale || '—'}</td>
                    <td className="py-2 px-2 text-slate-600 truncate max-w-[260px]">
                      {t.unico ? `[${t.unico}] ` : ''}
                      {t.noteSpesa || t.mandanteRicevente || t.note}
                    </td>
                    <td className={`py-2 px-3 text-right font-bold tabular-nums ${t.type === 'ENTRATA' ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {t.type === 'ENTRATA' ? '+' : '-'}{formatEUR(amt)}
                    </td>
                  </tr>
                );
              })}
              {sourcePool.ccs.map(c => (
                <tr key={c.id} className="hover:bg-violet-50/30">
                  <td className="py-2 px-3">
                    <input
                      type="checkbox"
                      checked={selectedCcIds.has(c.id)}
                      onChange={e => {
                        setSelectedCcIds(prev => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(c.id);
                          else next.delete(c.id);
                          return next;
                        });
                      }}
                      className="h-3.5 w-3.5 rounded text-violet-600"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <span className="inline-flex items-center gap-1 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800">
                      <CreditCard className="h-3 w-3" /> Carta
                    </span>
                  </td>
                  <td className="py-2 px-2 tabular-nums">{formatDateIT(c.data)}</td>
                  <td className="py-2 px-2 font-semibold text-slate-800">{c.categoriaPrincipale || '—'}</td>
                  <td className="py-2 px-2 text-slate-600 truncate max-w-[260px]">
                    {c.causale || c.noteSpesa || c.note}
                  </td>
                  <td className="py-2 px-3 text-right font-bold tabular-nums text-rose-600">
                    -{formatEUR(c.uscite)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backup & Restore Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Archive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Backup Anni Contabili (.json)</h3>
              <p className="text-xs text-slate-500">Seleziona uno o più anni da esportare in un file di backup sicuro.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {dictionaries.years.map(y => {
              const active = backupYears.includes(y);
              return (
                <button
                  key={y}
                  type="button"
                  onClick={() => toggleBackupYear(y)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {y}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy || backupYears.length === 0}
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Scarica Backup ({backupYears.length} {backupYears.length === 1 ? 'anno' : 'anni'})
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Ripristina da Backup (.json)</h3>
              <p className="text-xs text-slate-500">Carica un file di backup FlowFinance per ripristinare uno o più anni.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={restoreMode}
              onChange={e => setRestoreMode(e.target.value as 'replace' | 'merge')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="replace">Sostituisci completamente gli anni del backup</option>
              <option value="merge">Unisci (aggiungi solo voci mancanti)</option>
            </select>

            <input
              ref={backupFileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={e => {
                const f = e.target.files?.[0];
                if (f) handleRestoreFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => backupFileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" />
              Scegli File Backup & Ripristina
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
