import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Edit3,
  Wallet,
  CreditCard,
  Banknote,
} from 'lucide-react';
import type {
  BankAccount,
  CategoryItem,
  CreditCardConfig,
  CreditCardMovement,
  ExpensePlan,
  TransactionRecord,
} from '../types';
import { formatDateIT, formatEUR } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';

interface Props {
  plans: ExpensePlan[];
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  categories: CategoryItem[];
  selectedYear: number;
  onRefresh: () => Promise<void>;
  onEditRecord: (rec: TransactionRecord | CreditCardMovement) => void;
  onDeleteRecord: (rec: TransactionRecord | CreditCardMovement) => Promise<void>;
}

export const PlansDeadlinesView: React.FC<Props> = ({
  plans,
  transactions,
  creditCardMovements,
  bankAccounts,
  creditCards,
  categories,
  selectedYear,
  onRefresh,
  onEditRecord,
  onDeleteRecord,
}) => {
  const { tr } = useLanguage();
  const [selectedPlanId, setSelectedPlanId] = useState<string>('ALL');
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [planName, setPlanName] = useState('');
  const [planCat, setPlanCat] = useState('Casa & Utenze');
  const [planBankId, setPlanBankId] = useState(bankAccounts[0]?.id || '');
  const [planYear, setPlanYear] = useState(selectedYear);
  const [planNotes, setPlanNotes] = useState('');

  // Quick Add Item state
  const [itemDesc, setItemDesc] = useState('');
  const [itemDate, setItemDate] = useState(new Date().toISOString().slice(0, 10));
  const [itemAmount, setItemAmount] = useState('');
  const [itemMethod, setItemMethod] = useState<'BANK' | 'CREDIT_CARD' | 'CASH'>('BANK');
  const [itemBankId, setItemBankId] = useState(bankAccounts[0]?.id || '');
  const [itemCardId, setItemCardId] = useState(creditCards[0]?.id || '');
  const [itemValidato, setItemValidato] = useState<'NO' | 'SI'>('NO');
  const [busy, setBusy] = useState(false);

  const allLinkedItems = useMemo(() => {
    const txs = transactions
      .filter(t => Boolean(t.planId))
      .map(t => ({ ...t, _source: 'BANK' as const }));
    const ccs = creditCardMovements
      .filter(c => Boolean(c.planId))
      .map(c => ({ ...c, _source: 'CREDIT_CARD' as const }));
    return [...txs, ...ccs].sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  }, [transactions, creditCardMovements]);

  const visibleItems = useMemo(() => {
    if (selectedPlanId === 'ALL') return allLinkedItems;
    return allLinkedItems.filter(i => i.planId === selectedPlanId);
  }, [allLinkedItems, selectedPlanId]);

  const stats = useMemo(() => {
    let total = 0;
    let paid = 0;
    let pending = 0;
    let overdueCount = 0;
    const today = new Date().toISOString().slice(0, 10);
    for (const r of visibleItems) {
      const amt = Math.abs(Number(r.uscite || 0));
      total += amt;
      if (r.validato === 'SI') {
        paid += amt;
      } else {
        pending += amt;
        if (r.data && r.data < today) overdueCount++;
      }
    }
    const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
    return { total, paid, pending, pct, overdueCount };
  }, [visibleItems]);

  const activePlan = plans.find(p => p.id === selectedPlanId) || null;

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/expense-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: planName.trim(),
          category: planCat,
          defaultBankAccountId: planBankId,
          year: planYear,
          notes: planNotes,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setPlanName('');
        setPlanNotes('');
        setShowNewPlan(false);
        if (json.plan?.id) setSelectedPlanId(json.plan.id);
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePlan = async (plan: ExpensePlan) => {
    if (!window.confirm(`Eliminare il preventivo "${plan.name}"? (Le voci già validate restano nei movimenti; quelle in stato NO possono essere rimosse.)`)) {
      return;
    }
    setBusy(true);
    try {
      await fetch(`/api/expense-plans/${plan.id}?deleteUnvalidated=true`, { method: 'DELETE' });
      if (selectedPlanId === plan.id) setSelectedPlanId('ALL');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPlanId = activePlan?.id || plans[0]?.id;
    if (!targetPlanId || !itemAmount) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/expense-plans/${targetPlanId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mandanteRicevente: itemDesc.trim() || activePlan?.name || 'Rata Preventivo',
          data: itemDate,
          amount: Number(itemAmount),
          paymentMethod: itemMethod,
          bankAccountId: itemBankId || activePlan?.defaultBankAccountId || '',
          creditCardId: itemCardId,
          validato: itemValidato,
        }),
      });
      if (res.ok) {
        setItemDesc('');
        setItemAmount('');
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMoveItem = async (
    id: string,
    patch: { paymentMethod?: 'BANK' | 'CREDIT_CARD' | 'CASH'; bankAccountId?: string; creditCardId?: string; validato?: 'SI' | 'NO' }
  ) => {
    setBusy(true);
    try {
      await fetch('/api/expense-plans/move-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Dark Fintech Header + Hero KPIs */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white shadow-sm border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                {tr('Spese & Scadenze (Preventivi & Rate)', 'Bills & Plans (Estimates & Installments)')}
              </h2>
              <p className="text-xs text-slate-400">
                {tr(
                  'Gestisci preventivi (es. Condominio, Ristrutturazioni), monitora le scadenze e cambia in qualsiasi momento il metodo di addebito.',
                  'Manage estimates (e.g. Condo, Renovations), track due dates, and switch payment methods at any time.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowNewPlan(v => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition shadow-xs ${
              showNewPlan ? 'bg-slate-700 hover:bg-slate-600' : 'bg-indigo-500 hover:bg-indigo-400'
            }`}
          >
            <Plus className={`h-3.5 w-3.5 transition-transform ${showNewPlan ? 'rotate-45' : ''}`} />
            {showNewPlan ? tr('Chiudi Modulo', 'Close Form') : tr('Nuovo Preventivo / Piano', 'New Plan / Estimate')}
          </button>
        </div>

        {/* 3 Hero KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-xl border border-slate-700/70 bg-slate-800/60 p-4">
            <p className="text-xs font-medium text-slate-400">Totale Preventivo</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">{formatEUR(stats.total)}</p>
            <p className="mt-1 text-[11px] text-slate-400">{visibleItems.length} voci / scadenze collegate</p>
          </div>

          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-emerald-300">Già Consuntivato</p>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                {stats.pct}%
              </span>
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-300">{formatEUR(stats.paid)}</p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-emerald-950/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${Math.min(100, stats.pct)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-emerald-200/80">Contabilizzato su conti / carte / contanti</p>
          </div>

          <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-amber-200">Residuo da Pagare</p>
              {stats.overdueCount > 0 && (
                <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                  {stats.overdueCount} scadute
                </span>
              )}
            </div>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-300">{formatEUR(stats.pending)}</p>
            <p className="mt-1 text-[11px] text-amber-200/80">Presente come forecast nei conti scelti</p>
          </div>
        </div>
      </div>

      {/* New Plan Form */}
      {showNewPlan && (
        <form onSubmit={handleCreatePlan} className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Crea Nuovo Preventivo / Piano di Spesa</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Nome Preventivo *</label>
              <input
                type="text"
                required
                value={planName}
                onChange={e => setPlanName(e.target.value)}
                placeholder="Es. Condominio 2026"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Categoria Predefinita</label>
              <select
                value={planCat}
                onChange={e => setPlanCat(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              >
                {categories.map(c => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Conto Corrente Predefinito</label>
              <select
                value={planBankId}
                onChange={e => setPlanBankId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              >
                <option value="">-- Nessuno --</option>
                {bankAccounts.map(b => (
                  <option key={b.id} value={b.id}>{b.bankName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Anno</label>
              <input
                type="number"
                value={planYear}
                onChange={e => setPlanYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewPlan(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {tr('Annulla', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {tr('Salva Preventivo', 'Save Plan')}
            </button>
          </div>
        </form>
      )}

      {/* Plan Selector */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedPlanId('ALL')}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold border transition ${
            selectedPlanId === 'ALL'
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {tr('Tutti i Preventivi', 'All Plans')} ({plans.length})
        </button>
        {plans.map(p => {
          const active = selectedPlanId === p.id;
          return (
            <div key={p.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedPlanId(p.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold border transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {p.name}
              </button>
              {active && (
                <button
                  type="button"
                  onClick={() => handleDeletePlan(p)}
                  title="Elimina preventivo"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick Add Item Form */}
      {plans.length > 0 && (
        <form onSubmit={handleAddItem} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end text-xs">
          <div className="lg:col-span-2">
            <label className="block font-medium text-slate-600 mb-1">Voce / Rata ({activePlan?.name || plans[0].name})</label>
            <input
              type="text"
              value={itemDesc}
              onChange={e => setItemDesc(e.target.value)}
              placeholder="Es. Rata 1 Condominio"
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Scadenza</label>
            <input
              type="date"
              required
              value={itemDate}
              onChange={e => setItemDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Importo (€)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={itemAmount}
              onChange={e => setItemAmount(e.target.value)}
              placeholder="250.00"
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Metodo Addebito</label>
            <select
              value={itemMethod}
              onChange={e => setItemMethod(e.target.value as 'BANK' | 'CREDIT_CARD' | 'CASH')}
              className="w-full rounded-xl border border-slate-300 px-2.5 py-2"
            >
              <option value="BANK">Conto Corrente</option>
              <option value="CREDIT_CARD">Carta di Credito</option>
              <option value="CASH">Contanti</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={itemValidato}
              onChange={e => setItemValidato(e.target.value as 'NO' | 'SI')}
              className="rounded-xl border border-slate-300 px-2 py-2"
              title="Stato iniziale"
            >
              <option value="NO">NO (Previsto)</option>
              <option value="SI">SI (Pagato)</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" /> Aggiungi
            </button>
          </div>
        </form>
      )}

      {/* Scadenze Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left">Scadenza / Stato</th>
                <th className="py-3 px-3 text-left">Preventivo &amp; Voce</th>
                <th className="py-3 px-3 text-left">Metodo &amp; Conto di Addebito</th>
                <th className="py-3 px-3 text-right">Importo</th>
                <th className="py-3 px-4 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    {plans.length === 0
                      ? 'Crea il tuo primo Preventivo / Piano di Spesa (es. "Condominio 2026") con il pulsante in alto.'
                      : 'Nessuna scadenza inserita per questo preventivo. Aggiungi la prima rata qui sopra!'}
                  </td>
                </tr>
              ) : (
                visibleItems.map(r => {
                  const amt = Math.abs(Number(r.uscite || 0));
                  const isPaid = r.validato === 'SI';
                  const isOverdue = !isPaid && r.data && r.data < todayIso;
                  const method: 'BANK' | 'CREDIT_CARD' | 'CASH' =
                    r.paymentMethod || (r._source === 'CREDIT_CARD' ? 'CREDIT_CARD' : r.bankAccountId ? 'BANK' : 'CASH');
                  const planObj = plans.find(p => p.id === r.planId);

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 tabular-nums">{formatDateIT(r.data)}</div>
                        <div className="mt-1">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Pagata (SI)
                            </span>
                          ) : isOverdue ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" /> Scaduta (NO)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <Clock className="h-3 w-3" /> Programmata (NO)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{r.mandanteRicevente || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {planObj?.name || 'Piano'} · {r.categoriaPrincipale}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-400">
                            {method === 'CREDIT_CARD' ? (
                              <CreditCard className="h-3.5 w-3.5 text-violet-600" />
                            ) : method === 'CASH' ? (
                              <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Wallet className="h-3.5 w-3.5 text-indigo-600" />
                            )}
                          </span>
                          <select
                            disabled={busy}
                            value={method}
                            onChange={e =>
                              handleMoveItem(r.id, {
                                paymentMethod: e.target.value as 'BANK' | 'CREDIT_CARD' | 'CASH',
                                bankAccountId: e.target.value === 'BANK' ? (r.bankAccountId || bankAccounts[0]?.id || '') : undefined,
                                creditCardId: e.target.value === 'CREDIT_CARD' ? (creditCards[0]?.id || '') : undefined,
                              })
                            }
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium"
                          >
                            <option value="BANK">Conto Corrente</option>
                            <option value="CREDIT_CARD">Carta di Credito</option>
                            <option value="CASH">Contanti</option>
                          </select>

                          {method === 'BANK' && bankAccounts.length > 0 && (
                            <select
                              disabled={busy}
                              value={r.bankAccountId || ''}
                              onChange={e =>
                                handleMoveItem(r.id, { paymentMethod: 'BANK', bankAccountId: e.target.value })
                              }
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                            >
                              <option value="">-- Seleziona Conto --</option>
                              {bankAccounts.map(b => (
                                <option key={b.id} value={b.id}>{b.bankName}</option>
                              ))}
                            </select>
                          )}

                          {method === 'CREDIT_CARD' && creditCards.length > 0 && (
                            <select
                              disabled={busy}
                              value={(r as CreditCardMovement).creditCardId || ''}
                              onChange={e =>
                                handleMoveItem(r.id, { paymentMethod: 'CREDIT_CARD', creditCardId: e.target.value })
                              }
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
                            >
                              {creditCards.map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatEUR(amt)}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!isPaid && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleMoveItem(r.id, { validato: 'SI' })}
                              title="Segna come Pagata / Consuntiva (SI)"
                              className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                            >
                              {tr('Consuntiva', 'Mark Paid')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditRecord(r)}
                            title="Modifica"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(r)}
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
    </div>
  );
};
