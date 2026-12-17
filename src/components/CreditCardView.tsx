import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  Tag,
  CalendarClock,
  Receipt,
  Eye,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { CreditCardConfig, CreditCardMovement, Dictionaries, TransactionRecord } from '../types';
import { MONTH_SHORT, aggregateByCategory, formatDateIT, formatEUR } from '../utils/finance';

interface Props {
  creditCardMovements: CreditCardMovement[];
  bankTransactions: TransactionRecord[];
  creditCards: CreditCardConfig[];
  dictionaries: Dictionaries;
  selectedYear: number;
  onSelectYear: (y: number) => void;
  onAddNew: () => void;
  onView: (record: CreditCardMovement) => void;
  onEdit: (record: CreditCardMovement) => void;
  onDelete: (id: string) => Promise<void>;
  onQuickValidate: (record: CreditCardMovement) => Promise<void>;
}

export const CreditCardView: React.FC<Props> = ({
  creditCardMovements,
  bankTransactions,
  creditCards,
  dictionaries,
  selectedYear,
  onSelectYear,
  onAddNew,
  onView,
  onEdit,
  onDelete,
  onQuickValidate,
}) => {
  const [search, setSearch] = useState('');
  const [dateAxis, setDateAxis] = useState<'bgt' | 'purchase'>('bgt');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [showSettlements, setShowSettlements] = useState(false);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [showAnalysis, setShowAnalysis] = useState(true);

  const toggleCardFilter = (id: string) => {
    setSelectedCardIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const cardNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const cc of creditCards) m.set(cc.id, cc.name);
    return m;
  }, [creditCards]);

  const nonSettlements = useMemo(
    () => creditCardMovements.filter(c => !c.isSettlement),
    [creditCardMovements]
  );

  // Monthly cycle summary + Bank reconciliation
  const monthlyCycles = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const spendInBgtMonth = nonSettlements
        .filter(c => Number(c.bgtYear) === selectedYear && Number(c.bgtMonth) === m)
        .reduce((s, c) => s + Number(c.uscite || 0) - Number(c.entrate || 0), 0);

      const spendInPurchaseMonth = nonSettlements
        .filter(c => Number(c.regYear) === selectedYear && Number(c.regMonth) === m)
        .reduce((s, c) => s + Number(c.uscite || 0) - Number(c.entrate || 0), 0);

      const bankAddebito = bankTransactions
        .filter(
          t =>
            Number(t.bgtYear) === selectedYear &&
            Number(t.bgtMonth) === m &&
            (t.isCardSettlement ||
              /addebito mensile della carta/i.test(`${t.noteSpesa} ${t.note}`))
        )
        .reduce((s, t) => s + Number(t.uscite || 0), 0);

      const ccRicevuta = creditCardMovements
        .filter(c => c.isSettlement && Number(c.regYear) === selectedYear && Number(c.regMonth) === m)
        .reduce((s, c) => s + Number(c.settlementAmount || 0), 0);

      return {
        month: m,
        label: MONTH_SHORT[idx],
        spendInBgtMonth,
        spendInPurchaseMonth,
        bankAddebito,
        ccRicevuta,
      };
    });
  }, [nonSettlements, creditCardMovements, bankTransactions, selectedYear]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creditCardMovements
      .filter(c => {
        if (!showSettlements && c.isSettlement) return false;
        const yr = dateAxis === 'bgt' ? c.bgtYear : c.regYear;
        const mo = dateAxis === 'bgt' ? c.bgtMonth : c.regMonth;
        if (Number(yr) !== selectedYear) return false;
        if (selectedCardIds.length > 0 && !selectedCardIds.includes(c.creditCardId || '')) return false;
        if (monthFilter !== 'ALL' && Number(mo) !== Number(monthFilter)) return false;
        if (catFilter !== 'ALL' && c.categoriaPrincipale !== catFilter) return false;
        if (q) {
          const hay = [c.causale, c.categoriaPrincipale, c.unico, c.noteSpesa, c.mandanteRicevente, c.note, c.cardNumber]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  }, [creditCardMovements, showSettlements, dateAxis, selectedYear, monthFilter, catFilter, search]);

  const totals = useMemo(() => {
    let spend = 0;
    let count = 0;
    let forecast = 0;
    for (const c of filtered) {
      if (c.isSettlement) continue;
      spend += Number(c.uscite || 0) - Number(c.entrate || 0);
      count++;
      if (c.validato === 'NO') forecast += Number(c.uscite || 0);
    }
    return { spend, count, forecast };
  }, [filtered]);

  const categoryAgg = useMemo(
    () => aggregateByCategory(filtered.filter(c => !c.isSettlement), 'USCITA'),
    [filtered]
  );

  const chartData = monthlyCycles.map(m => ({
    name: m.label,
    'Addebito BGT (M+1)': Math.round(m.spendInBgtMonth * 100) / 100,
    'Acquisti nel Mese': Math.round(m.spendInPurchaseMonth * 100) / 100,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50/80 to-white p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-xs">
            <CreditCard className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Movimenti Carta di Credito (Sezione Separata)</h2>
            <p className="text-xs text-slate-600">
              {creditCardMovements.length} movimenti carta · Regola BGT automatica: gli acquisti del mese M impattano il conto nel mese M+1.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={selectedYear}
            onChange={e => onSelectYear(Number(e.target.value))}
            className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {dictionaries.years.map(y => (
              <option key={y} value={y}>Anno {y}</option>
            ))}
          </select>
          <button
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-violet-700 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Movimento Carta
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-violet-700">
            <span>Spesa Carta Filtrata ({selectedYear})</span>
            <CreditCard className="h-4 w-4 text-violet-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-violet-700 tabular-nums">{formatEUR(totals.spend)}</div>
          <div className="mt-1 text-[11px] text-slate-500">{totals.count} transazioni contabilizzate</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Media Mensile Carta ({selectedYear})</span>
            <CalendarClock className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatEUR(monthlyCycles.reduce((s, m) => s + m.spendInBgtMonth, 0) / 12)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Su ciclo addebito M+1</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Top Categoria Carta</span>
            <Receipt className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 truncate">
            {categoryAgg[0]?.categoria || '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {categoryAgg[0] ? `${formatEUR(categoryAgg[0].uscite)} (${categoryAgg[0].count} voci)` : 'Nessun dato'}
          </div>
        </div>
      </div>

      {/* Chart + Billing Cycle Table */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setShowAnalysis(v => !v)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
        >
          {showAnalysis ? 'Nascondi Analisi' : 'Mostra Analisi'}
        </button>
      </div>
      {showAnalysis && (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Andamento Mensile Carta di Credito ({selectedYear})</h3>
              <p className="text-xs text-slate-500">Confronto tra data acquisto e mese addebito effettivo sul conto (M+1)</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: number) => formatEUR(v)} contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                <Bar dataKey="Acquisti nel Mese" fill="#a78bfa" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Addebito BGT (M+1)" fill="#6d28d9" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Reconciliation & Categories */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Categorie Carta ({selectedYear})</h3>
          <p className="text-xs text-slate-500 mb-3">Ripartizione spese per categoria principale</p>
          <div className="space-y-2 overflow-y-auto max-h-64 pr-1">
            {categoryAgg.map(cat => {
              const tot = categoryAgg.reduce((s, c) => s + c.uscite, 0) || 1;
              const pct = Math.round((cat.uscite / tot) * 100);
              return (
                <div key={cat.categoria} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 truncate">{cat.categoria}</span>
                    <span className="font-bold text-slate-900 tabular-nums">{formatEUR(cat.uscite)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-violet-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}

      {/* Billing Cycle Reconciliation Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Ciclo Fatturazione & Riconciliazione Bancaria ({selectedYear})</h3>
            <p className="text-xs text-slate-500">Verifica mensile tra dettaglio spese carta (M+1), ricevute carta e addebiti mensili sul conto corrente</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3 text-left">Mese Addebito</th>
                {monthlyCycles.map(m => (
                  <th key={m.month} className="py-2 px-2 text-right font-semibold">{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2 px-3 font-semibold text-violet-700">Dettaglio Carta (M+1)</td>
                {monthlyCycles.map(m => (
                  <td key={m.month} className="py-2 px-2 text-right">{formatEUR(m.spendInBgtMonth)}</td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 font-medium text-slate-600">Addebito Banca</td>
                {monthlyCycles.map(m => (
                  <td key={m.month} className="py-2 px-2 text-right text-slate-700">
                    {m.bankAddebito > 0 ? formatEUR(m.bankAddebito) : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 font-medium text-emerald-700">Ricevuta Export CC</td>
                {monthlyCycles.map(m => (
                  <td key={m.month} className="py-2 px-2 text-right text-emerald-700">
                    {m.ccRicevuta > 0 ? formatEUR(m.ccRicevuta) : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Filters & Card Movements Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        {creditCards.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Filtra Carte:</span>
            {creditCards.map(cc => {
              const active = selectedCardIds.includes(cc.id);
              return (
                <button
                  key={cc.id}
                  type="button"
                  onClick={() => toggleCardFilter(cc.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                    active
                      ? 'border-violet-500 bg-violet-100 text-violet-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cc.name} (*{cc.cardNumber.slice(-4)})
                </button>
              );
            })}
            {selectedCardIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCardIds([])}
                className="text-[11px] text-slate-500 underline ml-1"
              >
                Tutte
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cerca causale, categoria, Tag, numero carta..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs outline-none focus:border-violet-500 focus:bg-white"
            />
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
            <button
              onClick={() => setDateAxis('bgt')}
              className={`rounded-lg px-2.5 py-1 font-medium ${dateAxis === 'bgt' ? 'bg-white text-violet-700 shadow-2xs' : 'text-slate-600'}`}
            >
              Mese Addebito (BGT)
            </button>
            <button
              onClick={() => setDateAxis('purchase')}
              className={`rounded-lg px-2.5 py-1 font-medium ${dateAxis === 'purchase' ? 'bg-white text-violet-700 shadow-2xs' : 'text-slate-600'}`}
            >
              Mese Acquisto
            </button>
          </div>

          <select
            value={monthFilter}
            onChange={e => setMonthFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">Tutti i Mesi</option>
            {MONTH_SHORT.map((m, i) => (
              <option key={m} value={String(i + 1)}>{m}</option>
            ))}
          </select>

          <select
            value={catFilter}
            onChange={e => setCatFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium"
          >
            <option value="ALL">Tutte le Categorie</option>
            {dictionaries.categories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showSettlements}
              onChange={e => setShowSettlements(e.target.checked)}
              className="h-3.5 w-3.5 rounded text-violet-600"
            />
            Mostra Ricevute Saldo
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold">Data Acquisto</th>
                <th className="py-2.5 px-2.5 text-left font-semibold">Addebito BGT</th>
                <th className="py-2.5 px-2.5 text-center font-semibold">Stato</th>
                <th className="py-2.5 px-2.5 text-left font-semibold">Causale / Controparte</th>
                <th className="py-2.5 px-2.5 text-left font-semibold">Macro-Categoria & Tag</th>
                <th className="py-2.5 px-2.5 text-left font-semibold">Note</th>
                <th className="py-2.5 px-3 text-right font-semibold">Importo</th>
                <th className="py-2.5 px-3 text-right font-semibold">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Nessun movimento Carta di Credito trovato per i filtri attivi.
                  </td>
                </tr>
              ) : (
                filtered.map(c => (
                  <tr key={c.id} className={`hover:bg-violet-50/30 transition ${c.isSettlement ? 'bg-emerald-50/30' : ''}`}>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800 tabular-nums">{formatDateIT(c.data)}</div>
                      <div className="text-[10px] text-slate-500 truncate max-w-[130px]">
                        {(c.creditCardId && cardNameMap.get(c.creditCardId)) || `*${String(c.cardNumber || '').slice(-4)}`}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap text-violet-700 font-medium tabular-nums">
                      <div>{String(c.bgtMonth).padStart(2, '0')}/{c.bgtYear}</div>
                      {c.deferToNextMonth && (
                        <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                          M+2 Posticipato
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-center">
                      <button
                        onClick={() => onQuickValidate(c)}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          c.validato === 'SI' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {c.validato === 'SI' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                        {c.validato}
                      </button>
                    </td>
                    <td className="py-2.5 px-2.5 max-w-[220px]">
                      <div className="font-semibold text-slate-800 truncate">{c.causale || c.noteSpesa || '—'}</div>
                      {c.mandanteRicevente && (
                        <div className="text-[11px] text-slate-500 truncate">{c.mandanteRicevente}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 max-w-[180px]">
                      <div className="font-medium text-slate-800 truncate">
                        {c.categoriaPrincipale || <span className="text-slate-400 italic">Da categorizzare</span>}
                      </div>
                      {c.unico && (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                          <Tag className="h-2.5 w-2.5" />
                          {c.unico}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 max-w-[220px] truncate text-slate-500">{c.note || '—'}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap font-bold tabular-nums">
                      {c.isSettlement ? (
                        <span className="text-emerald-700">Saldo {formatEUR(c.settlementAmount || 0)}</span>
                      ) : c.entrate > 0 ? (
                        <span className="text-emerald-700">+{formatEUR(c.entrate)}</span>
                      ) : (
                        <span className="text-rose-600">-{formatEUR(c.uscite)}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onView(c)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Visualizza scheda"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onEdit(c)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-700"
                          title="Modifica"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onDelete(c.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
