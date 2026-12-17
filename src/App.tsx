import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { t, type AppLanguage } from './utils/i18n';
import { LanguageProvider } from './utils/LanguageContext';
import { APP_INFO } from './appInfo';
import {
  LayoutDashboard,
  ArrowLeftRight,
  CreditCard,
  Activity,
  SlidersHorizontal,
  Target,
  Upload,
  Plus,
  Download,
  Clock,
  RefreshCw,
  Menu,
  X,
  CalendarRange,
  Lock,
  Settings,
  Info,
  TrendingUp,
  Sun,
  Moon,
  ChevronDown,
  CalendarCheck,
} from 'lucide-react';
import type {
  BootstrapPayload,
  CreditCardMovement,
  TabId,
  TransactionRecord,
} from './types';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { CreditCardView } from './components/CreditCardView';
import { TransactionModal } from './components/TransactionModal';
import { setFormatSettings } from './utils/finance';

const SpendingCurveView = lazy(() => import('./components/SpendingCurveView').then(m => ({ default: m.SpendingCurveView })));
const InvestmentsView = lazy(() => import('./components/InvestmentsView').then(m => ({ default: m.InvestmentsView })));
const FreeCheckView = lazy(() => import('./components/FreeCheckView').then(m => ({ default: m.FreeCheckView })));
const ForecastBudgetView = lazy(() => import('./components/ForecastBudgetView').then(m => ({ default: m.ForecastBudgetView })));
const PlansDeadlinesView = lazy(() => import('./components/PlansDeadlinesView').then(m => ({ default: m.PlansDeadlinesView })));
const ImportCenterView = lazy(() => import('./components/ImportCenterView').then(m => ({ default: m.ImportCenterView })));
const AccountingYearsView = lazy(() => import('./components/AccountingYearsView').then(m => ({ default: m.AccountingYearsView })));
const SettingsView = lazy(() => import('./components/SettingsView').then(m => ({ default: m.SettingsView })));
const AboutView = lazy(() => import('./components/AboutView').then(m => ({ default: m.AboutView })));

