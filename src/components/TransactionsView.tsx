import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  Repeat,
  Filter,
  Tag,
  CheckSquare,
  Eye,
  Download,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import type { BankAccount, CategoryItem, CreditCardConfig, CreditCardMovement, Dictionaries, TransactionRecord } from '../types';
import { MONTH_NAMES, formatDateIT, formatEUR } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';

interface Props {
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  categories?: CategoryItem[];
  dictionaries: Dictionaries;
  onAddNew: (defaultValidato?: 'SI' | 'NO') => void;
  onView: (record: TransactionRecord) => void;
  onEdit: (record: TransactionRecord) => void;
  onDelete: (id: string) => Promise<void>;
  onQuickValidate: (record: TransactionRecord) => Promise<void>;
  onBulkAction: (ids: string[], action: string, payload?: Record<string, unknown>) => Promise<void>;
}

export const TransactionsView: React.FC<Props> = ({
  transactions,
  creditCardMovements,
  bankAccounts,
  creditCards,
  categories = [],
  dictionaries,
  onAddNew,
  onView,
  onEdit,
  onDelete,
  onQuickValidate,
  onBulkAction,
}) => {
  const { lang, tr } = useLanguage();
  const MONTH_NAMES_EN = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [validatoFilter, setValidatoFilter] = useState<string>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [unicoFilter, setUnicoFilter] = useState<string>('ALL');
  const [bankFilter, setBankFilter] = useState<string>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCat, setBulkCat] = useState('');
  const [bulkUnico, setBulkUnico] = useState('');
  const [page, setPage] = useState(1);
  const [showCharts, setShowCharts] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [expStart, setExpStart] = useState('');
  const [expEnd, setExpEnd] = useState('');
  const [expBankId, setExpBankId] = useState('ALL');
  const [expCat, setExpCat] = useState('ALL');
  const [expSubCat, setExpSubCat] = useState('ALL');
  const [expCounterparty, setExpCounterparty] = useState('');

  const openExportModal = () => {
    setExpBankId(bankFilter);
    setExpCat(catFilter);
    setExpSubCat('ALL');
    setExportOpen(true);
  };

  const handleDownloadExport = () => {
    const params = new URLSearchParams();
    params.set('onlyBank', 'true');
    if (expStart) params.set('startDate', expStart);
    if (expEnd) params.set('endDate', expEnd);
    if (expBankId && expBankId !== 'ALL') params.set('bankAccountId', expBankId);
    if (expCat && expCat !== 'ALL') params.set('categoriaPrincipale', expCat);
    if (expSubCat && expSubCat !== 'ALL') params.set('sottoCategoria', expSubCat);
    if (expCounterparty.trim()) params.set('controparte', expCounterparty.trim());
    window.location.href = `/api/export/xlsx?${params.toString()}`;
    setExportOpen(false);
  };
  const pageSize = 50;

  const bankNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const ba of bankAccounts) m.set(ba.id, ba.bankName);
    return m;
  }, [bankAccounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter(t => {
        if (yearFilter !== 'ALL' && String(t.bgtYear) !== yearFilter) return false;
        if (monthFilter !== 'ALL' && String(t.bgtMonth) !== monthFilter) return false;
        if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
        if (validatoFilter !== 'ALL' && t.validato !== validatoFilter) return false;
        if (bankFilter !== 'ALL' && t.bankAccountId !== bankFilter) return false;
        if (catFilter !== 'ALL' && t.categoriaPrincipale !== catFilter) return false;
        if (unicoFilter !== 'ALL' && t.unico !== unicoFilter) return false;
        if (q) {
          const hay = [
            t.categoriaPrincipale,
            t.unico,
            t.noteSpesa,
            t.mandanteRicevente,
            t.note,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  }, [transactions, search, yearFilter, monthFilter, typeFilter, validatoFilter, bankFilter, catFilter, unicoFilter]);

  const reconciliation = useMemo(() => {
    const activeAccounts = bankFilter !== 'ALL' ? bankAccounts.filter(b => b.id === bankFilter) : bankAccounts;
    const initBal = activeAccounts.reduce((s, b) => s + Number(b.initialBalance || 0), 0);
    const pool = bankFilter !== 'ALL' ? transactions.filter(t => t.bankAccountId === bankFilter) : transactions;
    const netSI = pool.filter(t => t.validato === 'SI').reduce((s, t) => s + Number(t.entrate || 0) - Number(t.uscite || 0), 0);
    const withDisp = pool
      .filter(t => t.disponibile !== null && t.disponibile !== undefined)
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    return {
      calculatedBalance: initBal + netSI,
      lastBankDisponibile: withDisp[0]?.disponibile ?? null,
      lastBankDate: withDisp[0]?.data ?? null,
    };
  }, [transactions, bankAccounts, bankFilter]);

  const runningBalanceMap = useMemo(() => {
    const map = new Map<string, number>();
    const byBank = new Map<string, TransactionRecord[]>();
    for (const t of transactions) {
      const bid = t.bankAccountId || '';
      if (!byBank.has(bid)) byBank.set(bid, []);
      byBank.get(bid)!.push(t);
    }
    for (const [bid, list] of byBank.entries()) {
      const ba = bankAccounts.find(b => b.id === bid);
      let running = Number(ba?.initialBalance || 0);
      const sorted = [...list].sort(
        (a, b) =>
          (a.data || '').localeCompare(b.data || '') ||
          (a.createdAt || '').localeCompare(b.createdAt || '') ||
          a.id.localeCompare(b.id)
      );
      for (const item of sorted) {
        running += Number(item.entrate || 0) - Number(item.uscite || 0);
        map.set(item.id, running);
      }
    }
    return map;
  }, [transactions, bankAccounts]);

  const stats = useMemo(() => {
    let entrate = 0;
    let uscite = 0;
    let forecastCount = 0;
    let missingCat = 0;
    for (const t of filtered) {
      entrate += Number(t.entrate || 0);
      uscite += Number(t.uscite || 0);
      if (t.validato === 'NO') forecastCount++;
      if (!t.categoriaPrincipale) missingCat++;
    }
    return { entrate, uscite, net: entrate - uscite, forecastCount, missingCat };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllPage = () => {
    const pageIds = pageRows.map(r => r.id);
    const allSelected = pageIds.every(id => selectedIds.has(id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });
  };

  const selectedAccount = useMemo(
    () => (bankFilter !== 'ALL' ? bankAccounts.find(b => b.id === bankFilter) || null : null),
    [bankAccounts, bankFilter]
  );

  const linkedCardsForAccount = useMemo(
    () => (selectedAccount ? creditCards.filter(c => c.bankAccountId === selectedAccount.id) : []),
    [creditCards, selectedAccount]
  );

  const resetFilters = () => {
    setSearch('');
    setYearFilter('ALL');
    setMonthFilter('ALL');
    setTypeFilter('ALL');
    setValidatoFilter('ALL');
    setBankFilter('ALL');
    setCatFilter('ALL');
    setUnicoFilter('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Header & Live Aggregation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">{tr('Movimenti Conto Corrente', 'Bank Transactions')}</h2>
          <p className="text-xs text-slate-500">
            {transactions.length} movimenti conto + addebiti mensili automatici delle Carte di Credito collegate.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onAddNew('NO')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
          >
            <Clock className="h-3.5 w-3.5" />
            {tr('+ Nuovo Forecast', '+ New Forecast')}
          </button>
          <button
            onClick={() => onAddNew('SI')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            + Nuova Transazione
          </button>
        </div>
      </div>

      {/* Account Selector Tabs + Selected Account Summary */}
      {bankAccounts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setBankFilter('ALL'); setPage(1); }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                bankFilter === 'ALL' ? 'bg-indigo-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tr('Tutti i Conti', 'All Accounts')}
            </button>
            {bankAccounts.map(ba => (
              <button
                key={ba.id}
                type="button"
                onClick={() => { setBankFilter(ba.id); setPage(1); }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  bankFilter === ba.id ? 'bg-indigo-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {ba.bankName}
              </button>
            ))}
          </div>

          {selectedAccount && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs">
              <div className="space-y-0.5">
                <div className="font-bold text-slate-900">
                  {selectedAccount.bankName}
                  {selectedAccount.accountHolder && <span className="ml-2 font-normal text-slate-600">({selectedAccount.accountHolder})</span>}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {selectedAccount.iban || 'IBAN non impostato'} · Saldo Iniziale: {formatEUR(selectedAccount.initialBalance || 0)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {linkedCardsForAccount.length > 0 ? (
                  linkedCardsForAccount.map(cc => (
                    <span
                      key={cc.id}
                      className="rounded-full bg-violet-100 px-2.5 py-1 text-[11px] font-semibold text-violet-800"
                    >
                      {cc.name} (*{cc.cardNumber.slice(-4)}) · Addebito gg {cc.billingDay}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400">Nessuna carta collegata</span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Aggregation Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <div className="text-[11px] text-slate-500">{tr('Voci Filtrate', 'Filtered Items')}</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums">{filtered.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <div className="text-[11px] text-slate-500">{tr('Totale Entrate', 'Total Income')}</div>
          <div className="text-sm font-bold text-emerald-700 tabular-nums">{formatEUR(stats.entrate)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <div className="text-[11px] text-slate-500">{tr('Totale Uscite', 'Total Expenses')}</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums">{formatEUR(stats.uscite)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <div className="text-[11px] text-slate-500">{tr('Saldo Netto (Delta)', 'Net Balance (Delta)')}</div>
          <div className={`text-sm font-bold tabular-nums ${stats.net >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
            {formatEUR(stats.net)}
          </div>
        </div>
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-4 py-2.5">
          <div className="text-[11px] font-semibold text-indigo-700">{tr('Saldo Reale / Banca', 'Actual Bank Balance')}</div>
          <div className={`text-sm font-extrabold tabular-nums ${reconciliation.calculatedBalance >= 0 ? 'text-indigo-700' : 'text-rose-600'}`}>
            {formatEUR(reconciliation.calculatedBalance)}
            {reconciliation.lastBankDisponibile !== null && (
              <span className="block text-[10px] font-medium text-slate-500">
                Banca ({formatDateIT(reconciliation.lastBankDate || '')}): {formatEUR(reconciliation.lastBankDisponibile)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Fintech Charts Strip: Flusso & Allocazione Categorie */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setShowCharts(v => !v)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
        >
          {showCharts ? tr('Nascondi Grafici', 'Hide Charts') : tr('Mostra Grafici', 'Show Charts')}
        </button>
      </div>
      {showCharts && (() => {
        const byMonth = new Map<string, { label: string; Entrate: number; Uscite: number }>();
        const byCat = new Map<string, number>();
        for (const r of [...filtered].sort((a, b) => (a.data || '').localeCompare(b.data || ''))) {
          const ym = (r.data || '').slice(0, 7) || `${r.bgtYear}-${String(r.bgtMonth).padStart(2, '0')}`;
          const [yy, mm] = ym.split('-');
          const label = `${MONTH_NAMES[Number(mm) - 1]?.slice(0, 3) || mm} ${(yy || '').slice(2)}`;
          if (!byMonth.has(ym)) byMonth.set(ym, { label, Entrate: 0, Uscite: 0 });
          const mRow = byMonth.get(ym)!;
          mRow.Entrate += Number(r.entrate || 0);
          mRow.Uscite += Number(r.uscite || 0);
          if (Number(r.uscite || 0) > 0) {
            const cat = r.categoriaPrincipale || 'Altro';
            byCat.set(cat, (byCat.get(cat) || 0) + Number(r.uscite || 0));
          }
        }
        const series = Array.from(byMonth.values()).map(x => ({
          ...x,
          Entrate: Math.round(x.Entrate * 100) / 100,
          Uscite: Math.round(x.Uscite * 100) / 100,
        }));
        const TX_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
        const rawCats = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
        const catTotal = rawCats.reduce((s, [, v]) => s + v, 0) || 1;
        const alloc = rawCats.map(([name, value], idx) => ({
          name,
          value: Math.round(value * 100) / 100,
          pct: Math.round((value / catTotal) * 100),
          color: TX_COLORS[idx % TX_COLORS.length],
        }));

        return (
          <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 p-5 text-white shadow-sm grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-200">
                  {tr('Andamento Movimenti Filtrati (Entrate vs Uscite)', 'Filtered Transactions Trend (Income vs Expenses)')}
                </h3>
                <span className="text-[11px] text-slate-400">{filtered.length} movimenti</span>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series.length ? series : [{ label: '—', Entrate: 0, Uscite: 0 }]} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="txEntG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.5} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="txUscG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={52} tickFormatter={v => `€${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 10, fontSize: 11, color: '#fff' }} formatter={(v: number) => formatEUR(v)} />
                    <Area type="monotone" dataKey="Entrate" stroke="#34d399" strokeWidth={2} fill="url(#txEntG)" />
                    <Area type="monotone" dataKey="Uscite" stroke="#fb7185" strokeWidth={2} fill="url(#txUscG)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="flex flex-col justify-between">
              <h3 className="text-xs font-semibold text-slate-200 mb-2">{tr('Top Categorie Spesa', 'Top Expense Categories')}</h3>
              {alloc.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-400">Nessuna uscita filtrata</div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="h-36 w-32 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={alloc} dataKey="value" nameKey="name" innerRadius={34} outerRadius={54} paddingAngle={3} stroke="none">
                          {alloc.map(e => <Cell key={e.name} fill={e.color} />)}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 10, fontSize: 11, color: '#fff' }} formatter={(v: number) => formatEUR(v)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 space-y-1.5 overflow-y-auto max-h-36 pr-1">
                    {alloc.map(item => (
                      <div key={item.name} className="flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1.5 truncate text-slate-200">
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="font-semibold text-slate-300 tabular-nums ml-2">{item.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder={tr('Cerca note, controparte, categoria, Tag...', 'Search notes, counterparty, category, Tag...')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:bg-white outline-none"
            />
          </div>

          <select
            value={yearFilter}
            onChange={e => { setYearFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti gli Anni', 'All Years')}</option>
            {dictionaries.years.map(y => <option key={y} value={String(y)}>{y}</option>)}
          </select>

          <select
            value={monthFilter}
            onChange={e => { setMonthFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti i Mesi', 'All Months')}</option>
            {(lang === 'en' ? MONTH_NAMES_EN : MONTH_NAMES).map((m, idx) => <option key={m} value={String(idx + 1)}>{m}</option>)}
          </select>

          <select
            value={typeFilter}
            onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Entrate & Uscite', 'Income & Expenses')}</option>
            <option value="ENTRATA">{tr('Solo Entrate', 'Income Only')}</option>
            <option value="USCITA">{tr('Solo Uscite', 'Expenses Only')}</option>
          </select>

          <select
            value={validatoFilter}
            onChange={e => { setValidatoFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti gli Stati', 'All Statuses')}</option>
            <option value="SI">{tr('Contabilizzato', 'Booked')}</option>
            <option value="NO">{tr('Previsto', 'Forecast')}</option>
          </select>

          <select
            value={bankFilter}
            onChange={e => { setBankFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium max-w-[170px]"
          >
            <option value="ALL">{tr('Tutti i Conti Correnti', 'All Bank Accounts')}</option>
            {bankAccounts.map(ba => <option key={ba.id} value={ba.id}>{ba.bankName}</option>)}
          </select>

          <select
            value={catFilter}
            onChange={e => { setCatFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium max-w-[160px]"
          >
            <option value="ALL">{tr('Tutte le Categorie', 'All Categories')}</option>
            {dictionaries.categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <select
            value={unicoFilter}
            onChange={e => { setUnicoFilter(e.target.value); setPage(1); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium max-w-[150px]"
          >
            <option value="ALL">{tr('Tutti i Tag', 'All Tags')}</option>
            {dictionaries.unicos.map(u => <option key={u} value={u}>{u}</option>)}
          </select>

          <button
            onClick={resetFilters}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <Filter className="h-3.5 w-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={openExportModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" />
            {tr('Esporta Excel (.xlsx)', 'Export Excel (.xlsx)')}
          </button>
        </div>

        {/* Bulk Actions Bar */}
        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
              <CheckSquare className="h-4 w-4 text-indigo-600" />
              {selectedIds.size} selezionate
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={async () => {
                  await onBulkAction(Array.from(selectedIds), 'validate');
                  setSelectedIds(new Set());
                }}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Contabilizza
              </button>
              <button
                onClick={async () => {
                  await onBulkAction(Array.from(selectedIds), 'unvalidate');
                  setSelectedIds(new Set());
                }}
                className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
              >
                Segna Previsto
              </button>
              <select
                value={bulkCat}
                onChange={e => setBulkCat(e.target.value)}
                className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs w-40"
              >
                <option value="">{tr('Categoria...', 'Category...')}</option>
                {dictionaries.categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                list="bulk-unico-list"
                value={bulkUnico}
                onChange={e => setBulkUnico(e.target.value)}
                placeholder="Tag..."
                className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs w-28"
              />
              <datalist id="bulk-unico-list">
                {dictionaries.unicos.map(u => <option key={u} value={u} />)}
              </datalist>
              <button
                onClick={async () => {
                  const payload: Record<string, string> = {};
                  if (bulkCat) payload.categoriaPrincipale = bulkCat;
                  if (bulkUnico) payload.unico = bulkUnico;
                  await onBulkAction(Array.from(selectedIds), 'categorize', payload);
                  setBulkCat('');
                  setBulkUnico('');
                  setSelectedIds(new Set());
                }}
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Applica Tag
              </button>
              <button
                onClick={async () => {
                  await onBulkAction(Array.from(selectedIds), 'delete');
                  setSelectedIds(new Set());
                }}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Elimina
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-3 text-left w-8">
                  <input
                    type="checkbox"
                    checked={pageRows.length > 0 && pageRows.every(r => selectedIds.has(r.id))}
                    onChange={toggleAllPage}
                    className="h-3.5 w-3.5 rounded text-indigo-600"
                  />
                </th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Data / Periodo', 'Date / Period')}</th>
                <th className="py-3 px-2.5 text-center font-semibold">{tr('Stato', 'Status')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Categoria Principale & Tag', 'Category & Tag')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Controparte & Note', 'Counterparty & Notes')}</th>
                <th className="py-3 px-3 text-right font-semibold">{tr('Importo', 'Amount')}</th>
                <th className="py-3 px-3 text-right font-semibold">{tr('Saldo Conto', 'Account Balance')}</th>
                <th className="py-3 px-3 text-right font-semibold">{tr('Azioni', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    Nessuna transazione corrisponde ai filtri selezionati.
                  </td>
                </tr>
              ) : (
                pageRows.map(t => {
                  const amt = t.type === 'ENTRATA' ? t.entrate : t.uscite;
                  return (
                    <tr
                      key={t.id}
                      className={`hover:bg-slate-50/90 transition ${
                        t.validato === 'NO' ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        {!t.isCardSettlement && !t.isMirrorTransfer && (
                          <input
                            type="checkbox"
                            checked={selectedIds.has(t.id)}
                            onChange={() => toggleSelect(t.id)}
                            className="h-3.5 w-3.5 rounded text-indigo-600"
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="font-medium text-slate-800 tabular-nums">{formatDateIT(t.data)}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {`${String(t.bgtMonth).padStart(2, '0')}/${t.bgtYear}`}
                          {t.bankAccountId && bankNameMap.get(t.bankAccountId) && (
                            <span className="ml-1 text-slate-500">· {bankNameMap.get(t.bankAccountId)}</span>
                          )}
                          {t.ricorrente && (
                            <span title="Ricorrente" className="ml-1 inline-flex text-indigo-500">
                              <Repeat className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        <button
                          disabled={t.isMirrorTransfer || t.isCardSettlement}
                          onClick={() => onQuickValidate(t)}
                          title={t.isMirrorTransfer ? 'Copia speculare non modificabile' : 'Clicca per cambiare Validato SI/NO'}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed ${
                            t.validato === 'SI'
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          }`}
                        >
                          {t.validato === 'SI' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {t.validato}
                        </button>
                      </td>
                      <td className="py-2.5 px-2.5 max-w-[200px]">
                        <div className="font-semibold text-slate-800 truncate">
                          {t.categoriaPrincipale || <span className="text-slate-400 italic">Senza categoria</span>}
                        </div>
                        {t.isInternalTransfer && t.targetBankAccountId && (
                          <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800">
                            → {bankNameMap.get(t.targetBankAccountId) || 'Altro Conto'}
                          </div>
                        )}
                        {t.isMirrorTransfer && (
                          <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            ← Da {bankNameMap.get(t.targetBankAccountId || '') || 'Altro Conto'} (Sola lettura)
                          </div>
                        )}
                        {t.unico && (
                          <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            <Tag className="h-2.5 w-2.5" />
                            {t.unico}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 max-w-[320px]">
                        <div className="font-medium text-slate-800 truncate">
                          {t.mandanteRicevente || t.noteSpesa || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate" title={t.note}>
                          {t.noteSpesa && t.mandanteRicevente ? `${t.noteSpesa} · ` : ''}
                          {t.note}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            t.type === 'ENTRATA' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {t.type === 'ENTRATA' ? '+' : '-'}
                          {formatEUR(amt)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums text-xs font-semibold">
                        {!runningBalanceMap.has(t.id) ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span className={(runningBalanceMap.get(t.id) || 0) >= 0 ? 'text-slate-800' : 'text-rose-600'}>
                            {formatEUR(runningBalanceMap.get(t.id) || 0)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => onView(t)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                            title="Visualizza scheda"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {t.isCardSettlement ? (
                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800">
                              Addebito Carta
                            </span>
                          ) : t.isMirrorTransfer ? (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              Sola Lettura
                            </span>
                          ) : (
                            <>
                              <button
                                onClick={() => onEdit(t)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700 transition"
                                title="Modifica"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => onDelete(t.id)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                title="Elimina"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600 bg-slate-50/50">
          <span>
            Pagina <strong>{safePage}</strong> di <strong>{totalPages}</strong> ({filtered.length} movimenti)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={safePage <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium disabled:opacity-40 hover:bg-slate-100"
            >
              {tr('Precedente', 'Previous')}
            </button>
            <button
              disabled={safePage >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium disabled:opacity-40 hover:bg-slate-100"
            >
              {tr('Successiva', 'Next')}
            </button>
          </div>
        </div>
      </div>

      {exportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {tr('Esporta Movimenti in Excel (.xlsx)', 'Export Transactions to Excel (.xlsx)')}
              </h3>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {tr(
                'Esporta con colonna unica Importo (+/-), Data, Stato, Conto Corrente, Categoria Principale, Sotto-Categoria, Controparte, Tag e Note.',
                'Exports with a single signed Amount (+/-) column, Date, Status, Bank Account, Category, Subcategory, Counterparty, Tag, and Notes.'
              )}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">{tr('Data Inizio', 'Start Date')}</label>
                <input
                  type="date"
                  value={expStart}
                  onChange={e => setExpStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">{tr('Data Fine', 'End Date')}</label>
                <input
                  type="date"
                  value={expEnd}
                  onChange={e => setExpEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">{tr('Conto Corrente', 'Bank Account')}</label>
                <select
                  value={expBankId}
                  onChange={e => setExpBankId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="ALL">{tr('Tutti i Conti', 'All Accounts')}</option>
                  {bankAccounts.map(ba => (
                    <option key={ba.id} value={ba.id}>{ba.bankName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">{tr('Categoria Principale', 'Category')}</label>
                <select
                  value={expCat}
                  onChange={e => {
                    setExpCat(e.target.value);
                    setExpSubCat('ALL');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="ALL">{tr('Tutte le Categorie', 'All Categories')}</option>
                  {dictionaries.categories.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">{tr('Sotto-Categoria', 'Subcategory')}</label>
                <select
                  value={expSubCat}
                  onChange={e => setExpSubCat(e.target.value)}
                  disabled={expCat === 'ALL'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 disabled:opacity-50"
                >
                  <option value="ALL">{tr('Tutte le Sotto-Categorie', 'All Subcategories')}</option>
                  {(categories.find(c => c.name === expCat)?.subcategories || []).map(sub => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">{tr('Controparte', 'Counterparty')}</label>
                <input
                  type="text"
                  list="export-cp-list"
                  value={expCounterparty}
                  onChange={e => setExpCounterparty(e.target.value)}
                  placeholder={tr('Filtra controparte...', 'Filter counterparty...')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
                <datalist id="export-cp-list">
                  {dictionaries.mandanti.map(m => <option key={m} value={m} />)}
                </datalist>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                {tr('Annulla', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleDownloadExport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                {tr('Scarica Excel (.xlsx)', 'Download Excel (.xlsx)')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
