import React, { useMemo, useState } from 'react';
import { SlidersHorizontal, Tag, Search } from 'lucide-react';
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
import type { BankAccount, CategoryItem, CreditCardConfig, CreditCardMovement, Dictionaries, TransactionRecord } from '../types';
import { MONTH_SHORT, formatDateIT, formatEUR } from '../utils/finance';

interface Props {
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  categories: CategoryItem[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  dictionaries: Dictionaries;
}

const YEAR_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899'];

export const FreeCheckView: React.FC<Props> = ({
  transactions,
  creditCardMovements,
  categories,
  bankAccounts,
  creditCards,
  dictionaries,
}) => {
  const [unicoFilter, setUnicoFilter] = useState<string>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [subCatFilter, setSubCatFilter] = useState<string>('ALL');
  const [bankFilter, setBankFilter] = useState<string>('ALL');
  const [cardFilter, setCardFilter] = useState<string>('ALL');
  const [mandanteFilter, setMandanteFilter] = useState<string>('ALL');
  const [textQuery, setTextQuery] = useState<string>('');
  const [includeCC, setIncludeCC] = useState<boolean>(true);
  const [chartMetric, setChartMetric] = useState<'AUTO' | 'USCITE' | 'ENTRATE' | 'NETTO'>('AUTO');
  const [chartKind, setChartKind] = useState<'bar' | 'area'>('bar');
  const [compareYears, setCompareYears] = useState<number[]>(() => {
    const avail = dictionaries.years;
    const defaults = [2025, 2026].filter(y => avail.includes(y));
    return defaults.length ? defaults : avail.slice(-2);
  });

  const toggleYear = (y: number) => {
    setCompareYears(prev => {
      if (prev.includes(y)) {
        return prev.length > 1 ? prev.filter(x => x !== y) : prev;
      }
      return [...prev, y].sort((a, b) => a - b);
    });
  };

  const matchedRecords = useMemo(() => {
    const bankPool = transactions
      .filter(t => !t.isCardSettlement)
      .filter(t => (bankFilter === 'ALL' ? true : t.bankAccountId === bankFilter));
    const ccPool = includeCC
      ? creditCardMovements
          .filter(c => !c.isSettlement)
          .filter(c => (cardFilter === 'ALL' ? true : c.creditCardId === cardFilter))
      : [];

    const pool: TransactionRecord[] =
      cardFilter !== 'ALL' && bankFilter === 'ALL'
        ? ccPool
        : bankFilter !== 'ALL' && cardFilter === 'ALL'
        ? bankPool
        : [...bankPool, ...ccPool];
    const q = textQuery.trim().toLowerCase();

    return pool.filter(r => {
      if (unicoFilter !== 'ALL' && r.unico !== unicoFilter) return false;
      if (catFilter !== 'ALL' && r.categoriaPrincipale !== catFilter) return false;
      if (subCatFilter !== 'ALL' && r.sottoCategoria !== subCatFilter) return false;
      if (mandanteFilter !== 'ALL' && r.mandanteRicevente !== mandanteFilter) return false;
      if (q) {
        const hay = [r.note, r.sottoCategoria, r.mandanteRicevente, r.categoriaPrincipale, r.unico].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, creditCardMovements, includeCC, bankFilter, cardFilter, unicoFilter, catFilter, subCatFilter, mandanteFilter, textQuery]);

  const yearTables = useMemo(() => {
    return compareYears.map(yr => {
      const months = Array.from({ length: 12 }, (_, idx) => ({
        month: idx + 1,
        label: MONTH_SHORT[idx],
        entrateCons: 0,
        entrateFor: 0,
        usciteCons: 0,
        usciteFor: 0,
        tot: 0,
      }));
      let bgtEnt = 0;
      let bgtUsc = 0;

      for (const r of matchedRecords) {
        if (Number(r.bgtYear) !== yr) continue;
        const m = Number(r.bgtMonth);
        const ent = Number(r.entrate || 0);
        const usc = Number(r.uscite || 0);
        if (m === 13) {
          bgtEnt += ent;
          bgtUsc += usc;
          continue;
        }
        if (m >= 1 && m <= 12) {
          const b = months[m - 1];
          if (r.validato === 'SI') {
            b.entrateCons += ent;
            b.usciteCons += usc;
          } else {
            b.entrateFor += ent;
            b.usciteFor += usc;
          }
          b.tot = b.entrateCons + b.entrateFor - b.usciteCons - b.usciteFor;
        }
      }

      const totEntCons = months.reduce((s, m) => s + m.entrateCons, 0);
      const totEntFor = months.reduce((s, m) => s + m.entrateFor, 0);
      const totUscCons = months.reduce((s, m) => s + m.usciteCons, 0);
      const totUscFor = months.reduce((s, m) => s + m.usciteFor, 0);
      const totNet = totEntCons + totEntFor - totUscCons - totUscFor;
      const bgtNet = bgtEnt - bgtUsc;
      const mediaMensile = totNet / 12;

      return {
        year: yr,
        months,
        bgtEnt,
        bgtUsc,
        bgtNet,
        totEntCons,
        totEntFor,
        totUscCons,
        totUscFor,
        totNet,
        fullNet: totNet + bgtNet,
        mediaMensile,
      };
    });
  }, [compareYears, matchedRecords]);

  const effectiveMetric = useMemo(() => {
    if (chartMetric !== 'AUTO') return chartMetric;
    const totUsc = yearTables.reduce((s, y) => s + y.totUscCons + y.totUscFor, 0);
    const totEnt = yearTables.reduce((s, y) => s + y.totEntCons + y.totEntFor, 0);
    if (totUsc === 0 && totEnt > 0) return 'ENTRATE';
    return 'USCITE';
  }, [chartMetric, yearTables]);

  const comparisonChartData = useMemo(() => {
    return MONTH_SHORT.map((label, idx) => {
      const row: Record<string, string | number> = { name: label };
      for (const yt of yearTables) {
        const m = yt.months[idx];
        const val =
          effectiveMetric === 'ENTRATE'
            ? m.entrateCons + m.entrateFor
            : effectiveMetric === 'NETTO'
            ? m.tot
            : m.usciteCons + m.usciteFor;
        row[String(yt.year)] = Math.round(val * 100) / 100;
      }
      return row;
    });
  }, [yearTables, effectiveMetric]);

  const quickUnicos = ['ALL', 'DESERT X', 'RISTR.CASA 2026', 'BOX 2', 'MUTUO', 'LUCE', 'GAS', 'TRASFERTA LAMBO', 'DECIMA']
    .filter(u => u === 'ALL' || dictionaries.unicos.includes(u));

  return (
    <div className="space-y-6">
      {/* Header & Multi-Filter Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Confronto Multi-Anno</h2>
              <p className="text-xs text-slate-500">
                Analizza l&apos;andamento di una Macro-Categoria, Sotto-Categoria o Tag su più anni a confronto.
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCC}
              onChange={e => setIncludeCC(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-violet-600"
            />
            Includi Carta di Credito
          </label>
        </div>

        {/* Detailed Multi-Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Conto Corrente</label>
            <select
              value={bankFilter}
              onChange={e => setBankFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Tutti i Conti</option>
              {bankAccounts.map(ba => <option key={ba.id} value={ba.id}>{ba.bankName}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Carta di Credito</label>
            <select
              value={cardFilter}
              onChange={e => setCardFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Tutte le Carte</option>
              {creditCards.map(cc => (
                <option key={cc.id} value={cc.id}>{cc.name} (*{cc.cardNumber.slice(-4)})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Macro-Categoria</label>
            <select
              value={catFilter}
              onChange={e => {
                setCatFilter(e.target.value);
                setSubCatFilter('ALL');
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Tutte</option>
              {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Sotto-Categoria</label>
            <select
              value={subCatFilter}
              onChange={e => setSubCatFilter(e.target.value)}
              disabled={catFilter === 'ALL'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium disabled:opacity-50"
            >
              <option value="ALL">Tutte</option>
              {(categories.find(c => c.name === catFilter)?.subcategories || []).map(sub => (
                <option key={sub} value={sub}>{sub}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Tag</label>
            <select
              value={unicoFilter}
              onChange={e => setUnicoFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Tutti</option>
              {dictionaries.unicos.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Mandante / Ricevente</label>
            <select
              value={mandanteFilter}
              onChange={e => setMandanteFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
            >
              <option value="ALL">Tutti</option>
              {dictionaries.mandanti.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Filtro Testo / Nota</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={textQuery}
                onChange={e => setTextQuery(e.target.value)}
                placeholder="Cerca parola chiave..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-2.5 py-2 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Year Comparison Toggle */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-semibold text-slate-500">Anni a confronto:</span>
          {dictionaries.years.slice(0, 6).map(y => {
            const active = compareYears.includes(y);
            return (
              <button
                key={y}
                onClick={() => toggleYear(y)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {y}
              </button>
            );
          })}
        </div>
      </div>

      {/* YoY Comparison Chart */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 border border-slate-800 p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Confronto Mensile per Anno — {effectiveMetric === 'ENTRATE' ? 'Entrate' : effectiveMetric === 'NETTO' ? 'Saldo Netto' : 'Uscite'}
            </h3>
            <p className="text-xs text-slate-400">
              {matchedRecords.length} movimenti corrispondenti ai filtri selezionati
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-800/90 border border-slate-700/70 p-1 text-xs">
              {(['bar', 'area'] as const).map(k => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setChartKind(k)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartKind === k ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {k === 'bar' ? 'Barre' : 'Area'}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-xl bg-slate-800/90 border border-slate-700/70 p-1 text-xs">
              {(['AUTO', 'USCITE', 'ENTRATE', 'NETTO'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => setChartMetric(m)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    chartMetric === m ? 'bg-indigo-500 text-white shadow-2xs' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m === 'AUTO' ? 'Auto' : m === 'USCITE' ? 'Uscite' : m === 'ENTRATE' ? 'Entrate' : 'Netto'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            {chartKind === 'area' ? (
              <AreaChart data={comparisonChartData}>
                <defs>
                  {compareYears.map((yr, idx) => (
                    <linearGradient key={yr} id={`fcGrad${yr}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={YEAR_COLORS[idx % YEAR_COLORS.length]} stopOpacity={0.45} />
                      <stop offset="95%" stopColor={YEAR_COLORS[idx % YEAR_COLORS.length]} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} tickFormatter={v => `€${Math.round(Number(v))}`} />
                <Tooltip formatter={(v: number) => formatEUR(v)} contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#fff' }} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                {compareYears.map((yr, idx) => (
                  <Area
                    key={yr}
                    type="monotone"
                    dataKey={String(yr)}
                    stroke={YEAR_COLORS[idx % YEAR_COLORS.length]}
                    strokeWidth={2.5}
                    fill={`url(#fcGrad${yr})`}
                  />
                ))}
              </AreaChart>
            ) : (
              <BarChart data={comparisonChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: number) => formatEUR(v)} contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', fontSize: '12px', color: '#fff' }} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#cbd5e1' }} />
                {compareYears.map((yr, idx) => (
                  <Bar
                    key={yr}
                    dataKey={String(yr)}
                    fill={YEAR_COLORS[idx % YEAR_COLORS.length]}
                    radius={[5, 5, 0, 0]}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Yearly Matrices */}
      {yearTables.map(yt => (
        <div key={yt.year} className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 px-5 py-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Anno {yt.year}</h3>
            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
              <span>
                Media Mensile:{' '}
                <strong className={yt.mediaMensile >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                  {formatEUR(yt.mediaMensile)}
                </strong>
              </span>
              <span>
                TOT Anno:{' '}
                <strong className={yt.totNet >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                  {formatEUR(yt.totNet)}
                </strong>
              </span>
              {yt.bgtNet !== 0 && (
                <span>
                  TOT + BGT (M13): <strong className="text-indigo-700">{formatEUR(yt.fullNet)}</strong>
                </span>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 text-left font-semibold sticky left-0 bg-slate-50">Voce</th>
                  {yt.months.map(m => (
                    <th key={m.month} className="py-2 px-2 text-right font-semibold">{m.label}</th>
                  ))}
                  <th className="py-2 px-2.5 text-right font-semibold bg-amber-50/60">BGT (M13)</th>
                  <th className="py-2 px-3 text-right font-bold bg-slate-100">TOT Anno</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 px-3 text-emerald-700 font-medium sticky left-0 bg-white">ENTRATE Consuntivate</td>
                  {yt.months.map(m => <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.entrateCons)}</td>)}
                  <td className="py-2 px-2.5 text-right bg-amber-50/30">{formatEUR(yt.bgtEnt)}</td>
                  <td className="py-2 px-3 text-right font-semibold bg-slate-50">{formatEUR(yt.totEntCons)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 text-emerald-600/80 sticky left-0 bg-white">ENTRATE Forecast</td>
                  {yt.months.map(m => <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.entrateFor)}</td>)}
                  <td className="py-2 px-2.5 text-right bg-amber-50/30">—</td>
                  <td className="py-2 px-3 text-right font-semibold bg-slate-50">{formatEUR(yt.totEntFor)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 text-rose-600 font-medium sticky left-0 bg-white">USCITE Consuntivate</td>
                  {yt.months.map(m => <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.usciteCons)}</td>)}
                  <td className="py-2 px-2.5 text-right bg-amber-50/30">{formatEUR(yt.bgtUsc)}</td>
                  <td className="py-2 px-3 text-right font-semibold bg-slate-50">{formatEUR(yt.totUscCons)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 text-amber-700 sticky left-0 bg-white">USCITE Forecast</td>
                  {yt.months.map(m => <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.usciteFor)}</td>)}
                  <td className="py-2 px-2.5 text-right bg-amber-50/30">—</td>
                  <td className="py-2 px-3 text-right font-semibold bg-slate-50">{formatEUR(yt.totUscFor)}</td>
                </tr>
                <tr className="bg-slate-50/60 font-bold">
                  <td className="py-2 px-3 text-slate-900 sticky left-0 bg-slate-50">TOT Netto</td>
                  {yt.months.map(m => (
                    <td key={m.month} className={`py-2 px-2 text-right ${m.tot >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {formatEUR(m.tot)}
                    </td>
                  ))}
                  <td className="py-2 px-2.5 text-right bg-amber-50/40">{formatEUR(yt.bgtNet)}</td>
                  <td className={`py-2 px-3 text-right bg-slate-100 ${yt.fullNet >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {formatEUR(yt.fullNet)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* Underlying Filtered Transactions */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Dettaglio Movimenti Filtrati ({matchedRecords.length})</h3>
        </div>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
              <tr>
                <th className="py-2 px-3 text-left">Data</th>
                <th className="py-2 px-2 text-left">BGT</th>
                <th className="py-2 px-2 text-center">Validato</th>
                <th className="py-2 px-2 text-left">Categoria / Tag</th>
                <th className="py-2 px-2 text-left">Note / Mandante</th>
                <th className="py-2 px-3 text-right">Importo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchedRecords.slice(0, 120).map(r => {
                const amt = r.type === 'ENTRATA' ? r.entrate : r.uscite;
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 tabular-nums whitespace-nowrap">{formatDateIT(r.data)}</td>
                    <td className="py-2 px-2 tabular-nums whitespace-nowrap text-slate-500">
                      {r.bgtMonth === 13 ? `BGT/${r.bgtYear}` : `${String(r.bgtMonth).padStart(2, '0')}/${r.bgtYear}`}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.validato === 'SI' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                        {r.validato}
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      <span className="font-semibold text-slate-800">{r.categoriaPrincipale || '—'}</span>
                      {r.unico && <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">{r.unico}</span>}
                    </td>
                    <td className="py-2 px-2 text-slate-600 max-w-[260px] truncate">
                      {r.mandanteRicevente || r.noteSpesa} {r.note ? `· ${r.note}` : ''}
                    </td>
                    <td className={`py-2 px-3 text-right font-bold tabular-nums ${r.type === 'ENTRATA' ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {r.type === 'ENTRATA' ? '+' : '-'}{formatEUR(amt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
