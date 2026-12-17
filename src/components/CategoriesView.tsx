import React, { useMemo, useState } from 'react';
import {
  Tags,
  Plus,
  Edit3,
  Trash2,
  GitMerge,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { CategoryItem, CreditCardMovement, TransactionRecord } from '../types';
import { formatEUR } from '../utils/finance';

interface Props {
  categories: CategoryItem[];
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  onRefresh: () => Promise<void>;
}

export const CategoriesView: React.FC<Props> = ({
  categories,
  transactions,
  creditCardMovements,
  onRefresh,
}) => {
  const [newName, setNewName] = useState('');
  const [newTypeHint, setNewTypeHint] = useState<'USCITA' | 'ENTRATA' | 'BOTH'>('USCITA');
  const [searchTerm, setSearchTerm] = useState('');

  const displayedCategories = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...categories]
      .sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }))
      .filter(cat => {
        if (!q) return true;
        if (cat.name.toLowerCase().includes(q)) return true;
        return (cat.subcategories || []).some(sub => sub.toLowerCase().includes(q));
      });
  }, [categories, searchTerm]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTypeHint, setEditTypeHint] = useState<'USCITA' | 'ENTRATA' | 'BOTH'>('USCITA');
  const [editBudget, setEditBudget] = useState('0');

  const [addingSubCatId, setAddingSubCatId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');

  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const usageStats = useMemo(() => {
    const map = new Map<string, { bankCount: number; ccCount: number; totalAmt: number }>();
    for (const t of transactions) {
      const k = t.categoriaPrincipale || '';
      if (!k) continue;
      const cur = map.get(k) || { bankCount: 0, ccCount: 0, totalAmt: 0 };
      cur.bankCount += 1;
      cur.totalAmt += Number(t.entrate || 0) + Number(t.uscite || 0);
      map.set(k, cur);
    }
    for (const c of creditCardMovements) {
      const k = c.categoriaPrincipale || '';
      if (!k) continue;
      const cur = map.get(k) || { bankCount: 0, ccCount: 0, totalAmt: 0 };
      cur.ccCount += 1;
      cur.totalAmt += Number(c.entrate || 0) + Number(c.uscite || 0);
      map.set(k, cur);
    }
    return map;
  }, [transactions, creditCardMovements]);

  const callApi = async (url: string, options?: RequestInit) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch(url, options);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore operazione');
      await onRefresh();
      return data;
    } catch (e) {
      setErr((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await callApi('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), typeHint: newTypeHint, scope: 'ALL' }),
    });
    if (res) {
      setMsg(`Categoria "${newName.trim()}" creata.`);
      setNewName('');
    }
  };

  const startEdit = (cat: CategoryItem) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditTypeHint(cat.typeHint);
    setEditBudget(String(cat.monthlyBudget || 0));
  };

  const saveEdit = async (id: string) => {
    const res = await callApi(`/api/categories/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName.trim(), typeHint: editTypeHint, monthlyBudget: Number(editBudget || 0) }),
    });
    if (res) {
      setEditingId(null);
      setMsg('Categoria aggiornata (eventuali movimenti collegati aggiornati).');
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    const stats = usageStats.get(cat.name);
    const totalUsed = (stats?.bankCount || 0) + (stats?.ccCount || 0);
    if (totalUsed > 0) {
      if (!window.confirm(`La categoria "${cat.name}" è usata in ${totalUsed} movimenti. Eliminarla lasciando i movimenti senza categoria? (Suggerimento: usa "Unisci" per spostarli prima)`)) {
        return;
      }
    }
    const res = await callApi(`/api/categories/${cat.id}`, { method: 'DELETE' });
    if (res) setMsg(`Categoria "${cat.name}" eliminata.`);
  };

  const handleAddSubcategory = async (cat: CategoryItem) => {
    const trimmed = newSubName.trim();
    if (!trimmed) return;
    const nextSubs = [...new Set([...(cat.subcategories || []), trimmed])];
    const res = await callApi(`/api/categories/${cat.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subcategories: nextSubs }),
    });
    if (res) {
      setAddingSubCatId(null);
      setNewSubName('');
      setMsg(`Sotto-categoria "${trimmed}" aggiunta a "${cat.name}".`);
    }
  };

  const handleRemoveSubcategory = async (cat: CategoryItem, sub: string) => {
    const nextSubs = (cat.subcategories || []).filter(s => s !== sub);
    await callApi(`/api/categories/${cat.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subcategories: nextSubs }),
    });
  };
  const handleMerge = async () => {
    if (!mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId) return;
    const res = await callApi('/api/categories/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceId: mergeSourceId, targetId: mergeTargetId }),
    });
    if (res) {
      setMsg(`Unione completata: ${res.movedCount} movimenti spostati.`);
      setMergeSourceId('');
      setMergeTargetId('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
            <Tags className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Gestione Categorie Principali</h2>
            <p className="text-xs text-slate-500">
              Le categorie definite qui alimentano tutti i menu a tendina dell&apos;app (Conto e Carta di Credito). Rinominare o unire una categoria aggiorna automaticamente tutti i movimenti.
            </p>
          </div>
        </div>

        {/* Add Category Form */}
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <input
            type="text"
            required
            value={newName}
            onChange={e => setNewName(e.target.value)}
            placeholder="Nuova Categoria Principale..."
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 outline-none"
          />
          <select
            value={newTypeHint}
            onChange={e => setNewTypeHint(e.target.value as 'USCITA' | 'ENTRATA' | 'BOTH')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="USCITA">Prevalenza: Uscita</option>
            <option value="ENTRATA">Prevalenza: Entrata</option>
            <option value="BOTH">Entrambi</option>
          </select>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Aggiungi Categoria
          </button>
        </form>

        {/* Merge Categories Bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <GitMerge className="h-4 w-4 text-indigo-600" />
            Accorpa / Unisci Categorie:
          </span>
          <select
            value={mergeSourceId}
            onChange={e => setMergeSourceId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Da categoria...</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="text-xs text-slate-500">→</span>
          <select
            value={mergeTargetId}
            onChange={e => setMergeTargetId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">In categoria...</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button
            type="button"
            disabled={busy || !mergeSourceId || !mergeTargetId || mergeSourceId === mergeTargetId}
            onClick={handleMerge}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-40"
          >
            Unisci
          </button>
        </div>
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

      {/* Categories Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="p-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-700">
              Categorie Principali ({displayedCategories.length})
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const res = await callApi('/api/categories/restore-defaults', { method: 'POST' });
                if (res) setMsg('Categorie Principali e Sotto-Categorie predefinite ripristinate.');
              }}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              Ripristina Predefinite
            </button>
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Cerca Categoria Principale o Sotto-Categoria..."
            className="w-full sm:w-72 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Categoria Principale & Sotto-Categorie</th>
                <th className="py-3 px-3 text-left font-semibold">Tipo</th>
                <th className="py-3 px-3 text-right font-semibold">Budget Mensile</th>
                <th className="py-3 px-3 text-right font-semibold">Voci Conto</th>
                <th className="py-3 px-3 text-right font-semibold">Voci Carta</th>
                <th className="py-3 px-4 text-right font-semibold">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedCategories.map(cat => {
                const stats = usageStats.get(cat.name) || { bankCount: 0, ccCount: 0, totalAmt: 0 };
                const isEditing = editingId === cat.id;
                return (
                  <tr key={cat.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editName}
                          onChange={e => setEditName(e.target.value)}
                          className="rounded-lg border border-indigo-400 px-2 py-1 text-xs w-full max-w-[220px]"
                        />
                      ) : (
                        <div>
                          <div>{cat.name}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1 font-normal">
                            {(cat.subcategories || []).map(sub => (
                              <span
                                key={sub}
                                className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700"
                              >
                                {sub}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSubcategory(cat, sub)}
                                  className="text-slate-400 hover:text-rose-600"
                                  title="Rimuovi sotto-categoria"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                            {addingSubCatId === cat.id ? (
                              <span className="inline-flex items-center gap-1">
                                <input
                                  type="text"
                                  autoFocus
                                  value={newSubName}
                                  onChange={e => setNewSubName(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddSubcategory(cat);
                                    } else if (e.key === 'Escape') {
                                      setAddingSubCatId(null);
                                      setNewSubName('');
                                    }
                                  }}
                                  placeholder="Nuova sotto-cat..."
                                  className="w-28 rounded border border-indigo-300 px-1.5 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                />
                                <button
                                  type="button"
                                  disabled={busy || !newSubName.trim()}
                                  onClick={() => handleAddSubcategory(cat)}
                                  className="rounded bg-emerald-100 p-0.5 text-emerald-700 hover:bg-emerald-200 disabled:opacity-50"
                                  title="Conferma"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddingSubCatId(null);
                                    setNewSubName('');
                                  }}
                                  className="rounded bg-slate-100 p-0.5 text-slate-600 hover:bg-slate-200"
                                  title="Annulla"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setAddingSubCatId(cat.id);
                                  setNewSubName('');
                                }}
                                className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                + Sotto-cat.
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {isEditing ? (
                        <select
                          value={editTypeHint}
                          onChange={e => setEditTypeHint(e.target.value as 'USCITA' | 'ENTRATA' | 'BOTH')}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="USCITA">USCITA</option>
                          <option value="ENTRATA">ENTRATA</option>
                          <option value="BOTH">BOTH</option>
                        </select>
                      ) : (
                        <span className="text-slate-500">{cat.typeHint}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={editBudget}
                          onChange={e => setEditBudget(e.target.value)}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs w-20 text-right"
                        />
                      ) : cat.monthlyBudget && cat.monthlyBudget > 0 ? (
                        <span className="font-semibold text-indigo-700">{formatEUR(cat.monthlyBudget)}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">{stats.bankCount}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-violet-700">{stats.ccCount}</td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => saveEdit(cat.id)}
                            className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="rounded-lg bg-slate-200 p-1.5 text-slate-700 hover:bg-slate-300"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => startEdit(cat)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700"
                            title="Rinomina / Modifica"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(cat)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Elimina"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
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
