import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Scale,
  CreditCard,
  PiggyBank,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { BankAccount, CategoryItem, CreditCardMovement, FundSummary, InvestmentAccount, TransactionRecord } from '../types';
import { useLanguage } from '../utils/LanguageContext';
import {
  MONTH_NAMES,
  aggregateByCategory,
  computeAnnualSummary,
  formatDateIT,
  formatEUR,
} from '../utils/finance';

interface Props {
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  categories: CategoryItem[];
  bankAccounts: BankAccount[];
  investments?: InvestmentAccount[];
  funds: FundSummary[];
  years: number[];
  selectedYear: number;
  onSelectYear: (y: number) => void;
  onQuickValidate: (record: TransactionRecord | CreditCardMovement) => Promise<void>;
  onEditRecord: (record: TransactionRecord | CreditCardMovement) => void;
}

export const OverviewView: React.FC<Props> = ({
  transactions,
  creditCardMovements,
  categories,
  bankAccounts,
  investments = [],
  funds,
  years,
  selectedYear,
  onSelectYear,
  onQuickValidate,
  onEditRecord,
}) => {
  const { lang, tr } = useLanguage();
  const MONTH_NAMES_EN = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const monthLabel = (m: number) => (lang === 'en' ? MONTH_NAMES_EN[m - 1] : MONTH_NAMES[m - 1]) || '';
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [validatoMode, setValidatoMode] = useState<'ALL' | 'SI' | 'NO'>('ALL');
  const [includeCC, setIncludeCC] = useState(true);
  const [excludeExtraordinary, setExcludeExtraordinary] = useState(false);
  const [expandedCat, setExpandedCat] = useState<string | null>(null);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [chartStyle, setChartStyle] = useState<'area' | 'bar'>('area');

  const toggleBankId = (id: string) => {
    setSelectedBankIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const bankFilteredTx = useMemo(() => {
    return transactions.filter(t => {
      if (selectedBankIds.length > 0 && !selectedBankIds.includes(t.bankAccountId || '')) return false;
      if (excludeExtraordinary && t.isExtraordinary) return false;
      return true;
    });
  }, [transactions, selectedBankIds, excludeExtraordinary]);

  const annual = useMemo(
    () =>
      computeAnnualSummary(bankFilteredTx, creditCardMovements, selectedYear, categories, {
        includeCreditCard: includeCC,
        validatoFilter: validatoMode,
        excludeCardSettlementInBank: true,
      }),
    [bankFilteredTx, creditCardMovements, selectedYear, categories, includeCC, validatoMode]
  );

  const currentMonthBucket = annual.months[selectedMonth - 1] || annual.months[0];

  const realBankBalance = useMemo(() => {
    const activeAccounts = selectedBankIds.length > 0
      ? bankAccounts.filter(b => selectedBankIds.includes(b.id))
      : bankAccounts;
    const initBal = activeAccounts.reduce((s, b) => s + Number(b.initialBalance || 0), 0);
    const netSI = bankFilteredTx
      .filter(t => t.validato === 'SI')
      .reduce((s, t) => s + Number(t.entrate || 0) - Number(t.uscite || 0), 0);
    return initBal + netSI;
  }, [bankAccounts, selectedBankIds, bankFilteredTx]);

  // Next month's Credit Card impact (purchases in selectedMonth -> hit next month)
  const nextMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;
  const nextYear = selectedMonth === 12 ? selectedYear + 1 : selectedYear;
  const nextMonthCardBill = useMemo(() => {
    return creditCardMovements
      .filter(c => !c.isSettlement && Number(c.bgtYear) === nextYear && Number(c.bgtMonth) === nextMonth)
      .reduce((acc, c) => acc + Number(c.uscite || 0), 0);
  }, [creditCardMovements, nextMonth, nextYear]);

  // Risparmio & Investimenti (annual flow + total portfolio with initialBalance)
  const investmentsSummary = useMemo(() => {
    const isInv = (t: TransactionRecord) =>
      Boolean(t.targetInvestmentId) || t.categoriaPrincipale === 'Risparmio & Investimenti';
    const annualNet = bankFilteredTx
      .filter(t => isInv(t) && Number(t.bgtYear) === selectedYear && (validatoMode === 'ALL' || t.validato === validatoMode))
      .reduce((s, t) => s + Number(t.uscite || 0) - Number(t.entrate || 0), 0);
    const activeInvs =
      selectedBankIds.length > 0 ? investments.filter(i => selectedBankIds.includes(i.bankAccountId)) : investments;
    const initialSum = activeInvs.reduce((s, i) => s + Number(i.initialBalance || 0), 0);
    const historicalNet = bankFilteredTx
      .filter(t => isInv(t) && t.validato === 'SI')
      .reduce((s, t) => s + Number(t.uscite || 0) - Number(t.entrate || 0), 0);
    return {
      annualNet,
      totalPortfolio: initialSum + historicalNet,
      count: activeInvs.length,
    };
  }, [bankFilteredTx, selectedYear, validatoMode, investments, selectedBankIds]);

  const annualCreditCardSpend = useMemo(() => {
    return creditCardMovements
      .filter(c => !c.isSettlement && Number(c.bgtYear) === selectedYear && (validatoMode === 'ALL' || c.validato === validatoMode))
      .reduce((s, c) => s + Number(c.uscite || 0), 0);
  }, [creditCardMovements, selectedYear, validatoMode]);

  // Category aggregation for selected year (or month)
  const [catScope, setCatScope] = useState<'year' | 'month'>('year');
  const scopedRecords = useMemo(() => {
    const pool = includeCC
      ? [...transactions.filter(t => !t.isCardSettlement), ...creditCardMovements.filter(c => !c.isSettlement)]
      : transactions;
    return pool.filter(r => {
      if (Number(r.bgtYear) !== selectedYear) return false;
      if (validatoMode !== 'ALL' && r.validato !== validatoMode) return false;
      if (catScope === 'month' && Number(r.bgtMonth) !== selectedMonth) return false;
      return true;
    });
  }, [transactions, creditCardMovements, includeCC, selectedYear, validatoMode, catScope, selectedMonth]);

  const categoryBreakdown = useMemo(() => aggregateByCategory(scopedRecords, 'USCITA'), [scopedRecords]);

  // Unvalidated forecasts for selected month/year
  const unvalidatedQueue = useMemo(() => {
    const pool: (TransactionRecord | CreditCardMovement)[] = [...transactions, ...creditCardMovements];
    return pool
      .filter(r => r.validato === 'NO' && Number(r.bgtYear) === selectedYear && Number(r.bgtMonth) === selectedMonth)
      .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  }, [transactions, creditCardMovements, selectedYear, selectedMonth]);

  const unvalidatedNetTotal = useMemo(() => {
    return unvalidatedQueue.reduce((sum, r) => {
      return sum + (r.type === 'ENTRATA' ? Number(r.entrate || 0) : -Number(r.uscite || 0));
    }, 0);
  }, [unvalidatedQueue]);

  const chartData = annual.months.map(m => ({
    name: m.shortLabel,
    Entrate: Math.round(m.entrate * 100) / 100,
    Uscite: Math.round(m.uscite * 100) / 100,
    Balance: Math.round(m.balance * 100) / 100,
  }));

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-0.5">{tr('Anno Budget', 'Budget Year')}</label>
            <select
              value={selectedYear}
              onChange={e => onSelectYear(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              {years.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(['ALL', 'SI', 'NO'] as const).map(mode => (
              <button
                key={mode}
                onClick={() => setValidatoMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  validatoMode === mode ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'ALL'
                  ? tr('Tutti (Contabilizzati + Previsti)', 'All (Booked + Forecast)')
                  : mode === 'SI'
                    ? tr('Solo Contabilizzati', 'Booked Only')
                    : tr('Solo Previsti', 'Forecast Only')}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={includeCC}
              onChange={e => setIncludeCC(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-violet-600"
            />
            {tr('Includi Carta di Credito', 'Include Credit Card')}
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-1.5 text-xs font-medium text-amber-900 cursor-pointer hover:bg-amber-100/50">
            <input
              type="checkbox"
              checked={excludeExtraordinary}
              onChange={e => setExcludeExtraordinary(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-amber-600"
            />
            {tr('Escludi Straordinarie', 'Exclude Extraordinary')}
          </label>
        </div>

        {bankAccounts.length > 0 && (
          <div className="w-full flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">{tr('Conti Correnti:', 'Bank Accounts:')}</span>
            {bankAccounts.map(ba => {
              const active = selectedBankIds.includes(ba.id);
              return (
                <button
                  key={ba.id}
                  type="button"
                  onClick={() => toggleBankId(ba.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {ba.bankName}
                </button>
              );
            })}
            {selectedBankIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedBankIds([])}
                className="text-[11px] text-slate-500 underline ml-1"
              >
                Tutti
              </button>
            )}
          </div>
        )}
      </div>

      {/* Annual Recap KPI Cards — Hero Verdict + 4 Supporting */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {tr(`Riepilogo Anno ${selectedYear}`, `Annual Recap ${selectedYear}`)}
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4">
          {/* Hero Verdict Card */}
          <div className="xl:col-span-2 rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                {tr('Saldo Reale Conto', 'Actual Bank Balance')}
              </span>
              <span className="rounded-xl bg-indigo-100 p-2 text-indigo-600">
                <Scale className="h-4 w-4" />
              </span>
            </div>
            <div
              className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
                realBankBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
              }`}
            >
              {formatEUR(realBankBalance)}
            </div>
            <div className="mt-3 pt-2.5 border-t border-indigo-100/80 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-500 font-medium">{tr(`Balance ${selectedYear}`, `Balance ${selectedYear}`)}</span>
              <span className={`font-bold ${annual.totBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {annual.totBalance >= 0 ? '+' : ''}{formatEUR(annual.totBalance)}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{tr(`Entrate (${selectedYear})`, `Income (${selectedYear})`)}</span>
              <span className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600">
                <TrendingUp className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-emerald-700 tabular-nums">
              {formatEUR(annual.totEntrate)}
            </div>
            <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
              {monthLabel(selectedMonth)}: <span className="font-semibold text-slate-700">{formatEUR(currentMonthBucket.entrate)}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{tr(`Uscite (${selectedYear})`, `Expenses (${selectedYear})`)}</span>
              <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600">
                <TrendingDown className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
              {formatEUR(annual.totUscite)}
            </div>
            <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
              {monthLabel(selectedMonth)}: <span className="font-semibold text-slate-700">{formatEUR(currentMonthBucket.uscite)}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{tr(`Carta (${selectedYear})`, `Card (${selectedYear})`)}</span>
              <span className="rounded-lg bg-violet-50 p-1.5 text-violet-600">
                <CreditCard className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-violet-700 tabular-nums">
              {formatEUR(annualCreditCardSpend)}
            </div>
            <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
              {tr('Addebito', 'Bill')} {monthLabel(nextMonth)}: <span className="font-semibold text-violet-700">{formatEUR(nextMonthCardBill)}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{tr('Investimenti', 'Investments')}</span>
              <span className="rounded-lg bg-cyan-50 p-1.5 text-cyan-600">
                <PiggyBank className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 text-xl font-bold text-cyan-700 tabular-nums">
              {formatEUR(investmentsSummary.annualNet)}
            </div>
            <div className="mt-2 text-[11px] text-slate-500 tabular-nums">
              {tr('Totale:', 'Total:')} <span className="font-semibold text-cyan-700">{formatEUR(investmentsSummary.totalPortfolio)}</span> ({investmentsSummary.count})
            </div>
          </div>
        </div>
      </div>

      {/* Main Chart + Focus Mese & Unvalidated Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-3">
          <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 p-5 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {tr(`Flusso Mensile Entrate vs Uscite (${selectedYear})`, `Monthly Cash Flow: Income vs Expenses (${selectedYear})`)}
              </h3>
              <p className="text-xs text-slate-400">
                {tr('Aggregazione mensile per Anno Assegnazione BGT', 'Monthly aggregation by Budget Year')}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-xl bg-slate-800/90 p-1 border border-slate-700/70 text-[11px]">
                <button
                  type="button"
                  onClick={() => setChartStyle('area')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartStyle === 'area' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Area
                </button>
                <button
                  type="button"
                  onClick={() => setChartStyle('bar')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartStyle === 'bar' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Barre
                </button>
              </div>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              {chartStyle === 'area' ? (
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ovEntGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="ovUscGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => `€${Math.round(v / 1000)}k`} />
                  <Tooltip
                    formatter={(value: number) => formatEUR(value)}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#fff' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                  <Area type="monotone" dataKey="Entrate" stroke="#34d399" strokeWidth={2.5} fill="url(#ovEntGrad)" />
                  <Area type="monotone" dataKey="Uscite" stroke="#fb7185" strokeWidth={2.5} fill="url(#ovUscGrad)" />
                </AreaChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => `€${Math.round(v / 1000)}k`} />
                  <Tooltip
                    formatter={(value: number) => formatEUR(value)}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#fff' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                  <Bar dataKey="Entrate" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Uscite" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
          </div>

          {/* Selezione Mese Focus sotto il grafico */}
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {tr('Mese Focus', 'Focus Month')}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {annual.months.map(m => (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setSelectedMonth(m.month)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    m.month === selectedMonth
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Focus Mese + Unvalidated Forecast Queue */}
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {tr(`Focus ${monthLabel(selectedMonth)} ${selectedYear}`, `${monthLabel(selectedMonth)} ${selectedYear} Focus`)}
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-[11px] text-slate-500">{tr('Entrate', 'Income')}</div>
                <div className="font-bold text-emerald-700">{formatEUR(currentMonthBucket.entrate)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-[11px] text-slate-500">{tr('Uscite', 'Expenses')}</div>
                <div className="font-bold text-slate-900">{formatEUR(currentMonthBucket.uscite)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-[11px] text-slate-500">{tr('Balance', 'Balance')}</div>
                <div className={`font-bold ${currentMonthBucket.balance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {formatEUR(currentMonthBucket.balance)}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-[11px] text-slate-500">{tr(`Carta (${monthLabel(nextMonth)})`, `Card (${monthLabel(nextMonth)})`)}</div>
                <div className="font-bold text-violet-700">{formatEUR(nextMonthCardBill)}</div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col flex-1">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                {tr('Movimenti Previsti', 'Forecasted Movements')} ({monthLabel(selectedMonth)})
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              {unvalidatedQueue.length > 0 && (
                <span
                  className={`text-xs font-bold tabular-nums ${
                    unvalidatedNetTotal >= 0 ? 'text-emerald-700' : 'text-slate-700'
                  }`}
                >
                  {unvalidatedNetTotal >= 0 ? '+' : ''}
                  {formatEUR(unvalidatedNetTotal)}
                </span>
              )}
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                {unvalidatedQueue.length}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            {tr(
              'Voci in stato Previsto per il mese selezionato. Clicca per contabilizzarle.',
              'Forecasted items for the selected month. Click to mark as booked.'
            )}
          </p>
          <div className="flex-1 overflow-y-auto space-y-2 max-h-64 pr-1">
            {unvalidatedQueue.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                {tr(
                  `Nessuna voce forecast in attesa per ${monthLabel(selectedMonth)} ${selectedYear}.`,
                  `No pending forecast items for ${monthLabel(selectedMonth)} ${selectedYear}.`
                )}
              </div>
            ) : (
              unvalidatedQueue.map(item => {
                const amt = item.type === 'ENTRATA' ? item.entrate : item.uscite;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 hover:bg-slate-100/70 transition"
                  >
                    <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onEditRecord(item)}>
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-800">
                          {item.categoriaPrincipale || 'Senza Categoria'}
                        </span>
                        {item.unico && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                            {item.unico}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {formatDateIT(item.data)} · {item.noteSpesa || item.note || '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          item.type === 'ENTRATA' ? 'text-emerald-700' : 'text-slate-800'
                        }`}
                      >
                        {item.type === 'ENTRATA' ? '+' : '-'}
                        {formatEUR(amt)}
                      </span>
                      <button
                        onClick={() => onQuickValidate(item)}
                        title={tr('Contabilizza ora (SI)', 'Mark as booked (SI)')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{tr('Valida', 'Book')}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        </div>
      </div>

      {/* Monthly Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">{tr(`Riepilogo Mensile ${selectedYear}`, `Monthly Summary ${selectedYear}`)}</h3>
          <span className="text-xs text-slate-500">
            {tr('Disponibilità incrementale mensile', 'Monthly cumulative balance')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold sticky left-0 bg-slate-50">{tr('Voce', 'Item')}</th>
                {annual.months.map(m => (
                  <th
                    key={m.month}
                    onClick={() => setSelectedMonth(m.month)}
                    className={`py-2.5 px-2.5 text-right font-semibold cursor-pointer hover:text-indigo-700 ${
                      m.month === selectedMonth ? 'bg-indigo-50/70 text-indigo-700' : ''
                    }`}
                  >
                    {m.shortLabel}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right font-bold bg-slate-100 text-slate-900">{tr('TOT Anno', 'Year Total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              <tr>
                <td className="py-2.5 px-3 font-semibold text-emerald-700 sticky left-0 bg-white">{tr('TOT Entrate', 'Total Income')}</td>
                {annual.months.map(m => (
                  <td key={m.month} className={`py-2.5 px-2.5 text-right ${m.month === selectedMonth ? 'bg-indigo-50/30' : ''}`}>
                    {formatEUR(m.entrate)}
                  </td>
                ))}
                <td className="py-2.5 px-3 text-right font-bold text-emerald-700 bg-slate-50">
                  {formatEUR(annual.totEntrate)}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-semibold text-rose-600 sticky left-0 bg-white">{tr('TOT Uscite', 'Total Expenses')}</td>
                {annual.months.map(m => (
                  <td key={m.month} className={`py-2.5 px-2.5 text-right ${m.month === selectedMonth ? 'bg-indigo-50/30' : ''}`}>
                    {formatEUR(m.uscite)}
                  </td>
                ))}
                <td className="py-2.5 px-3 text-right font-bold text-rose-600 bg-slate-50">
                  {formatEUR(annual.totUscite)}
                </td>
              </tr>
              <tr className="bg-slate-50/50">
                <td className="py-2.5 px-3 font-semibold text-slate-800 sticky left-0 bg-slate-50">Balance CC</td>
                {annual.months.map(m => (
                  <td
                    key={m.month}
                    className={`py-2.5 px-2.5 text-right font-semibold ${
                      m.balance >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    } ${m.month === selectedMonth ? 'bg-indigo-50/40' : ''}`}
                  >
                    {formatEUR(m.balance)}
                  </td>
                ))}
                <td
                  className={`py-2.5 px-3 text-right font-bold bg-slate-100 ${
                    annual.totBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {formatEUR(annual.totBalance)}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-medium text-slate-600 sticky left-0 bg-white">Incremental Ava.</td>
                {annual.months.map(m => (
                  <td
                    key={m.month}
                    className={`py-2.5 px-2.5 text-right ${
                      m.incremental >= 0 ? 'text-indigo-700' : 'text-rose-500'
                    } ${m.month === selectedMonth ? 'bg-indigo-50/30' : ''}`}
                  >
                    {formatEUR(m.incremental)}
                  </td>
                ))}
                <td className="py-2.5 px-3 text-right font-bold text-indigo-700 bg-slate-50">
                  {formatEUR(annual.months[11]?.incremental || 0)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Hierarchical Drill-Down + Accantonamenti/Funds */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {tr('Aggregazione Spese per Categoria & Sotto-Categoria', 'Expenses by Category & Subcategory')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  'Clicca su una categoria per esplorare il dettaglio Note Spesa / Sub-Categorie',
                  'Click a category to explore subcategory details'
                )}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                onClick={() => setCatScope('year')}
                className={`px-2.5 py-1 rounded-md font-medium ${catScope === 'year' ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-600'}`}
              >
                {tr('Anno', 'Year')} {selectedYear}
              </button>
              <button
                onClick={() => setCatScope('month')}
                className={`px-2.5 py-1 rounded-md font-medium ${catScope === 'month' ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-600'}`}
              >
                {monthLabel(selectedMonth)}
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {categoryBreakdown.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                {tr('Nessuna spesa trovata per il periodo selezionato.', 'No expenses found for the selected period.')}
              </div>
            ) : (
              categoryBreakdown.map(cat => {
                const totalAll = categoryBreakdown.reduce((s, c) => s + c.uscite, 0) || 1;
                const pct = Math.round((cat.uscite / totalAll) * 1000) / 10;
                const isOpen = expandedCat === cat.categoria;
                return (
                  <div key={cat.categoria} className="rounded-xl border border-slate-100 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedCat(isOpen ? null : cat.categoria)}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50/70 hover:bg-slate-100/80 transition text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                        <span className="text-xs font-semibold text-slate-800 truncate">{cat.categoria}</span>
                        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {cat.count} voci
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="hidden sm:block w-24 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <span className="text-[11px] text-slate-500 w-10 text-right tabular-nums">{pct}%</span>
                        <span className="text-xs font-bold text-slate-900 tabular-nums w-24 text-right">
                          {formatEUR(cat.uscite)}
                        </span>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="bg-white px-4 py-2.5 border-t border-slate-100 space-y-1.5">
                        {cat.subcategories.map(sub => (
                          <div key={sub.name} className="flex items-center justify-between text-xs text-slate-600">
                            <span className="truncate">
                              {sub.name} <span className="text-slate-400">({sub.count})</span>
                            </span>
                            <span className="font-semibold text-slate-800 tabular-nums">{formatEUR(sub.amount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Investimenti & Risparmi */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-cyan-600" />
            <h3 className="text-sm font-semibold text-slate-900">{tr('Investimenti & Risparmi', 'Investments & Savings')}</h3>
          </div>
          <div className="space-y-2">
            {investments.length === 0 ? (
              <p className="text-xs text-slate-400">{tr('Nessuno strumento configurato in Impostazioni.', 'No instruments configured in Settings.')}</p>
            ) : (
              investments.map(inv => {
                const netMov = bankFilteredTx
                  .filter(t => t.targetInvestmentId === inv.id && t.validato === 'SI')
                  .reduce((s, t) => s + Number(t.uscite || 0) - Number(t.entrate || 0), 0);
                const val = Number(inv.initialBalance || 0) + netMov;
                return (
                  <div key={inv.id} className="flex items-center justify-between rounded-xl bg-cyan-50/50 border border-cyan-100 px-3 py-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">{inv.name}</div>
                      <div className="text-[10px] text-slate-500">{inv.type}</div>
                    </div>
                    <span className="text-xs font-bold text-cyan-800 tabular-nums">{formatEUR(val)}</span>
                  </div>
                );
              })
            )}
          </div>

          {funds.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Piani PAC-FONDI (da Excel)
              </div>
              {funds.map((f, i) => (
                <div key={i} className="rounded-xl border border-slate-100 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold text-slate-800">
                    <span className="truncate">{f.fondo}</span>
                    <span className="text-[10px] rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">{f.cc}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>Actual: <strong className="text-slate-800">{formatEUR(f.actual)}</strong></span>
                    <span>Forecast: <strong className="text-indigo-700">{formatEUR(f.fullForecast)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
