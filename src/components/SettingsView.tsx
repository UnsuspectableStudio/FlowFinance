import React, { useEffect, useRef, useState } from 'react';
import {
  Settings,
  Building2,
  CreditCard,
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
  Tags,
  Wand2,
  TrendingUp,
  HardDrive,
  Download,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  AutoRule,
  BankAccount,
  CategoryItem,
  CreditCardConfig,
  CreditCardMovement,
  InvestmentAccount,
  InvestmentType,
  TransactionRecord,
} from '../types';
import { formatEUR, setFormatSettings } from '../utils/finance';
import { useLanguage } from '../utils/LanguageContext';
import { CategoriesView } from './CategoriesView';

interface Props {
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  investments: InvestmentAccount[];
  categories: CategoryItem[];
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  autoRules: AutoRule[];
  settings: AppSettings;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<Props> = ({
  bankAccounts,
  creditCards,
  investments,
  categories,
  transactions,
  creditCardMovements,
  autoRules,
  settings,
  onRefresh,
}) => {
  const { tr } = useLanguage();
  const [subTab, setSubTab] = useState<'accounts' | 'categories' | 'rules' | 'preferences' | 'backup'>('accounts');
  const [backupFiles, setBackupFiles] = useState<{ filename: string; size: number; createdAt: string }[]>([]);
  const [backupMode, setBackupMode] = useState<'fulldb' | 'filtered'>('fulldb');
  const [backupYear, setBackupYear] = useState<string>('');
  const [backupBankId, setBackupBankId] = useState<string>('');
  const [backupCardId, setBackupCardId] = useState<string>('');
  const [backupInvId, setBackupInvId] = useState<string>('');
  const backupImportRef = useRef<HTMLInputElement>(null);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<{
    filename: string;
    app: string;
    mode: string;
    transactionsCount: number;
    creditCardCount: number;
    bankAccountsCount: number;
    creditCardsCount: number;
    investmentsCount: number;
    categoriesCount: number;
  } | null>(null);

  const handleSelectBackupImport = async (file: File) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/backups/import?dryRun=true', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'File non compatibile.');
      setPendingImportFile(file);
      setImportPreview(data);
    } catch (e) {
      setPendingImportFile(null);
      setImportPreview(null);
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCommitBackupImport = async (mode: 'merge' | 'replace') => {
    if (!pendingImportFile) return;
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', pendingImportFile);
      const res = await fetch(`/api/backups/import?mode=${mode}`, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore importazione backup.');
      setPendingImportFile(null);
      setImportPreview(null);
      await onRefresh();
      await loadBackups();
      setMsg(
        mode === 'replace'
          ? `Backup "${data.filename}" ripristinato (sostituzione completa: ${data.added} movimenti).`
          : `Backup "${data.filename}" unito ai dati esistenti (+${data.added} nuovi movimenti).`
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const loadBackups = async () => {
    try {
      const res = await fetch('/api/backups');
      const data = await res.json();
      if (res.ok) setBackupFiles(data.files || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (subTab === 'backup') {
      loadBackups();
    }
  }, [subTab]);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [currency, setCurrency] = useState<AppSettings['currency']>(settings.currency);
  const [thousandsSeparator, setThousandsSeparator] = useState<AppSettings['thousandsSeparator']>(settings.thousandsSeparator);
  const [language, setLanguage] = useState<'it' | 'en'>(settings.language === 'en' ? 'en' : 'it');
  const [theme, setTheme] = useState<'light' | 'dark'>(settings.theme === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    setTheme(settings.theme === 'dark' ? 'dark' : 'light');
  }, [settings.theme]);

  // Bank Account Form
  const [baBankName, setBaBankName] = useState('');
  const [baHolder, setBaHolder] = useState('');
  const [baIban, setBaIban] = useState('');
  const [baNotes, setBaNotes] = useState('');
  const [baInitialBalance, setBaInitialBalance] = useState('0');
  const [editingBaId, setEditingBaId] = useState<string | null>(null);

  // Auto Rules Form
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleCat, setRuleCat] = useState('');
  const [ruleSub, setRuleSub] = useState('');
  const [editBa, setEditBa] = useState<Partial<BankAccount>>({});

  // Credit Card Form
  const [ccName, setCcName] = useState('');
  const [ccHolder, setCcHolder] = useState('');
  const [ccNumber, setCcNumber] = useState('');
  const [ccBillingDay, setCcBillingDay] = useState(5);
  const [ccBankId, setCcBankId] = useState(bankAccounts[0]?.id || '');
  const [editingCcId, setEditingCcId] = useState<string | null>(null);
  const [editCc, setEditCc] = useState<Partial<CreditCardConfig>>({});

  // Investment / PAC form
  const [invName, setInvName] = useState('');
  const [invType, setInvType] = useState<InvestmentType>('PAC');
  const [invIsin, setInvIsin] = useState('');
  const [invHolder, setInvHolder] = useState('');
  const [invBankId, setInvBankId] = useState(bankAccounts[0]?.id || '');
  const [invMonthly, setInvMonthly] = useState('0');
  const [invBillingDay, setInvBillingDay] = useState('1');
  const [invInitial, setInvInitial] = useState('0');
  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [editInv, setEditInv] = useState<Partial<InvestmentAccount>>({});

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

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baBankName.trim()) return;
    const res = await callApi('/api/bank-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bankName: baBankName,
        accountHolder: baHolder,
        iban: baIban,
        notes: baNotes,
        initialBalance: Number(baInitialBalance || 0),
      }),
    });
    if (res) {
      setMsg(`Conto corrente "${baBankName}" aggiunto.`);
      setBaBankName('');
      setBaHolder('');
      setBaIban('');
      setBaNotes('');
      setBaInitialBalance('0');
    }
  };

  const handleSaveBank = async (id: string) => {
    const res = await callApi(`/api/bank-accounts/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editBa),
    });
    if (res) {
      setEditingBaId(null);
      setMsg('Conto corrente aggiornato.');
    }
  };

  const handleDeleteBank = async (id: string, name: string) => {
    if (!window.confirm(`Eliminare il conto corrente "${name}"?`)) return;
    const res = await callApi(`/api/bank-accounts/${id}`, { method: 'DELETE' });
    if (res) setMsg(`Conto corrente "${name}" eliminato.`);
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ccName.trim()) return;
    const res = await callApi('/api/credit-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: ccName,
        holderName: ccHolder,
        cardNumber: ccNumber,
        billingDay: ccBillingDay,
        bankAccountId: ccBankId || bankAccounts[0]?.id || '',
      }),
    });
    if (res) {
      setMsg(`Carta di credito "${ccName}" aggiunta.`);
      setCcName('');
      setCcHolder('');
      setCcNumber('');
      setCcBillingDay(5);
    }
  };

  const handleSaveCard = async (id: string) => {
    const res = await callApi(`/api/credit-cards/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editCc),
    });
    if (res) {
      setEditingCcId(null);
      setMsg('Carta di credito aggiornata.');
    }
  };

  const [deletingCard, setDeletingCard] = useState<{ id: string; name: string } | null>(null);

  const handleDeleteCard = async (id: string, name: string) => {
    setDeletingCard({ id, name });
  };

  const confirmDeleteCard = async (deleteMovements: boolean) => {
    if (!deletingCard) return;
    const { id, name } = deletingCard;
    setDeletingCard(null);
    const res = await callApi(`/api/credit-cards/${id}?deleteMovements=${deleteMovements ? 'true' : 'false'}`, {
      method: 'DELETE',
    });
    if (res) {
      setMsg(
        deleteMovements
          ? `Carta di credito "${name}" e relativi movimenti eliminati.`
          : `Carta di credito "${name}" eliminata (i movimenti contabilizzati rimangono nello storico).`
      );
    }
  };

  const handleAddInv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invName.trim()) return;
    const res = await callApi('/api/investments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: invName.trim(),
        type: invType,
        isin: invIsin.trim(),
        holderName: invHolder.trim(),
        bankAccountId: invBankId || bankAccounts[0]?.id || '',
        monthlyContribution: Number(invMonthly || 0),
        billingDay: Number(invBillingDay || 1),
        initialBalance: Number(invInitial || 0),
      }),
    });
    if (res) {
      setMsg(`Investimento / Risparmio "${invName.trim()}" aggiunto.`);
      setInvName('');
      setInvIsin('');
      setInvHolder('');
      setInvMonthly('0');
      setInvInitial('0');
    }
  };

  const handleSaveInv = async (id: string) => {
    const res = await callApi(`/api/investments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editInv),
    });
    if (res) {
      setEditingInvId(null);
      setMsg('Investimento / Risparmio aggiornato.');
    }
  };

  const handleDeleteInv = async (id: string, name: string) => {
    if (!window.confirm(`Eliminare "${name}"?`)) return;
    const res = await callApi(`/api/investments/${id}`, { method: 'DELETE' });
    if (res) setMsg(`Investimento / Risparmio "${name}" eliminato.`);
  };

  const bankNameById = (id: string) => bankAccounts.find(b => b.id === id)?.bankName || '—';

  const handleSaveFormatting = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callApi('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency, thousandsSeparator, language, theme }),
    });
    if (res) {
      setFormatSettings({ currency, thousandsSeparator });
      setMsg('Impostazioni valuta e formattazione salvate.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Dark Fintech Header */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white shadow-sm border border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
            <Settings className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight">{tr('Impostazioni', 'Settings')}</h2>
            <p className="text-xs text-slate-400">
              {tr(
                'Gestisci Tema (Chiaro/Scuro), Valuta, Conti Correnti, Carte di Credito, Categorie e Backup.',
                'Manage Theme (Light/Dark), Currency, Bank Accounts, Credit Cards, Categories, and Backups.'
              )}
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-xl bg-slate-800/90 border border-slate-700/70 p-1 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('accounts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
              subTab === 'accounts' ? 'bg-indigo-500 text-white shadow-xs' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {tr('Conti & Carte', 'Accounts & Cards')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
              subTab === 'categories' ? 'bg-indigo-500 text-white shadow-xs' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Tags className="h-3.5 w-3.5" />
            {tr('Categorie', 'Categories')} ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
              subTab === 'rules' ? 'bg-indigo-500 text-white shadow-xs' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            {tr('Regole Auto', 'Auto Rules')} ({autoRules.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('preferences')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'preferences' ? 'bg-indigo-500 text-white shadow-xs' : 'text-slate-300 hover:text-white'
            }`}
          >
            {tr('Preferenze & Aspetto', 'Preferences & Theme')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('backup')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
              subTab === 'backup' ? 'bg-indigo-500 text-white shadow-xs' : 'text-slate-300 hover:text-white'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5" />
            {tr('Backup Dati', 'Data Backup')}
          </button>
        </div>
      </div>

      {subTab === 'backup' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-amber-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Backup Strutturato in data/backup/</h3>
                <p className="text-xs text-slate-500">
                  Salva l&apos;intero database (<code>fulldb</code>) oppure un backup selettivo filtrato per anno, conto corrente, carta o investimento.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 cursor-pointer">
                <input
                  type="radio"
                  name="backupMode"
                  checked={backupMode === 'fulldb'}
                  onChange={() => setBackupMode('fulldb')}
                />
                <span className="font-semibold text-slate-800">Backup Completo (fulldb)</span>
              </label>
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 cursor-pointer">
                <input
                  type="radio"
                  name="backupMode"
                  checked={backupMode === 'filtered'}
                  onChange={() => setBackupMode('filtered')}
                />
                <span className="font-semibold text-slate-800">Backup Filtrato (Anno / CC / Carta / Investimento)</span>
              </label>
            </div>

            {backupMode === 'filtered' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Anno (year_...)</label>
                  <select
                    value={backupYear}
                    onChange={e => setBackupYear(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="">-- Tutti gli Anni --</option>
                    {[...new Set([...transactions.map(t => t.bgtYear), ...creditCardMovements.map(c => c.bgtYear)])]
                      .filter(Boolean)
                      .sort((a, b) => a - b)
                      .map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Conto Corrente (cc_...)</label>
                  <select
                    value={backupBankId}
                    onChange={e => setBackupBankId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="">-- Tutti i Conti --</option>
                    {bankAccounts.map(ba => (
                      <option key={ba.id} value={ba.id}>{ba.bankName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Carta di Credito (card_...)</label>
                  <select
                    value={backupCardId}
                    onChange={e => setBackupCardId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="">-- Tutte le Carte --</option>
                    {creditCards.map(cc => (
                      <option key={cc.id} value={cc.id}>{cc.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Investimento / PAC (inv_...)</label>
                  <select
                    value={backupInvId}
                    onChange={e => setBackupInvId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="">-- Tutti gli Investimenti --</option>
                    {investments.map(inv => (
                      <option key={inv.id} value={inv.id}>{inv.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-slate-500">
                Nome generato:{' '}
                <code className="rounded bg-slate-100 px-2 py-0.5 text-slate-800">
                  FlowFinance_Backup_AAAA-MM-GG_HH-MM-SS_
                  {backupMode === 'fulldb' || (!backupYear && !backupBankId && !backupCardId && !backupInvId)
                    ? 'fulldb'
                    : [
                        backupYear ? `year_${backupYear}` : '',
                        backupBankId ? `cc_${(bankAccounts.find(b => b.id === backupBankId)?.bankName || '').replace(/[^a-zA-Z0-9_-]+/g, '_')}` : '',
                        backupCardId ? `card_${(creditCards.find(c => c.id === backupCardId)?.name || '').replace(/[^a-zA-Z0-9_-]+/g, '_')}` : '',
                        backupInvId ? `inv_${(investments.find(i => i.id === backupInvId)?.name || '').replace(/[^a-zA-Z0-9_-]+/g, '_')}` : '',
                      ]
                        .filter(Boolean)
                        .join('_')}
                  .json
                </code>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={backupImportRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectBackupImport(f);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => backupImportRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" /> {tr('Importa Backup', 'Import Backup')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await callApi('/api/backups/create', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        mode: backupMode,
                        year: backupYear,
                        bankAccountId: backupBankId,
                        creditCardId: backupCardId,
                        investmentId: backupInvId,
                      }),
                    });
                    if (res) {
                      setMsg(`Backup creato in data/backup/: ${res.filename}`);
                      await loadBackups();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  <HardDrive className="h-3.5 w-3.5" /> {tr('Crea Backup', 'Create Backup')}
                </button>
              </div>
            </div>

            {importPreview && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    File compatibile: {importPreview.filename} ({importPreview.app} · {importPreview.mode})
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingImportFile(null);
                      setImportPreview(null);
                    }}
                    className="text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-3 text-emerald-800">
                  <span>Movimenti Conto: <strong>{importPreview.transactionsCount}</strong></span>
                  <span>Movimenti Carta: <strong>{importPreview.creditCardCount}</strong></span>
                  <span>Conti: <strong>{importPreview.bankAccountsCount}</strong></span>
                  <span>Carte: <strong>{importPreview.creditCardsCount}</strong></span>
                  <span>Investimenti: <strong>{importPreview.investmentsCount}</strong></span>
                  <span>Categorie: <strong>{importPreview.categoriesCount}</strong></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCommitBackupImport('merge')}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Unisci ai dati esistenti
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Sostituire completamente i dati attuali con quelli del backup selezionato?')) {
                        handleCommitBackupImport('replace');
                      }
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    Sostituisci dati attuali
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Archivio Backup in data/backup/ ({backupFiles.length})</h3>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {backupFiles.length === 0 ? (
                <p className="p-6 text-center text-slate-400">Nessun file di backup presente in data/backup/.</p>
              ) : (
                backupFiles.map(f => (
                  <div key={f.filename} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                    <div>
                      <div className="font-mono font-semibold text-slate-800">{f.filename}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(f.createdAt).toLocaleString('it-IT')} · {(f.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-2">
                      <a
                        href={`/api/backups/download/${encodeURIComponent(f.filename)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="h-3.5 w-3.5" /> Scarica
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Ripristinare il backup "${f.filename}" (modalità aggiunta record mancanti)?`)) return;
                          const res = await callApi(`/api/backups/restore/${encodeURIComponent(f.filename)}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ mode: 'merge' }),
                          });
                          if (res) setMsg(`Ripristino completato da ${f.filename}.`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Ripristina (Unisci)
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Eliminare il file di backup "${f.filename}"?`)) return;
                          await callApi(`/api/backups/${encodeURIComponent(f.filename)}`, { method: 'DELETE' });
                          await loadBackups();
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : subTab === 'categories' ? (
        <CategoriesView
          categories={categories}
          transactions={transactions}
          creditCardMovements={creditCardMovements}
          onRefresh={onRefresh}
        />
      ) : subTab === 'rules' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Regole di Auto-Categorizzazione</h3>
              <p className="text-xs text-slate-500">
                Applicate automaticamente durante l&apos;importazione dei file bancari e carta di credito.
              </p>
            </div>
          </div>

          <form
            onSubmit={async e => {
              e.preventDefault();
              if (!ruleKeyword.trim() || !ruleCat) return;
              const res = await callApi('/api/rules', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ keyword: ruleKeyword.trim(), categoriaPrincipale: ruleCat, sottoCategoria: ruleSub }),
              });
              if (res) {
                setRuleKeyword('');
                setRuleCat('');
                setRuleSub('');
                setMsg('Regola aggiunta.');
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200"
          >
            <input
              type="text"
              required
              value={ruleKeyword}
              onChange={e => setRuleKeyword(e.target.value)}
              placeholder="Se descrizione contiene... (es. ESSELUNGA)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <select
              required
              value={ruleCat}
              onChange={e => {
                setRuleCat(e.target.value);
                setRuleSub('');
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">-- Categoria Principale --</option>
              {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <select
              value={ruleSub}
              onChange={e => setRuleSub(e.target.value)}
              disabled={!ruleCat}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
            >
              <option value="">-- Sotto-Categoria --</option>
              {(categories.find(c => c.name === ruleCat)?.subcategories || []).map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Aggiungi Regola
            </button>
          </form>

          <div className="divide-y divide-slate-100 text-xs">
            {autoRules.length === 0 ? (
              <div className="py-8 text-center text-slate-500">Nessuna regola personalizzata configurata.</div>
            ) : (
              autoRules.map(r => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold text-slate-900">&ldquo;{r.keyword}&rdquo;</span>
                    <span className="mx-2 text-slate-400">→</span>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      {r.categoriaPrincipale}
                    </span>
                    {r.sottoCategoria && (
                      <span className="ml-1.5 rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                        {r.sottoCategoria}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => callApi(`/api/rules/${r.id}`, { method: 'DELETE' })}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <>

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

      {/* Currency & Number Formatting Section */}
      {subTab === 'preferences' ? (
      <form onSubmit={handleSaveFormatting} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Valuta & Formattazione Numeri</h3>
            <p className="text-xs text-slate-500">
              Imposta la valuta e il separatore delle migliaia usati in tutto il programma (Conto Corrente e Carta di Credito).
            </p>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
          >
            Salva Formattazione
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Valuta</label>
            <select
              value={currency}
              onChange={e => setCurrency(e.target.value as AppSettings['currency'])}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CHF">CHF (CHF)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Separatore delle Migliaia</label>
            <select
              value={thousandsSeparator}
              onChange={e => setThousandsSeparator(e.target.value as AppSettings['thousandsSeparator'])}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value=".">Punto (1.234,56)</option>
              <option value=",">Virgola (1,234.56)</option>
              <option value=" ">Spazio (1 234,56)</option>
              <option value="">Nessuno (1234,56)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Lingua / Language</label>
            <select
              value={language}
              onChange={async e => {
                const nextLang = e.target.value as 'it' | 'en';
                setLanguage(nextLang);
                await callApi('/api/settings', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ currency, thousandsSeparator, language: nextLang, theme }),
                });
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="it">Italiano</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {tr('Tema Interfaccia', 'Interface Theme')}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['light', 'dark'] as const).map(opt => (
                <button
                  key={opt}
                  type="button"
                  onClick={async () => {
                    setTheme(opt);
                    document.documentElement.setAttribute('data-theme', opt);
                    await callApi('/api/settings', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ currency, thousandsSeparator, language, theme: opt }),
                    });
                  }}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                    theme === opt
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt === 'light' ? tr('Chiara', 'Light') : tr('Scura', 'Dark')}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col justify-end pb-1.5">
            <span className="text-[11px] text-slate-500">Anteprima attiva:</span>
            <span className="text-sm font-bold text-indigo-700 tabular-nums">{formatEUR(12345.67)}</span>
          </div>
        </div>
      </form>
      ) : (
      <>
      {/* Conti Correnti Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Conti Correnti ({bankAccounts.length})</h3>
        </div>

        <form onSubmit={handleAddBank} className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <input
            type="text"
            required
            value={baBankName}
            onChange={e => setBaBankName(e.target.value)}
            placeholder="Nome Banca / Conto *"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={baHolder}
            onChange={e => setBaHolder(e.target.value)}
            placeholder="Intestazione Conto"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={baIban}
            onChange={e => setBaIban(e.target.value)}
            placeholder="IBAN"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
          />
          <input
            type="number"
            step="0.01"
            value={baInitialBalance}
            onChange={e => setBaInitialBalance(e.target.value)}
            placeholder="Saldo Iniziale"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums"
          />
          <input
            type="text"
            value={baNotes}
            onChange={e => setBaNotes(e.target.value)}
            placeholder="Note"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Aggiungi Conto
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold">Banca / Nome Conto</th>
                <th className="py-2.5 px-3 text-left font-semibold">Intestazione</th>
                <th className="py-2.5 px-3 text-left font-semibold">IBAN</th>
                <th className="py-2.5 px-3 text-right font-semibold">Saldo Iniziale</th>
                <th className="py-2.5 px-3 text-left font-semibold">Note</th>
                <th className="py-2.5 px-3 text-right font-semibold">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bankAccounts.map(ba => {
                const isEd = editingBaId === ba.id;
                return (
                  <tr key={ba.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {isEd ? (
                        <input
                          value={editBa.bankName || ''}
                          onChange={e => setEditBa(p => ({ ...p, bankName: e.target.value }))}
                          className="rounded border border-indigo-400 px-2 py-1 text-xs w-full"
                        />
                      ) : (
                        ba.bankName
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {isEd ? (
                        <input
                          value={editBa.accountHolder || ''}
                          onChange={e => setEditBa(p => ({ ...p, accountHolder: e.target.value }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-full"
                        />
                      ) : (
                        ba.accountHolder || '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {isEd ? (
                        <input
                          value={editBa.iban || ''}
                          onChange={e => setEditBa(p => ({ ...p, iban: e.target.value }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-full font-mono"
                        />
                      ) : (
                        ba.iban || '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-slate-800">
                      {isEd ? (
                        <input
                          type="number"
                          step="0.01"
                          value={editBa.initialBalance ?? 0}
                          onChange={e => setEditBa(p => ({ ...p, initialBalance: Number(e.target.value) }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-24 text-right"
                        />
                      ) : (
                        formatEUR(ba.initialBalance || 0)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {isEd ? (
                        <input
                          value={editBa.notes || ''}
                          onChange={e => setEditBa(p => ({ ...p, notes: e.target.value }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-full"
                        />
                      ) : (
                        ba.notes || '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {isEd ? (
                        <div className="inline-flex gap-1">
                          <button onClick={() => handleSaveBank(ba.id)} className="rounded bg-emerald-600 p-1.5 text-white">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => setEditingBaId(null)} className="rounded bg-slate-200 p-1.5 text-slate-700">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <button
                            onClick={() => {
                              setEditingBaId(ba.id);
                              setEditBa(ba);
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteBank(ba.id, ba.bankName)}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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

      {/* Carte di Credito Section */}
      <div className="rounded-2xl border border-violet-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-violet-600" />
          <h3 className="text-sm font-bold text-slate-900">Carte di Credito ({creditCards.length})</h3>
        </div>

        <form onSubmit={handleAddCard} className="grid grid-cols-1 sm:grid-cols-6 gap-3 bg-violet-50/50 p-3.5 rounded-xl border border-violet-100">
          <input
            type="text"
            required
            value={ccName}
            onChange={e => setCcName(e.target.value)}
            placeholder="Nome Carta *"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={ccHolder}
            onChange={e => setCcHolder(e.target.value)}
            placeholder="Nome Titolare"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={ccNumber}
            onChange={e => setCcNumber(e.target.value)}
            placeholder="Numero Carta"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
          />
          <input
            type="number"
            min={1}
            max={28}
            value={ccBillingDay}
            onChange={e => setCcBillingDay(Number(e.target.value))}
            placeholder="Giorno Addebito (1-28)"
            title="Giorno di addebito del mese successivo"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs tabular-nums"
          />
          <select
            value={ccBankId}
            onChange={e => setCcBankId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            {bankAccounts.map(b => (
              <option key={b.id} value={b.id}>Appoggio: {b.bankName}</option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Aggiungi Carta
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 text-left font-semibold">Nome Carta</th>
                <th className="py-2.5 px-3 text-left font-semibold">Titolare</th>
                <th className="py-2.5 px-3 text-left font-semibold">Numero Carta</th>
                <th className="py-2.5 px-3 text-center font-semibold">Giorno Addebito (M+1)</th>
                <th className="py-2.5 px-3 text-left font-semibold">Conto Corrente Appoggio</th>
                <th className="py-2.5 px-3 text-right font-semibold">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {creditCards.map(cc => {
                const isEd = editingCcId === cc.id;
                return (
                  <tr key={cc.id} className="hover:bg-violet-50/30">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {isEd ? (
                        <input
                          value={editCc.name || ''}
                          onChange={e => setEditCc(p => ({ ...p, name: e.target.value }))}
                          className="rounded border border-violet-400 px-2 py-1 text-xs w-full"
                        />
                      ) : (
                        cc.name
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {isEd ? (
                        <input
                          value={editCc.holderName || ''}
                          onChange={e => setEditCc(p => ({ ...p, holderName: e.target.value }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-full"
                        />
                      ) : (
                        cc.holderName || '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {isEd ? (
                        <input
                          value={editCc.cardNumber || ''}
                          onChange={e => setEditCc(p => ({ ...p, cardNumber: e.target.value }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-full font-mono"
                        />
                      ) : (
                        cc.cardNumber || '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-violet-700">
                      {isEd ? (
                        <input
                          type="number"
                          min={1}
                          max={28}
                          value={editCc.billingDay || 5}
                          onChange={e => setEditCc(p => ({ ...p, billingDay: Number(e.target.value) }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-16 text-center"
                        />
                      ) : (
                        `Giorno ${cc.billingDay}`
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {isEd ? (
                        <select
                          value={editCc.bankAccountId || ''}
                          onChange={e => setEditCc(p => ({ ...p, bankAccountId: e.target.value }))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs w-full"
                        >
                          {bankAccounts.map(b => (
                            <option key={b.id} value={b.id}>{b.bankName}</option>
                          ))}
                        </select>
                      ) : (
                        bankNameById(cc.bankAccountId)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {isEd ? (
                        <div className="inline-flex gap-1">
                          <button onClick={() => handleSaveCard(cc.id)} className="rounded bg-emerald-600 p-1.5 text-white">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => setEditingCcId(null)} className="rounded bg-slate-200 p-1.5 text-slate-700">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <button
                            onClick={() => {
                              setEditingCcId(cc.id);
                              setEditCc(cc);
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteCard(cc.id, cc.name)}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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

      {/* Investments & Savings (PAC) Section */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">Investimenti / Risparmi &amp; PAC ({investments.length})</h3>
        </div>
        <form onSubmit={handleAddInv} className="p-5 bg-slate-50/70 border-b border-slate-100 grid grid-cols-1 md:grid-cols-8 gap-2.5 items-end">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Nome Fondo / Strumento *</label>
            <input
              type="text"
              required
              value={invName}
              onChange={e => setInvName(e.target.value)}
              placeholder="es. PAC ETF MSCI World"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipologia</label>
            <select
              value={invType}
              onChange={e => setInvType(e.target.value as InvestmentType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="PAC">PAC</option>
              <option value="ETF / Azioni">ETF / Azioni</option>
              <option value="Conto Deposito">Conto Deposito</option>
              <option value="Fondo Pensione">Fondo Pensione</option>
              <option value="Obbligazioni">Obbligazioni</option>
              <option value="Altro Risparmio">Altro Risparmio</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">ISIN / Codice</label>
            <input
              type="text"
              value={invIsin}
              onChange={e => setInvIsin(e.target.value)}
              placeholder="opzionale"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">CC di Appoggio</label>
            <select
              value={invBankId}
              onChange={e => setInvBankId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">-- Seleziona CC --</option>
              {bankAccounts.map(ba => (
                <option key={ba.id} value={ba.id}>{ba.bankName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Rata PAC / Mese</label>
            <input
              type="number"
              step="0.01"
              value={invMonthly}
              onChange={e => setInvMonthly(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Saldo Iniziale</label>
            <input
              type="number"
              step="0.01"
              value={invInitial}
              onChange={e => setInvInitial(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> Aggiungi
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 text-left font-semibold">Strumento</th>
                <th className="py-2.5 px-3 text-left font-semibold">Tipologia</th>
                <th className="py-2.5 px-3 text-left font-semibold">ISIN</th>
                <th className="py-2.5 px-3 text-left font-semibold">CC di Appoggio</th>
                <th className="py-2.5 px-3 text-right font-semibold">Rata PAC</th>
                <th className="py-2.5 px-3 text-right font-semibold">Saldo Iniziale</th>
                <th className="py-2.5 px-4 text-right font-semibold">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {investments.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    Nessun investimento o PAC configurato.
                  </td>
                </tr>
              )}
              {investments.map(inv => {
                const isEditing = editingInvId === inv.id;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {isEditing ? (
                        <input
                          value={editInv.name ?? inv.name}
                          onChange={e => setEditInv({ ...editInv, name: e.target.value })}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      ) : (
                        inv.name
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{inv.type}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{inv.isin || '—'}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {isEditing ? (
                        <select
                          value={editInv.bankAccountId ?? inv.bankAccountId}
                          onChange={e => setEditInv({ ...editInv, bankAccountId: e.target.value })}
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="">-- Nessuno --</option>
                          {bankAccounts.map(ba => (
                            <option key={ba.id} value={ba.id}>{ba.bankName}</option>
                          ))}
                        </select>
                      ) : (
                        bankNameById(inv.bankAccountId)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatEUR(inv.monthlyContribution || 0)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatEUR(inv.initialBalance || 0)}</td>
                    <td className="py-2.5 px-4 text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <button onClick={() => handleSaveInv(inv.id)} className="rounded p-1 text-emerald-600 hover:bg-emerald-50">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => setEditingInvId(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1">
                          <button
                            onClick={() => {
                              setEditingInvId(inv.id);
                              setEditInv(inv);
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteInv(inv.id, inv.name)}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
        </>
      )}
      {deletingCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Elimina carta "{deletingCard.name}"
            </h3>
            <p className="text-sm text-slate-600">
              Scegli come procedere con i movimenti associati a questa carta:
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => confirmDeleteCard(false)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100"
              >
                <div className="text-sm font-semibold text-slate-900">Elimina solo la carta</div>
                <div className="text-xs text-slate-500">
                  Nota: i movimenti contabilizzati rimangono salvati nello storico.
                </div>
              </button>
              <button
                type="button"
                onClick={() => confirmDeleteCard(true)}
                className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left hover:bg-rose-100"
              >
                <div className="text-sm font-semibold text-rose-700">Elimina carta e tutti i suoi movimenti</div>
                <div className="text-xs text-rose-600">
                  Rimuove definitivamente la carta e tutte le transazioni collegate.
                </div>
              </button>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setDeletingCard(null)}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Annulla
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
