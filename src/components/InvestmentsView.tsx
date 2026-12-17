import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Trash2,
  Eye,
  Edit3,
  Plus,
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
import type { BankAccount, CategoryItem, Dictionaries, InvestmentAccount, TransactionRecord } from '../types';
import { MONTH_NAMES, formatDateIT, formatEUR } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';

interface Props {
  transactions: TransactionRecord[];
  investments: InvestmentAccount[];
  bankAccounts: BankAccount[];
  categories: CategoryItem[];
  dictionaries: Dictionaries;
  onEdit: (rec: TransactionRecord, readOnly?: boolean) => void;
  onQuickToggleValidato: (rec: TransactionRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onBulkUpdate: (ids: string[], patch: Record<string, unknown>) => Promise<void>;
  onBulkDelete: (ids: string[]) => Promise<void>;
  onNewInvestmentTx: () => void;
}

export const InvestmentsView: React.FC<Props> = ({
  transactions,
  investments,
  bankAccounts,
  categories,
  dictionaries,
  onEdit,
  onQuickToggleValidato,
  onDelete,
  onBulkUpdate,
  onBulkDelete,
  onNewInvestmentTx,
}) => {
  const { lang, tr } = useLanguage();
  const MONTH_NAMES_EN = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const [search, setSearch] = useState('');
  const [investmentFilter, setInvestmentFilter] = useState<string>('ALL');
  const [bankFilter, setBankFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [validatoFilter, setValidatoFilter] = useState<'ALL' | 'SI' | 'NO'>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [timeframe, setTimeframe] = useState<'1M' | '6M' | '1A' | 'MAX'>('MAX');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showCharts, setShowCharts] = useState(true);

  const bankNameById = (id?: string) => bankAccounts.find(b => b.id === id)?.bankName || '—';
  const invNameById = (id?: string) => investments.find(i => i.id === id)?.name || '';

  const investmentTransactions = useMemo(() => {
    return transactions.filter(
      t => Boolean(t.targetInvestmentId) || t.categoriaPrincipale === 'Risparmio & Investimenti'
    );
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return investmentTransactions
      .filter(t => {
        if (investmentFilter !== 'ALL' && t.targetInvestmentId !== investmentFilter) return false;
        if (bankFilter !== 'ALL' && t.bankAccountId !== bankFilter) return false;
        if (yearFilter !== 'ALL' && Number(t.bgtYear) !== Number(yearFilter)) return false;
        if (monthFilter !== 'ALL' && Number(t.bgtMonth) !== Number(monthFilter)) return false;
        if (validatoFilter !== 'ALL' && t.validato !== validatoFilter) return false;
        if (catFilter !== 'ALL' && t.categoriaPrincipale !== catFilter) return false;
        if (tagFilter !== 'ALL' && t.unico !== tagFilter) return false;
        if (q) {
          const hay = [
            invNameById(t.targetInvestmentId),
            t.mandanteRicevente,
            t.categoriaPrincipale,
            t.sottoCategoria,
            t.unico,
            t.note,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [
    investmentTransactions,
    investmentFilter,
    bankFilter,
    yearFilter,
    monthFilter,
    validatoFilter,
    catFilter,
    tagFilter,
    search,
    investments,
  ]);

  const stats = useMemo(() => {
    const invested = filtered.reduce((s, t) => s + Number(t.uscite || 0), 0);
    const redeemed = filtered.reduce((s, t) => s + Number(t.entrate || 0), 0);
    const relevantInvs =
      investmentFilter === 'ALL' ? investments : investments.filter(i => i.id === investmentFilter);
    const initialSum = relevantInvs
      .filter(i => bankFilter === 'ALL' || i.bankAccountId === bankFilter)
      .reduce((s, i) => s + Number(i.initialBalance || 0), 0);
    return {
      invested,
      redeemed,
      initialSum,
      totalValue: initialSum + invested - redeemed,
      netFlow: invested - redeemed,
    };
  }, [filtered, investments, investmentFilter, bankFilter]);

  const portfolioSeries = useMemo(() => {
    const asc = [...filtered].sort((a, b) => a.data.localeCompare(b.data));
    const cutoff = new Date();
    if (timeframe === '1M') cutoff.setMonth(cutoff.getMonth() - 1);
    else if (timeframe === '6M') cutoff.setMonth(cutoff.getMonth() - 6);
    else if (timeframe === '1A') cutoff.setFullYear(cutoff.getFullYear() - 1);
    const cutoffIso = timeframe === 'MAX' ? '' : cutoff.toISOString().slice(0, 10);

    let running = stats.initialSum;
    const byMonth = new Map<string, number>();
    for (const tx of asc) {
      running += Number(tx.uscite || 0) - Number(tx.entrate || 0);
      if (cutoffIso && tx.data < cutoffIso) continue;
      const key = tx.data.slice(0, 7);
      byMonth.set(key, Math.round(running * 100) / 100);
    }
    const pts = Array.from(byMonth.entries()).map(([ym, value]) => {
      const [y, m] = ym.split('-');
      const label = `${MONTH_NAMES[Number(m) - 1]?.slice(0, 3) || m} ${y.slice(2)}`;
      return { label, value };
    });
    if (pts.length === 0) {
      return [{ label: 'Attuale', value: Math.round(stats.totalValue * 100) / 100 }];
    }
    return pts;
  }, [filtered, stats.initialSum, stats.totalValue, timeframe]);

  const ALLOC_COLORS = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

  const allocationData = useMemo(() => {
    const byKey = new Map<string, number>();
    const relevantInvs =
      investmentFilter === 'ALL' ? investments : investments.filter(i => i.id === investmentFilter);

    for (const inv of relevantInvs) {
      if (bankFilter !== 'ALL' && inv.bankAccountId !== bankFilter) continue;
      const val = Number(inv.initialBalance || 0);
      const label = inv.name || inv.type || 'Altro';
      byKey.set(label, (byKey.get(label) || 0) + val);
    }
    for (const tx of filtered) {
      const inv = investments.find(i => i.id === tx.targetInvestmentId);
      const label = inv ? inv.name : tx.sottoCategoria || tx.categoriaPrincipale || 'Altro';
      const delta = Number(tx.uscite || 0) - Number(tx.entrate || 0);
      byKey.set(label, (byKey.get(label) || 0) + delta);
    }
    const items = Array.from(byKey.entries())
      .map(([name, value]) => ({ name, value: Math.max(0, Math.round(value * 100) / 100) }))
      .filter(i => i.value > 0)
      .sort((a, b) => b.value - a.value);
    const total = items.reduce((s, i) => s + i.value, 0) || 1;
    return items.map((item, idx) => ({
      ...item,
      pct: Math.round((item.value / total) * 100),
      color: ALLOC_COLORS[idx % ALLOC_COLORS.length],
    }));
  }, [filtered, investments, investmentFilter, bankFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map(t => t.id)));
    }
  };

  const resetFilters = () => {
    setSearch('');
    setInvestmentFilter('ALL');
    setBankFilter('ALL');
    setYearFilter('ALL');
    setMonthFilter('ALL');
    setValidatoFilter('ALL');
    setCatFilter('ALL');
    setTagFilter('ALL');
  };

  return (
    <div className="space-y-5">
      {/* Dark Fintech Portfolio Header & Hero KPIs */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white shadow-sm border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-indigo-400" />
              <h2 className="text-base font-bold tracking-tight">
                {tr('Portafoglio Investimenti, Risparmio & PAC', 'Investment Portfolio, Savings & Plans')}
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {tr(
                `Monitoraggio di ETF, titoli, fondi e liquidità investita collegata ai conti correnti (${filtered.length} operazioni).`,
                `Track ETFs, securities, funds, and invested liquidity linked to bank accounts (${filtered.length} transactions).`
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCharts(v => !v)}
              className="rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
            >
              {showCharts ? tr('Nascondi Grafici', 'Hide Charts') : tr('Mostra Grafici', 'Show Charts')}
            </button>
            <div className="inline-flex rounded-xl bg-slate-800/90 p-1 border border-slate-700/70">
              {(['1M', '6M', '1A', 'MAX'] as const).map(tf => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    timeframe === tf
                      ? 'bg-indigo-500 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tf === 'MAX' ? 'Max' : tf}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onNewInvestmentTx}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition shadow-xs"
            >
              <Plus className="h-3.5 w-3.5" /> {tr('Nuova Operazione', 'New Transaction')}
            </button>
          </div>
        </div>

        {/* 3 Hero KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-4">
            <p className="text-xs font-medium text-slate-400">Valore Totale Portafoglio</p>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold tabular-nums text-white">{formatEUR(stats.totalValue)}</span>
              {stats.initialSum > 0 && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  +{Math.round(((stats.totalValue - stats.initialSum) / stats.initialSum) * 1000) / 10}%
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Saldo iniziale: {formatEUR(stats.initialSum)}</p>
          </div>

          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-4">
            <p className="text-xs font-medium text-slate-400">Capitale Versato / Investito</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">{formatEUR(stats.invested)}</p>
            <p className="mt-1 text-[11px] text-slate-400">
              {investments.length} strumenti configurati
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4">
            <p className="text-xs font-medium text-emerald-300">Flusso Netto &amp; Disinvestito</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-300">
              {stats.netFlow >= 0 ? '+' : ''}{formatEUR(stats.netFlow)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-200/80">
              Disinvestito / Cedole: {formatEUR(stats.redeemed)}
            </p>
          </div>
        </div>

        {/* Charts Row: Area + Donut */}
        {showCharts && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-slate-700/70 bg-slate-800/50 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-200">Andamento Portafoglio</h3>
              <span className="text-[11px] text-slate-400">Orizzonte: {timeframe === 'MAX' ? 'Storico completo' : timeframe}</span>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={portfolioSeries} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="invGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.55} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} width={65} tickFormatter={v => `€${Math.round(Number(v) / 1000)}k`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 10, fontSize: 12, color: '#fff' }}
                    formatter={(v: number) => [formatEUR(v), 'Valore']}
                  />
                  <Area type="monotone" dataKey="value" stroke="#60a5fa" strokeWidth={2.5} fill="url(#invGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700/70 bg-slate-800/50 p-4 flex flex-col justify-between">
            <h3 className="text-xs font-semibold text-slate-200 mb-2">Allocazione Portafoglio</h3>
            {allocationData.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                Nessuno strumento con saldo positivo
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="h-40 w-36 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={allocationData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={38}
                        outerRadius={60}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {allocationData.map(entry => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 10, fontSize: 11, color: '#fff' }}
                        formatter={(v: number) => formatEUR(v)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-1.5 overflow-y-auto max-h-40 pr-1">
                  {allocationData.slice(0, 6).map(item => (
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
        )}
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={tr('Cerca strumento, controparte, categoria, Tag, note...', 'Search instrument, counterparty, category, Tag, notes...')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <select
            value={investmentFilter}
            onChange={e => setInvestmentFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti gli Investimenti / PAC', 'All Investments / Plans')}</option>
            {investments.map(inv => (
              <option key={inv.id} value={inv.id}>
                {inv.name} ({inv.type})
              </option>
            ))}
          </select>

          <select
            value={bankFilter}
            onChange={e => setBankFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti i Conti di Appoggio', 'All Linked Bank Accounts')}</option>
            {bankAccounts.map(ba => (
              <option key={ba.id} value={ba.id}>{ba.bankName}</option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={e => setYearFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti gli Anni', 'All Years')}</option>
            {dictionaries.years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={e => setMonthFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti i Mesi', 'All Months')}</option>
            {(lang === 'en' ? MONTH_NAMES_EN : MONTH_NAMES).map((m, i) => (
              <option key={i + 1} value={i + 1}>{m}</option>
            ))}
          </select>

          <select
            value={validatoFilter}
            onChange={e => setValidatoFilter(e.target.value as 'ALL' | 'SI' | 'NO')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti gli Stati', 'All Statuses')}</option>
            <option value="SI">{tr('Contabilizzato', 'Booked')}</option>
            <option value="NO">{tr('Previsto', 'Forecast')}</option>
          </select>

          <select
            value={catFilter}
            onChange={e => setCatFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutte le Categorie Principali', 'All Main Categories')}</option>
            {categories.map(c => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>

          <select
            value={tagFilter}
            onChange={e => setTagFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutti i Tag', 'All Tags')}</option>
            {dictionaries.unicos.map(u => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>

          {(search.trim() !== '' ||
            investmentFilter !== 'ALL' ||
            bankFilter !== 'ALL' ||
            yearFilter !== 'ALL' ||
            monthFilter !== 'ALL' ||
            validatoFilter !== 'ALL' ||
            catFilter !== 'ALL' ||
            tagFilter !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <Filter className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>

        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="font-semibold text-slate-700">{selectedIds.size} selezionati:</span>
            <button
              type="button"
              onClick={async () => {
                await onBulkUpdate([...selectedIds], { validato: 'SI' });
                setSelectedIds(new Set());
              }}
              className="rounded-lg bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
            >
              Contabilizza
            </button>
            <button
              type="button"
              onClick={async () => {
                await onBulkUpdate([...selectedIds], { validato: 'NO' });
                setSelectedIds(new Set());
              }}
              className="rounded-lg bg-amber-50 px-2.5 py-1 font-medium text-amber-700 hover:bg-amber-100"
            >
              Segna Previsto
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`Eliminare ${selectedIds.size} movimenti?`)) return;
                await onBulkDelete([...selectedIds]);
                setSelectedIds(new Set());
              }}
              className="rounded-lg bg-rose-50 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-100"
            >
              Elimina
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-3 text-left">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.size === filtered.length}
                    onChange={toggleAllVisible}
                  />
                </th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Stato', 'Status')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Data', 'Date')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Strumento / PAC', 'Instrument / Plan')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('CC di Appoggio', 'Settlement Account')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Categoria Principale & Tag', 'Category & Tag')}</th>
                <th className="py-3 px-2.5 text-left font-semibold">{tr('Controparte & Note', 'Counterparty & Notes')}</th>
                <th className="py-3 px-2.5 text-right font-semibold">{tr('Versato (Uscita)', 'Invested (Out)')}</th>
                <th className="py-3 px-2.5 text-right font-semibold">{tr('Accredito (Entrata)', 'Redeemed (In)')}</th>
                <th className="py-3 px-3 text-right font-semibold">{tr('Azioni', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    <TrendingUp className="mx-auto h-6 w-6 mb-2 text-slate-300" />
                    Nessun movimento di investimento o risparmio trovato con i filtri attuali.
                  </td>
                </tr>
              )}
              {filtered.map(t => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(t.id)}
                      onChange={() => toggleSelect(t.id)}
                    />
                  </td>
                  <td className="py-2.5 px-2.5">
                    <button
                      type="button"
                      onClick={() => onQuickToggleValidato(t)}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        t.validato === 'SI'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {t.validato === 'SI' ? (
                        <><CheckCircle2 className="h-3 w-3" /> Contabilizzato</>
                      ) : (
                        <><Clock className="h-3 w-3" /> Previsto</>
                      )}
                    </button>
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-700">{formatDateIT(t.data)}</td>
                  <td className="py-2.5 px-2.5 font-semibold text-emerald-800">
                    {invNameById(t.targetInvestmentId) || 'Risparmio / Investimento'}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-600">{bankNameById(t.bankAccountId)}</td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-medium text-slate-800">{t.categoriaPrincipale}</div>
                    {t.sottoCategoria && <div className="text-[11px] text-slate-500">{t.sottoCategoria}</div>}
                    {t.unico && (
                      <span className="mt-0.5 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                        {t.unico}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-medium text-slate-800">{t.mandanteRicevente || '—'}</div>
                    {t.note && <div className="text-[11px] text-slate-500">{t.note}</div>}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-semibold text-indigo-700 tabular-nums">
                    {t.uscite > 0 ? formatEUR(t.uscite) : '—'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                    {t.entrate > 0 ? formatEUR(t.entrate) : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(t, true)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Visualizza"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(t, false)}
                        className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700"
                        title="Modifica"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(t.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Elimina"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
