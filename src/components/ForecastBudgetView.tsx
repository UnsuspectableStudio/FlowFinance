import React, { useMemo, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  Plus,
  Repeat,
  TrendingUp,
  TrendingDown,
  Edit3,
  Trash2,
  Target,
} from 'lucide-react';
import type { CreditCardMovement, Dictionaries, TransactionRecord } from '../types';
import { MONTH_NAMES, formatDateIT, formatEUR } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';

interface Props {
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  dictionaries: Dictionaries;
  selectedYear: number;
  onSelectYear: (y: number) => void;
  onOpenNewForecast: () => void;
  onEdit: (record: TransactionRecord | CreditCardMovement) => void;
  onDelete: (record: TransactionRecord | CreditCardMovement) => Promise<void>;
  onQuickValidate: (record: TransactionRecord | CreditCardMovement) => Promise<void>;
}

export const ForecastBudgetView: React.FC<Props> = ({
  transactions,
  creditCardMovements,
  dictionaries,
  selectedYear,
  onSelectYear,
  onOpenNewForecast,
  onEdit,
  onDelete,
  onQuickValidate,
}) => {
  const { tr } = useLanguage();
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'ENTRATA' | 'USCITA'>('ALL');

  const allPool = useMemo(
    () => [...transactions.filter(t => !t.isCardSettlement), ...creditCardMovements.filter(c => !c.isSettlement)],
    [transactions, creditCardMovements]
  );

  const forecastRows = useMemo(() => {
    return allPool
      .filter(r => {
        if (r.validato !== 'NO') return false;
        if (Number(r.bgtYear) !== selectedYear) return false;
        if (monthFilter !== 'ALL' && Number(r.bgtMonth) !== Number(monthFilter)) return false;
        if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  }, [allPool, selectedYear, monthFilter, typeFilter]);

  // Budget vs Actual by Category for selected Year (& optional Month)
  const categoryVariance = useMemo(() => {
    const map = new Map<
      string,
      { cat: string; actualEnt: number; forecastEnt: number; actualUsc: number; forecastUsc: number }
    >();

    for (const r of allPool) {
      if (Number(r.bgtYear) !== selectedYear) continue;
      if (monthFilter !== 'ALL' && Number(r.bgtMonth) !== Number(monthFilter)) continue;

      const cat = r.categoriaPrincipale || 'Altro';
      if (!map.has(cat)) {
        map.set(cat, { cat, actualEnt: 0, forecastEnt: 0, actualUsc: 0, forecastUsc: 0 });
      }
      const row = map.get(cat)!;
      if (r.validato === 'SI') {
        row.actualEnt += Number(r.entrate || 0);
        row.actualUsc += Number(r.uscite || 0);
      } else {
        row.forecastEnt += Number(r.entrate || 0);
        row.forecastUsc += Number(r.uscite || 0);
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.actualUsc + b.forecastUsc - (a.actualUsc + a.forecastUsc)
    );
  }, [allPool, selectedYear, monthFilter]);

  const totals = useMemo(() => {
    let forecastEnt = 0;
    let forecastUsc = 0;
    let actualEnt = 0;
    let actualUsc = 0;
    for (const row of categoryVariance) {
      forecastEnt += row.forecastEnt;
      forecastUsc += row.forecastUsc;
      actualEnt += row.actualEnt;
      actualUsc += row.actualUsc;
    }
    return {
      forecastEnt,
      forecastUsc,
      actualEnt,
      actualUsc,
      projectedEnt: actualEnt + forecastEnt,
      projectedUsc: actualUsc + forecastUsc,
      projectedBalance: actualEnt + forecastEnt - (actualUsc + forecastUsc),
    };
  }, [categoryVariance]);

  return (
    <div className="space-y-6">
      {/* Dark Fintech Header + Hero KPIs */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white shadow-sm border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                {tr('Budget Mensili, Forecast & Scadenze', 'Monthly Budgets, Forecast & Bills')}
              </h2>
              <p className="text-xs text-slate-400">
                {tr(
                  "Monitora i tetti di spesa per categoria, le spese ricorrenti e l'avanzamento tra Consuntivo (SI) e Forecast (NO).",
                  'Monitor category spending limits, recurring expenses, and progress between Actual (SI) and Forecast (NO).'
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedYear}
              onChange={e => onSelectYear(Number(e.target.value))}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100"
            >
              {dictionaries.years.map(y => (
                <option key={y} value={y}>Anno {y}</option>
              ))}
            </select>
            <select
              value={monthFilter}
              onChange={e => setMonthFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100"
            >
              <option value="ALL">Tutto l&apos;Anno</option>
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={String(idx + 1)}>{m}</option>
              ))}
              <option value="13">BGT (Mese 13)</option>
            </select>
            <button
              onClick={onOpenNewForecast}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-400 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr('Aggiungi Budget / Forecast', 'Add Budget / Forecast')}
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Uscite Proiettate (SI+NO)</span>
              <TrendingDown className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white tabular-nums">{formatEUR(totals.projectedUsc)}</div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              Entrate proiettate: <strong className="text-emerald-300">{formatEUR(totals.projectedEnt)}</strong>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Speso Consuntivo (SI)</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                {totals.projectedUsc > 0 ? Math.round((totals.actualUsc / totals.projectedUsc) * 100) : 0}% usato
              </span>
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white tabular-nums">{formatEUR(totals.actualUsc)}</div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              Entrate validate: <strong className="text-emerald-300">{formatEUR(totals.actualEnt)}</strong>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
            <div className="flex items-center justify-between text-xs text-amber-200">
              <span>Scadenze &amp; Forecast (NO)</span>
              <span className="rounded-full bg-amber-500/25 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                {forecastRows.length} in attesa
              </span>
            </div>
            <div className="mt-1.5 text-2xl font-bold text-amber-300 tabular-nums">{formatEUR(totals.forecastUsc)}</div>
            <div className="mt-1 text-[11px] text-amber-200/80 tabular-nums">
              Entrate previste: {formatEUR(totals.forecastEnt)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Balance Proiettato (SI+NO)</span>
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            </div>
            <div
              className={`mt-1.5 text-2xl font-bold tabular-nums ${
                totals.projectedBalance >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {formatEUR(totals.projectedBalance)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
              Già consuntivato: {formatEUR(totals.actualEnt - totals.actualUsc)}
            </div>
          </div>
        </div>
      </div>

      {/* Split Grid: Upcoming Forecasts + Category Budget Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Forecast List */}
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Voci Forecast ({forecastRows.length})
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
              {(['ALL', 'ENTRATA', 'USCITA'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    typeFilter === t ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {t === 'ALL' ? 'Tutte' : t === 'ENTRATA' ? 'Entrate' : 'Uscite'}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                <tr>
                  <th className="py-2.5 px-3 text-left">Data</th>
                  <th className="py-2.5 px-2 text-left">Categoria / Tag</th>
                  <th className="py-2.5 px-2 text-left">Descrizione</th>
                  <th className="py-2.5 px-3 text-right">Importo</th>
                  <th className="py-2.5 px-3 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {forecastRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      Nessuna voce forecast per i filtri selezionati. Usa &ldquo;+ Nuovo Forecast / Budget&rdquo; per aggiungerne!
                    </td>
                  </tr>
                ) : (
                  forecastRows.map(r => {
                    const amt = r.type === 'ENTRATA' ? r.entrate : r.uscite;
                    return (
                      <tr key={r.id} className="hover:bg-amber-50/30 transition">
                        <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                          <div className="font-medium text-slate-800">{formatDateIT(r.data)}</div>
                          <div className="text-[10px] text-slate-400">
                            {r.bgtMonth === 13 ? 'BGT M13' : `${String(r.bgtMonth).padStart(2, '0')}/${r.bgtYear}`}
                            {r.ricorrente && <Repeat className="inline h-3 w-3 ml-1 text-indigo-500" />}
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="font-semibold text-slate-800">{r.categoriaPrincipale || '—'}</div>
                          {r.unico && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">{r.unico}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 max-w-[200px] truncate text-slate-600">
                          {r.noteSpesa || r.mandanteRicevente || r.note || '—'}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
                          r.type === 'ENTRATA' ? 'text-emerald-700' : 'text-amber-700'
                        }`}>
                          {r.type === 'ENTRATA' ? '+' : '-'}{formatEUR(amt)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => onQuickValidate(r)}
                              title="Conferma e Valida (SI)"
                              className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => onEdit(r)}
                              title="Modifica"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => onDelete(r)}
                              title="Elimina"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Budget vs Actual Variance by Category */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Budget &amp; Consuntivo per Categoria</h3>
          <p className="text-xs text-slate-500 mb-4">
            Avanzamento spesa (Consuntivo SI rispetto al Proiettato SI+NO)
          </p>
          <div className="space-y-3 overflow-y-auto max-h-[440px] pr-1">
            {categoryVariance.map(row => {
              const totalPlan = row.actualUsc + row.forecastUsc;
              if (totalPlan === 0 && row.actualEnt + row.forecastEnt === 0) return null;
              const pct = totalPlan > 0 ? Math.min(100, Math.round((row.actualUsc / totalPlan) * 100)) : 0;
              const barColor =
                pct >= 90 ? 'bg-amber-500' : pct >= 70 ? 'bg-indigo-600' : 'bg-emerald-500';
              const pctBadge =
                pct >= 90
                  ? 'bg-amber-100 text-amber-800'
                  : pct >= 70
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-emerald-100 text-emerald-800';
              return (
                <div key={row.cat} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 truncate">{row.cat}</span>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-bold text-slate-900">
                        {formatEUR(totalPlan > 0 ? totalPlan : row.actualEnt + row.forecastEnt)}
                      </span>
                      {totalPlan > 0 && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${pctBadge}`}>
                          {pct}%
                        </span>
                      )}
                    </div>
                  </div>
                  {totalPlan > 0 ? (
                    <>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>Consuntivo: <strong className="text-slate-700">{formatEUR(row.actualUsc)}</strong></span>
                        <span>Residuo: <strong className="text-amber-700">{formatEUR(row.forecastUsc)}</strong></span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-[11px] text-emerald-700 tabular-nums">
                      <span>Entrate SI: <strong>{formatEUR(row.actualEnt)}</strong></span>
                      <span>Forecast NO: <strong>{formatEUR(row.forecastEnt)}</strong></span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
