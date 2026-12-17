import React, { useMemo, useState } from 'react';
import { TrendingUp, Activity, CreditCard, Wallet, Calendar } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import type { BankAccount, CategoryItem, CreditCardConfig, CreditCardMovement, TransactionRecord } from '../types';
import { MONTH_NAMES, computeAnnualSummary, formatDateIT, formatEUR } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';

interface Props {
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  categories: CategoryItem[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  payrollSnapshots: Record<number, Record<number, number>>;
  years: number[];
  selectedYear: number;
  onSelectYear: (y: number) => void;
}

export const SpendingCurveView: React.FC<Props> = ({
  transactions,
  creditCardMovements,
  categories,
  bankAccounts,
  creditCards,
  payrollSnapshots,
  years,
  selectedYear,
  onSelectYear,
}) => {
  const { tr } = useLanguage();
  const [validatoMode, setValidatoMode] = useState<'ALL' | 'SI' | 'NO'>('ALL');
  const [inspectMonth, setInspectMonth] = useState<number>(new Date().getMonth() + 1);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [subCatFilter, setSubCatFilter] = useState<string>('ALL');
  const [breakdownCardIds, setBreakdownCardIds] = useState<string[]>(() => creditCards.map(c => c.id));
  const [breakdownCatNames, setBreakdownCatNames] = useState<string[]>([]);

  const toggleBankId = (id: string) => {
    setSelectedBankIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleBreakdownCard = (id: string) => {
    setBreakdownCardIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleBreakdownCat = (name: string) => {
    setBreakdownCatNames(prev => (prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]));
  };

  const bankFilteredTx = useMemo(() => {
    return transactions.filter(t => {
      if (selectedBankIds.length > 0 && !selectedBankIds.includes(t.bankAccountId || '')) return false;
      if (catFilter !== 'ALL' && t.categoriaPrincipale !== catFilter) return false;
      if (subCatFilter !== 'ALL' && t.sottoCategoria !== subCatFilter) return false;
      return true;
    });
  }, [transactions, selectedBankIds, catFilter, subCatFilter]);

  const catFilteredCC = useMemo(() => {
    return creditCardMovements.filter(c => {
      if (catFilter !== 'ALL' && c.categoriaPrincipale !== catFilter) return false;
      if (subCatFilter !== 'ALL' && c.sottoCategoria !== subCatFilter) return false;
      return true;
    });
  }, [creditCardMovements, catFilter, subCatFilter]);

  const summary = useMemo(
    () =>
      computeAnnualSummary(bankFilteredTx, catFilteredCC, selectedYear, categories, {
        includeCreditCard: true,
        validatoFilter: validatoMode,
        excludeCardSettlementInBank: catFilter !== 'Carta di Credito',
      }),
    [bankFilteredTx, catFilteredCC, selectedYear, categories, validatoMode, catFilter]
  );

  const saldoProgressivoLabel = tr('Saldo Progressivo', 'Cumulative Balance');
  const chartData = summary.months.map(m => ({
    name: m.shortLabel,
    Entrate: Math.round(m.entrate * 100) / 100,
    Uscite: -Math.round(m.uscite * 100) / 100,
    'Balance CC': Math.round(m.balance * 100) / 100,
    [saldoProgressivoLabel]: Math.round(m.incremental * 100) / 100,
    'Entrate Incr.': Math.round(m.incrementalEntrate * 100) / 100,
    'Uscite Incr.': -Math.round(m.incrementalUscite * 100) / 100,
  }));

  // Month Drill-Down Inspector (R35-R46 of SPENDING CURVE)
  const inspected = summary.months[inspectMonth - 1] || summary.months[0];
  const balanceTillPrev = inspectMonth > 1 ? summary.months[inspectMonth - 2].incremental : 0;
  const fullPotential = balanceTillPrev + inspected.balance;

  const nextMonth = inspectMonth === 12 ? 1 : inspectMonth + 1;
  const nextYear = inspectMonth === 12 ? selectedYear + 1 : selectedYear;
  const nextMonthCC = useMemo(
    () =>
      creditCardMovements
        .filter(c => !c.isSettlement && Number(c.bgtYear) === nextYear && Number(c.bgtMonth) === nextMonth)
        .reduce((s, c) => s + Number(c.uscite || 0), 0),
    [creditCardMovements, nextMonth, nextYear]
  );

  const monthRecords = useMemo(() => {
    const pool = [...transactions.filter(t => !t.isCardSettlement), ...creditCardMovements.filter(c => !c.isSettlement)];
    return pool
      .filter(r => {
        if (Number(r.bgtYear) !== selectedYear || Number(r.bgtMonth) !== inspectMonth) return false;
        if (validatoMode !== 'ALL' && r.validato !== validatoMode) return false;
        return true;
      })
      .sort((a, b) => (b.uscite + b.entrate) - (a.uscite + a.entrate));
  }, [transactions, creditCardMovements, selectedYear, inspectMonth, validatoMode]);

  const payrollForYear = payrollSnapshots[selectedYear] || {};

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Spending Curve & Proiezione Disponibilità</h2>
            <p className="text-xs text-slate-500">
              Curva entrate/uscite incrementali, stato validato vs forecast e ispezione dettagliata mensile.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedYear}
            onChange={e => onSelectYear(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
          >
            {years.map(y => (
              <option key={y} value={y}>Anno {y}</option>
            ))}
          </select>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
            {(['ALL', 'SI', 'NO'] as const).map(m => (
              <button
                key={m}
                onClick={() => setValidatoMode(m)}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  validatoMode === m ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                }`}
              >
                {m === 'ALL' ? 'Tutti (Contabilizzati + Previsti)' : m === 'SI' ? 'Contabilizzati' : 'Previsti'}
              </button>
            ))}
          </div>

          <select
            value={catFilter}
            onChange={e => {
              setCatFilter(e.target.value);
              setSubCatFilter('ALL');
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="ALL">{tr('Tutte le Categorie', 'All Categories')}</option>
            {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>

          <select
            value={subCatFilter}
            onChange={e => setSubCatFilter(e.target.value)}
            disabled={catFilter === 'ALL'}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
          >
            <option value="ALL">{tr('Tutte le Sotto-Categorie', 'All Subcategories')}</option>
            {(categories.find(c => c.name === catFilter)?.subcategories || []).map(sub => (
              <option key={sub} value={sub}>{sub}</option>
            ))}
          </select>
        </div>

        {bankAccounts.length > 0 && (
          <div className="w-full flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Conti Correnti:</span>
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

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 p-5 text-white shadow-sm">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-white">
              {tr(`Flusso Mensile & ${saldoProgressivoLabel} (${selectedYear})`, `Monthly Flow & ${saldoProgressivoLabel} (${selectedYear})`)}
            </h3>
            <p className="text-xs text-slate-400">Barre Entrate/Uscite vs Linea {saldoProgressivoLabel}</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v: number) => `€${Math.round(v / 1000)}k`} width={60} axisLine={false} tickLine={false} />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <Tooltip formatter={(v: number) => formatEUR(v)} contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#fff' }} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                <Bar dataKey="Entrate" fill="#10b981" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Uscite" fill="#f43f5e" radius={[5, 5, 0, 0]} />
                <Line type="monotone" dataKey={saldoProgressivoLabel} stroke="#60a5fa" strokeWidth={2.5} dot={{ r: 3, fill: '#60a5fa' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 p-5 text-white shadow-sm">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-white">
              {tr(`Curva Cumulata Entrate vs Uscite (${selectedYear})`, `Cumulative Income vs Expenses Curve (${selectedYear})`)}
            </h3>
            <p className="text-xs text-slate-400">ENTRATE Incr. vs USCITE Incr. da Gennaio a Dicembre</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="scEntGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="scUscGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v: number) => `€${Math.round(v / 1000)}k`} width={60} axisLine={false} tickLine={false} />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <Tooltip formatter={(v: number) => formatEUR(v)} contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#fff' }} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                <Area type="monotone" dataKey="Entrate Incr." stroke="#34d399" fill="url(#scEntGrad)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="Uscite Incr." stroke="#fb7185" fill="url(#scUscGrad)" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full SPENDING CURVE Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {tr(`Tabella Spending Curve — ${selectedYear}`, `Spending Curve Table — ${selectedYear}`)}
          </h3>
          <span className="text-xs text-slate-500">Clicca su un mese per ispezionarne il dettaglio qui sotto</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold sticky left-0 bg-slate-50">Metrica</th>
                {summary.months.map(m => (
                  <th
                    key={m.month}
                    onClick={() => setInspectMonth(m.month)}
                    className={`py-2.5 px-2 text-right font-semibold cursor-pointer hover:text-indigo-700 ${
                      m.month === inspectMonth ? 'bg-indigo-50 text-indigo-700' : ''
                    }`}
                  >
                    {m.shortLabel}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right font-semibold bg-amber-50/60 text-amber-800">BGT (M13)</th>
                <th className="py-2.5 px-3 text-right font-bold bg-slate-100">TOT Anno</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2 px-3 font-semibold text-emerald-700 sticky left-0 bg-white">TOT ENTRATE</td>
                {summary.months.map(m => <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.entrate)}</td>)}
                <td className="py-2 px-3 text-right bg-amber-50/30">{formatEUR(summary.bgtEntrate)}</td>
                <td className="py-2 px-3 text-right font-bold bg-slate-50 text-emerald-700">{formatEUR(summary.totEntrate + summary.bgtEntrate)}</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold text-rose-600 sticky left-0 bg-white">TOT USCITE</td>
                {summary.months.map(m => <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.uscite)}</td>)}
                <td className="py-2 px-3 text-right bg-amber-50/30">{formatEUR(summary.bgtUscite)}</td>
                <td className="py-2 px-3 text-right font-bold bg-slate-50 text-rose-600">{formatEUR(summary.totUscite + summary.bgtUscite)}</td>
              </tr>
              <tr className="bg-slate-50/50">
                <td className="py-2 px-3 font-semibold text-slate-900 sticky left-0 bg-slate-50">Balance CC</td>
                {summary.months.map(m => (
                  <td key={m.month} className={`py-2 px-2 text-right font-semibold ${m.balance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {formatEUR(m.balance)}
                  </td>
                ))}
                <td className="py-2 px-3 text-right font-semibold bg-amber-50/40">{formatEUR(summary.bgtBalance)}</td>
                <td className="py-2 px-3 text-right font-bold bg-slate-100">{formatEUR(summary.fullBalance)}</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold text-indigo-700 sticky left-0 bg-white">{saldoProgressivoLabel}</td>
                {summary.months.map(m => (
                  <td key={m.month} className={`py-2 px-2 text-right font-semibold ${m.incremental >= 0 ? 'text-indigo-700' : 'text-rose-500'}`}>
                    {formatEUR(m.incremental)}
                  </td>
                ))}
                <td className="py-2 px-3 text-right text-slate-400 bg-amber-50/30">—</td>
                <td className="py-2 px-3 text-right font-bold bg-slate-50">{formatEUR(summary.months[11]?.incremental || 0)}</td>
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-600 sticky left-0 bg-white">Entrate Contabilizzate</td>
                {summary.months.map(m => <td key={m.month} className="py-2 px-2 text-right text-slate-600">{formatEUR(m.entrateValidated)}</td>)}
                <td className="py-2 px-3 text-right text-slate-400 bg-amber-50/30">—</td>
                <td className="py-2 px-3 text-right font-semibold bg-slate-50">
                  {formatEUR(summary.months.reduce((s, m) => s + m.entrateValidated, 0))}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-600 sticky left-0 bg-white">Uscite Contabilizzate</td>
                {summary.months.map(m => <td key={m.month} className="py-2 px-2 text-right text-slate-600">{formatEUR(m.usciteValidated)}</td>)}
                <td className="py-2 px-3 text-right text-slate-400 bg-amber-50/30">—</td>
                <td className="py-2 px-3 text-right font-semibold bg-slate-50">
                  {formatEUR(summary.months.reduce((s, m) => s + m.usciteValidated, 0))}
                </td>
              </tr>
              {Object.keys(payrollForYear).length > 0 && (
                <tr className="bg-indigo-50/30">
                  <td className="py-2 px-3 font-medium text-indigo-800 sticky left-0 bg-indigo-50/50">Status at PayRoll</td>
                  {summary.months.map(m => (
                    <td key={m.month} className="py-2 px-2 text-right text-indigo-800">
                      {payrollForYear[m.month] ? formatEUR(payrollForYear[m.month]) : '—'}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right text-slate-400 bg-amber-50/30">—</td>
                  <td className="py-2 px-3 text-right bg-slate-50">—</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Additional Selectable Breakdown Table: Credit Cards & Principal Categories */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {tr('Dettaglio Selezionabile: Carte di Credito & Categorie Principali', 'Selectable Breakdown: Credit Cards & Categories')} ({selectedYear})
            </h3>
            <span className="text-xs text-slate-500">Seleziona le voci da confrontare mese per mese</span>
          </div>
          {creditCards.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Carte di Credito:</span>
              {creditCards.map(cc => {
                const active = breakdownCardIds.includes(cc.id);
                return (
                  <button
                    key={cc.id}
                    type="button"
                    onClick={() => toggleBreakdownCard(cc.id)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition ${
                      active
                        ? 'border-violet-500 bg-violet-50 text-violet-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {cc.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Categorie Principali:</span>
            {categories.map(cat => {
              const active = breakdownCatNames.includes(cat.name);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleBreakdownCat(cat.name)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold sticky left-0 bg-slate-50">Voce Selezionata</th>
                {summary.months.map(m => (
                  <th key={m.month} className="py-2.5 px-2 text-right font-semibold">{m.shortLabel}</th>
                ))}
                <th className="py-2.5 px-3 text-right font-bold bg-slate-100">TOT Anno</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {creditCards
                .filter(cc => breakdownCardIds.includes(cc.id))
                .map(cc => {
                  const monthlyTotals = summary.months.map(m =>
                    creditCardMovements
                      .filter(
                        c =>
                          !c.isSettlement &&
                          c.creditCardId === cc.id &&
                          Number(c.bgtYear) === selectedYear &&
                          Number(c.bgtMonth) === m.month &&
                          (validatoMode === 'ALL' || c.validato === validatoMode)
                      )
                      .reduce((s, c) => s + Number(c.uscite || 0), 0)
                  );
                  const yearTot = monthlyTotals.reduce((s, v) => s + v, 0);
                  return (
                    <tr key={`cc-${cc.id}`}>
                      <td className="py-2 px-3 font-medium text-violet-700 sticky left-0 bg-white">
                        Carta: {cc.name}
                      </td>
                      {monthlyTotals.map((val, idx) => (
                        <td key={idx} className="py-2 px-2 text-right text-violet-700">{formatEUR(val)}</td>
                      ))}
                      <td className="py-2 px-3 text-right font-bold bg-slate-50 text-violet-700">{formatEUR(yearTot)}</td>
                    </tr>
                  );
                })}
              {breakdownCatNames.map(catName => {
                const monthlyTotals = summary.months.map(m => {
                  const bankSum = bankFilteredTx
                    .filter(
                      t =>
                        !t.isCardSettlement &&
                        t.categoriaPrincipale === catName &&
                        Number(t.bgtYear) === selectedYear &&
                        Number(t.bgtMonth) === m.month &&
                        (validatoMode === 'ALL' || t.validato === validatoMode)
                    )
                    .reduce((s, t) => s + Number(t.uscite || 0) - Number(t.entrate || 0), 0);
                  const ccSum = catFilteredCC
                    .filter(
                      c =>
                        !c.isSettlement &&
                        c.categoriaPrincipale === catName &&
                        Number(c.bgtYear) === selectedYear &&
                        Number(c.bgtMonth) === m.month &&
                        (validatoMode === 'ALL' || c.validato === validatoMode)
                    )
                    .reduce((s, c) => s + Number(c.uscite || 0) - Number(c.entrate || 0), 0);
                  return bankSum + ccSum;
                });
                const yearTot = monthlyTotals.reduce((s, v) => s + v, 0);
                return (
                  <tr key={`cat-${catName}`}>
                    <td className="py-2 px-3 font-medium text-slate-800 sticky left-0 bg-white">{catName}</td>
                    {monthlyTotals.map((val, idx) => (
                      <td key={idx} className="py-2 px-2 text-right text-slate-700">{formatEUR(val)}</td>
                    ))}
                    <td className="py-2 px-3 text-right font-bold bg-slate-50 text-slate-900">{formatEUR(yearTot)}</td>
                  </tr>
                );
              })}
              {breakdownCardIds.length === 0 && breakdownCatNames.length === 0 && (
                <tr>
                  <td colSpan={14} className="py-6 text-center text-slate-400">
                    Seleziona almeno una Carta di Credito o una Categoria Principale dai filtri sopra.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Month Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">{tr('Dettaglio Mese', 'Month Detail')}</h3>
            </div>
            <select
              value={inspectMonth}
              onChange={e => setInspectMonth(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold"
            >
              {MONTH_NAMES.map((name, i) => (
                <option key={name} value={i + 1}>{name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2 text-xs tabular-nums">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">TOT ENTRATE</span>
              <span className="font-bold text-emerald-700">{formatEUR(inspected.entrate)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">TOT USCITE</span>
              <span className="font-bold text-rose-600">{formatEUR(inspected.uscite)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">{tr('Balance Mese', 'Month Balance')}</span>
              <span className={`font-bold ${inspected.balance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {formatEUR(inspected.balance)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 rounded-lg bg-indigo-50 px-2.5">
              <span className="font-semibold text-indigo-900">{tr('Saldo Conto', 'Account Balance')}</span>
              <span className="font-bold text-indigo-700">{formatEUR(fullPotential)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">{tr('Saldo Conto (Mese Precedente)', 'Account Balance (Previous Month)')}</span>
              <span className="font-semibold text-slate-800">{formatEUR(balanceTillPrev)}</span>
            </div>
          </div>

          <div className="pt-2 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between pt-2 border-t border-slate-100 text-violet-700 font-semibold">
              <span className="flex items-center gap-1">
                <CreditCard className="h-3.5 w-3.5" />
                Carta di Credito (next Month)
              </span>
              <span>{formatEUR(nextMonthCC)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Movimenti di {MONTH_NAMES[inspectMonth - 1]} {selectedYear} ({monthRecords.length})
            </h3>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <div className="flex-1 overflow-y-auto max-h-80 divide-y divide-slate-100 text-xs">
            {monthRecords.length === 0 ? (
              <div className="py-10 text-center text-slate-500">Nessun movimento in questo mese.</div>
            ) : (
              monthRecords.map(r => {
                const amt = r.type === 'ENTRATA' ? r.entrate : r.uscite;
                return (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-800 truncate">
                          {r.categoriaPrincipale || 'Senza Categoria'}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            r.validato === 'SI' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.validato}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {formatDateIT(r.data)} · {r.noteSpesa || r.mandanteRicevente || r.note || '—'}
                      </div>
                    </div>
                    <span className={`font-bold tabular-nums ${r.type === 'ENTRATA' ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {r.type === 'ENTRATA' ? '+' : '-'}
                      {formatEUR(amt)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