export function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [openGroup, setOpenGroup] = useState<string>('Operatività');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<(TransactionRecord | CreditCardMovement) | null>(null);
  const [modalReadOnly, setModalReadOnly] = useState(false);
  const [modalDefaultCC, setModalDefaultCC] = useState(false);
  const [modalDefaultValidato, setModalDefaultValidato] = useState<'SI' | 'NO'>('SI');
  const [noBankPopupDismissed, setNoBankPopupDismissed] = useState(false);

  const fetchBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/bootstrap');
      const json: BootstrapPayload = await res.json();
      if (json.settings) setFormatSettings(json.settings);
      setData(json);
      if (json.dictionaries.years.length > 0 && !json.dictionaries.years.includes(selectedYear)) {
        setSelectedYear(json.dictionaries.years.includes(2026) ? 2026 : json.dictionaries.years[json.dictionaries.years.length - 1]);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('flowledger_theme') === 'dark' ? 'dark' : 'light'
  );

  useEffect(() => {
    if (data?.settings?.theme === 'dark' || data?.settings?.theme === 'light') {
      setTheme(data.settings.theme);
      localStorage.setItem('flowledger_theme', data.settings.theme);
    }
  }, [data?.settings?.theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const [updateInfo, setUpdateInfo] = useState<{
    hasUpdate: boolean;
    latestVersion: string;
    releaseUrl: string;
    downloadUrl: string;
    assetName: string;
    releaseNotes?: string;
  } | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetch(`/api/updates/check?current=${encodeURIComponent(APP_INFO.version)}`)
        .then(r => (r.ok ? r.json() : null))
        .then(info => {
          if (info && info.hasUpdate) setUpdateInfo(info);
        })
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  const handleDownloadAndRunUpdate = async () => {
    if (!updateInfo) return;
    if (!updateInfo.downloadUrl) {
      window.open(updateInfo.releaseUrl, '_blank', 'noreferrer');
      return;
    }
    setUpdatingApp(true);
    try {
      const res = await fetch('/api/updates/download-and-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          downloadUrl: updateInfo.downloadUrl,
          assetName: updateInfo.assetName,
        }),
      });
      if (!res.ok) {
        window.open(updateInfo.downloadUrl || updateInfo.releaseUrl, '_blank', 'noreferrer');
      }
    } catch {
      window.open(updateInfo.downloadUrl || updateInfo.releaseUrl, '_blank', 'noreferrer');
    } finally {
      setUpdatingApp(false);
    }
  };

  const handleSaveRecord = async (
    payload: Record<string, unknown>,
    isEdit: boolean,
    isCreditCard: boolean,
    editId?: string
  ) => {
    const endpoint =
      isEdit && editId
        ? isCreditCard
          ? `/api/credit-card/${editId}`
          : `/api/transactions/${editId}`
        : isCreditCard
        ? '/api/credit-card'
        : '/api/transactions';
    const res = await fetch(endpoint, {
      method: isEdit && editId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Errore salvataggio');
    }
    await fetchBootstrap();
  };

  const handleQuickValidate = async (record: TransactionRecord | CreditCardMovement) => {
    const isCC = 'cardNumber' in record && Boolean(record.cardNumber);
    const nextValidato = record.validato === 'SI' ? 'NO' : 'SI';
    const endpoint = isCC ? `/api/credit-card/${record.id}` : `/api/transactions/${record.id}`;
    await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ validato: nextValidato }),
    });
    await fetchBootstrap();
  };

  const handleDelete = async (id: string, isCC = false) => {
    const endpoint = isCC ? `/api/credit-card/${id}` : `/api/transactions/${id}`;
    await fetch(endpoint, { method: 'DELETE' });
    await fetchBootstrap();
  };

  const handleBulkAction = async (ids: string[], action: string, payload?: Record<string, unknown>) => {
    await fetch('/api/transactions/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, action, payload }),
    });
    await fetchBootstrap();
  };

  const openNewModal = (opts: { isCC?: boolean; validato?: 'SI' | 'NO' } = {}) => {
    setEditingRecord(null);
    setModalReadOnly(false);
    setModalDefaultCC(Boolean(opts.isCC));
    setModalDefaultValidato(opts.validato || 'SI');
    setModalOpen(true);
  };

  const openViewModal = (record: TransactionRecord | CreditCardMovement) => {
    setEditingRecord(record);
    setModalReadOnly(true);
    setModalDefaultCC('cardNumber' in record && Boolean(record.cardNumber));
    setModalDefaultValidato(record.validato);
    setModalOpen(true);
  };

  const openEditModal = (record: TransactionRecord | CreditCardMovement) => {
    setEditingRecord(record);
    setModalReadOnly(false);
    setModalDefaultCC('cardNumber' in record && Boolean(record.cardNumber));
    setModalDefaultValidato(record.validato);
    setModalOpen(true);
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-7 w-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-600">Caricamento FlowFinance...</p>
        </div>
      </div>
    );
  }

  const transactions = data?.transactions || [];
  const creditCardMovements = data?.creditCardMovements || [];
  const categories = data?.categories || [];
  const accountingYears = data?.accountingYears || [];
  const bankAccounts = data?.bankAccounts || [];
  const creditCards = data?.creditCards || [];
  const investments = data?.investments || [];
  const autoRules = data?.autoRules || [];
  const expensePlans = data?.expensePlans || [];
  const settings = data?.settings || { currency: 'EUR' as const, thousandsSeparator: '.' as const };
  const funds = data?.funds || [];
  const payrollSnapshots = data?.payrollSnapshots || {};
  const importHistory = data?.importHistory || [];
  const dictionaries = data?.dictionaries || {
    categories: [],
    unicos: [],
    mandanti: [],
    noteSpesaOptions: [],
    cards: ['5364236400033394'],
    years: [2025, 2026, 2027],
  };

  const selectedYearClosed = accountingYears.some(y => y.year === selectedYear && y.status === 'closed');

  const lang: AppLanguage = settings.language === 'en' ? 'en' : 'it';

  const handleToggleTheme = async (nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('flowledger_theme', nextTheme);
    setData(prev =>
      prev
        ? { ...prev, settings: { ...(prev.settings || settings), theme: nextTheme } as BootstrapPayload['settings'] }
        : prev
    );
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, theme: nextTheme }),
      });
      if (res.ok) {
        await fetchBootstrap();
      }
    } catch {
      // Backend offline: localStorage + optimistic state keep theme working
    }
  };

  const handleToggleLanguage = async (nextLang: AppLanguage) => {
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...settings, language: nextLang }),
    });
    await fetchBootstrap();
  };

  const navItems: { id: TabId; label: string; icon: React.ReactNode; badge?: number; group: string }[] = [
    // 1. Operatività Quotidiana
    { id: 'overview', label: t(lang, 'nav.overview'), icon: <LayoutDashboard className="h-4 w-4" />, group: 'Operatività' },
    {
      id: 'transactions',
      label: t(lang, 'nav.transactions'),
      icon: <ArrowLeftRight className="h-4 w-4" />,
      badge: transactions.length,
      group: 'Operatività',
    },
    {
      id: 'credit-card',
      label: t(lang, 'nav.credit-card'),
      icon: <CreditCard className="h-4 w-4" />,
      badge: creditCardMovements.length,
      group: 'Operatività',
    },
    {
      id: 'plans',
      label: t(lang, 'nav.plans'),
      icon: <CalendarCheck className="h-4 w-4" />,
      badge:
        transactions.filter(t => Boolean(t.planId) && t.validato === 'NO').length +
        creditCardMovements.filter(c => Boolean(c.planId) && c.validato === 'NO').length,
      group: 'Operatività',
    },
    // 2. Pianificazione & Patrimonio
    {
      id: 'forecast',
      label: t(lang, 'nav.forecast'),
      icon: <Target className="h-4 w-4" />,
      badge:
        transactions.filter(t => t.validato === 'NO').length +
        creditCardMovements.filter(c => c.validato === 'NO').length,
      group: 'Pianificazione',
    },
    {
      id: 'investments',
      label: t(lang, 'nav.investments'),
      icon: <TrendingUp className="h-4 w-4" />,
      badge: transactions.filter(t => Boolean(t.targetInvestmentId) || t.categoriaPrincipale === 'Risparmio & Investimenti').length,
      group: 'Pianificazione',
    },
    // 3. Analisi
    { id: 'spending-curve', label: t(lang, 'nav.spending-curve'), icon: <Activity className="h-4 w-4" />, group: 'Analisi' },
    { id: 'free-check', label: t(lang, 'nav.free-check'), icon: <SlidersHorizontal className="h-4 w-4" />, group: 'Analisi' },
    // 4. Sistema & Configurazione
    { id: 'years', label: t(lang, 'nav.years'), icon: <CalendarRange className="h-4 w-4" />, badge: accountingYears.length, group: 'Sistema' },
    { id: 'import', label: t(lang, 'nav.import'), icon: <Upload className="h-4 w-4" />, group: 'Sistema' },
    { id: 'settings', label: t(lang, 'nav.settings'), icon: <Settings className="h-4 w-4" />, group: 'Sistema' },
    { id: 'about', label: t(lang, 'nav.about'), icon: <Info className="h-4 w-4" />, group: 'Sistema' },
  ];

  const currentTitle = navItems.find(n => n.id === activeTab)?.label || 'FlowFinance';

  return (
    <LanguageProvider lang={lang}>
      <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white font-bold text-sm shadow-sm shadow-indigo-500/30">
              FF
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 leading-tight">FlowFinance</div>
              <div className="text-[11px] text-slate-500">Personal Finance Studio</div>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item, idx) => {
            const active = activeTab === item.id;
            const prevGroup = idx > 0 ? navItems[idx - 1].group : null;
            const showGroupHeader = item.group !== prevGroup;
            const isGroupOpen = openGroup === item.group || active;
            return (
              <React.Fragment key={item.id}>
                {showGroupHeader && (
                  <button
                    type="button"
                    onClick={() => setOpenGroup(prev => (prev === item.group ? '' : item.group))}
                    onMouseEnter={() => {
                      if (window.innerWidth >= 1024) setOpenGroup(item.group);
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-3 py-2 ${idx > 0 ? 'mt-2' : ''} text-xs font-bold uppercase tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      openGroup === item.group
                        ? 'bg-indigo-50 text-indigo-800'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span>{item.group}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        openGroup === item.group ? 'rotate-180 text-indigo-600' : 'text-slate-400'
                      }`}
                    />
                  </button>
                )}
              {isGroupOpen && (
              <div className="ml-3 pl-2.5 border-l-2 border-indigo-200">
              <button
                onClick={() => {
                  setActiveTab(item.id);
                  setOpenGroup(item.group);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/25'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
              </div>
              )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <a
            href="/api/export/xlsx"
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
          >
            <Download className="h-3.5 w-3.5" />
            {t(lang, 'app.exportExcel')}
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900">{currentTitle}</h1>
            {selectedYearClosed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                <Lock className="h-3 w-3" />
                Anno {selectedYear} Chiuso
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? 'Passa a tema chiaro' : 'Passa a tema scuro'}
              className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:bg-slate-100 transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => openNewModal({ validato: 'NO' })}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
            >
              <Clock className="h-3.5 w-3.5" />
              {t(lang, 'app.forecastBudget')}
            </button>
            <button
              onClick={() => openNewModal({ isCC: activeTab === 'credit-card', validato: 'SI' })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              {t(lang, 'app.newTransaction')}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {updateInfo?.hasUpdate && !updateDismissed && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-400/40 bg-gradient-to-r from-indigo-600 to-indigo-700 px-5 py-3.5 text-white shadow-sm">
              <div className="space-y-0.5">
                <div className="text-xs font-bold">
                  Nuova versione disponibile: v{updateInfo.latestVersion} (attuale v{APP_INFO.version})
                </div>
                <div className="text-[11px] text-indigo-100">
                  Scarica e avvia l&apos;installer per aggiornare mantenendo tutti i tuoi dati e backup.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updatingApp}
                  onClick={handleDownloadAndRunUpdate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  {updatingApp ? 'Download in corso...' : 'Scarica e Aggiorna'}
                </button>
                <a
                  href={updateInfo.releaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-white/30 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition"
                >
                  Novità
                </a>
                <button
                  type="button"
                  onClick={() => setUpdateDismissed(true)}
                  className="rounded-lg p-1 text-indigo-100 hover:bg-white/10"
                  title="Chiudi"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
          <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Caricamento vista...</div>}>
          {activeTab === 'overview' && (
            <OverviewView
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              categories={categories}
              bankAccounts={bankAccounts}
              investments={investments}
              funds={funds}
              years={dictionaries.years}
              selectedYear={selectedYear}
              onSelectYear={setSelectedYear}
              onQuickValidate={handleQuickValidate}
              onEditRecord={openEditModal}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              bankAccounts={bankAccounts}
              creditCards={creditCards}
              categories={categories}
              dictionaries={dictionaries}
              onAddNew={v => openNewModal({ isCC: false, validato: v || 'SI' })}
              onView={openViewModal}
              onEdit={openEditModal}
              onDelete={id => handleDelete(id, false)}
              onQuickValidate={handleQuickValidate}
              onBulkAction={handleBulkAction}
            />
          )}

          {activeTab === 'credit-card' && (
            <CreditCardView
              creditCardMovements={creditCardMovements}
              bankTransactions={transactions}
              creditCards={creditCards}
              dictionaries={dictionaries}
              selectedYear={selectedYear}
              onSelectYear={setSelectedYear}
              onAddNew={() => openNewModal({ isCC: true, validato: 'SI' })}
              onView={openViewModal}
              onEdit={openEditModal}
              onDelete={id => handleDelete(id, true)}
              onQuickValidate={handleQuickValidate}
            />
          )}

          {activeTab === 'investments' && (
            <InvestmentsView
              transactions={transactions}
              investments={investments}
              bankAccounts={bankAccounts}
              categories={categories}
              dictionaries={dictionaries}
              onEdit={(rec, readOnly) => (readOnly ? openViewModal(rec) : openEditModal(rec))}
              onQuickToggleValidato={rec => handleQuickValidate(rec)}
              onDelete={id => handleDelete(id, false)}
              onBulkUpdate={(ids, patch) => handleBulkAction(ids, 'update', patch)}
              onBulkDelete={ids => handleBulkAction(ids, 'delete')}
              onNewInvestmentTx={() => openNewModal({ isCC: false, validato: 'SI' })}
            />
          )}

          {activeTab === 'spending-curve' && (
            <SpendingCurveView
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              categories={categories}
              bankAccounts={bankAccounts}
              creditCards={creditCards}
              payrollSnapshots={payrollSnapshots}
              years={dictionaries.years}
              selectedYear={selectedYear}
              onSelectYear={setSelectedYear}
            />
          )}

          {activeTab === 'free-check' && (
            <FreeCheckView
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              categories={categories}
              bankAccounts={bankAccounts}
              creditCards={creditCards}
              dictionaries={dictionaries}
            />
          )}

          {activeTab === 'forecast' && (
            <ForecastBudgetView
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              dictionaries={dictionaries}
              selectedYear={selectedYear}
              onSelectYear={setSelectedYear}
              onOpenNewForecast={() => openNewModal({ validato: 'NO' })}
              onEdit={openEditModal}
              onDelete={rec => handleDelete(rec.id, 'cardNumber' in rec && Boolean(rec.cardNumber))}
              onQuickValidate={handleQuickValidate}
            />
          )}

          {activeTab === 'plans' && (
            <PlansDeadlinesView
              plans={expensePlans}
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              bankAccounts={bankAccounts}
              creditCards={creditCards}
              categories={categories}
              selectedYear={selectedYear}
              onRefresh={fetchBootstrap}
              onEditRecord={rec => {
                openEditModal(rec);
              }}
              onDeleteRecord={rec => {
                const isCC = 'creditCardId' in rec || 'cardNumber' in rec;
                return handleDelete(rec.id, isCC);
              }}
            />
          )}
          {activeTab === 'years' && (
            <AccountingYearsView
              accountingYears={accountingYears}
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              dictionaries={dictionaries}
              onRefresh={fetchBootstrap}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              bankAccounts={bankAccounts}
              creditCards={creditCards}
              investments={investments}
              categories={categories}
              transactions={transactions}
              creditCardMovements={creditCardMovements}
              autoRules={autoRules}
              settings={settings}
              onRefresh={fetchBootstrap}
            />
          )}

          {activeTab === 'import' && (
            <ImportCenterView
              dictionaries={dictionaries}
              categories={categories}
              autoRules={autoRules}
              bankAccounts={bankAccounts}
              creditCards={creditCards}
              importHistory={importHistory}
              onImportCommitted={fetchBootstrap}
            />
          )}

          {activeTab === 'about' && <AboutView />}
          </Suspense>
        </main>
      </div>

      <TransactionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveRecord}
        dictionaries={dictionaries}
        categories={categories}
        bankAccounts={bankAccounts}
        creditCards={creditCards}
        investments={investments}
        initialRecord={editingRecord}
        initialReadOnly={modalReadOnly}
        defaultIsCreditCard={modalDefaultCC}
        defaultValidato={modalDefaultValidato}
      />

      {!loading && bankAccounts.length === 0 && !noBankPopupDismissed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {lang === 'en' ? 'Set up your first Bank Account' : 'Configura il tuo primo Conto Corrente'}
            </h3>
            <p className="text-sm text-slate-600">
              {lang === 'en'
                ? 'No bank account has been configured yet. Set up your first bank account in Settings to start using FlowFinance.'
                : 'Non hai ancora impostato nessun conto corrente. Configura il primo conto corrente nelle Impostazioni per iniziare ad usare il programma.'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNoBankPopupDismissed(true)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                {lang === 'en' ? 'Later' : 'Più tardi'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNoBankPopupDismissed(true);
                  setActiveTab('settings');
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                {lang === 'en' ? 'Go to Settings' : 'Vai alle Impostazioni'}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </LanguageProvider>
  );
}

export default App;
