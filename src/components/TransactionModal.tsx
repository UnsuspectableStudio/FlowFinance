import React, { useState, useEffect } from 'react';
import { X, Calendar, Repeat, CreditCard, Wallet, CheckCircle2, Clock, Edit3, Eye, Lock } from 'lucide-react';
import type {
  BankAccount,
  CategoryItem,
  CreditCardConfig,
  CreditCardMovement,
  Dictionaries,
  InvestmentAccount,
  TransactionRecord,
} from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, isEdit: boolean, isCreditCard: boolean, editId?: string) => Promise<void>;
  dictionaries: Dictionaries;
  categories: CategoryItem[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  investments?: InvestmentAccount[];
  initialRecord?: (TransactionRecord | CreditCardMovement) | null;
  initialReadOnly?: boolean;
  defaultIsCreditCard?: boolean;
  defaultValidato?: 'SI' | 'NO';
}

export const TransactionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSave,
  dictionaries,
  categories,
  bankAccounts,
  creditCards,
  investments = [],
  initialRecord,
  initialReadOnly = false,
  defaultIsCreditCard = false,
  defaultValidato = 'SI',
}) => {
  const isEdit = Boolean(initialRecord);
  const today = new Date().toISOString().slice(0, 10);
  const isLockedRecord = Boolean(initialRecord?.isMirrorTransfer || initialRecord?.isVirtualCardCharge);
  const [readOnly, setReadOnly] = useState(initialReadOnly || isLockedRecord);

  const [isCC, setIsCC] = useState(defaultIsCreditCard);
  const [type, setType] = useState<'ENTRATA' | 'USCITA'>('USCITA');
  const [amount, setAmount] = useState('');
  const [validato, setValidato] = useState<'SI' | 'NO'>(defaultValidato);
  const [data, setData] = useState(today);
  const [isExtraordinary, setIsExtraordinary] = useState(false);
  const [categoriaPrincipale, setCategoriaPrincipale] = useState('');
  const [sottoCategoria, setSottoCategoria] = useState('');
  const [unico, setUnico] = useState('');
  const [noteSpesa, setNoteSpesa] = useState('');
  const [mandanteRicevente, setMandanteRicevente] = useState('');
  const [note, setNote] = useState('');
  const [cardNumber, setCardNumber] = useState('5364236400033394');
  const [bankAccountId, setBankAccountId] = useState(bankAccounts[0]?.id || '');
  const [isInternalTransfer, setIsInternalTransfer] = useState(false);
  const [targetBankAccountId, setTargetBankAccountId] = useState('');
  const [targetInvestmentId, setTargetInvestmentId] = useState('');
  const [creditCardId, setCreditCardId] = useState(creditCards[0]?.id || '');
  const [deferToNextMonth, setDeferToNextMonth] = useState(false);
  const [causale, setCausale] = useState('');
  const [ricorrente, setRicorrente] = useState(false);
  const [recurrenceCount, setRecurrenceCount] = useState(1);
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setReadOnly(Boolean(initialReadOnly || initialRecord?.isMirrorTransfer || initialRecord?.isVirtualCardCharge));
    if (initialRecord) {
      const recordIsCC = 'cardNumber' in initialRecord && Boolean(initialRecord.cardNumber);
      setIsCC(recordIsCC);
      setType(initialRecord.type);
      const amt = initialRecord.type === 'ENTRATA' ? initialRecord.entrate : initialRecord.uscite;
      setAmount(String(amt || ''));
      setValidato(initialRecord.validato);
      setData(initialRecord.data || today);
      setIsExtraordinary(Boolean(initialRecord.isExtraordinary));
      setCategoriaPrincipale(initialRecord.categoriaPrincipale || '');
      setSottoCategoria(initialRecord.sottoCategoria || '');
      setUnico(initialRecord.unico || '');
      setNoteSpesa(initialRecord.noteSpesa || '');
      setMandanteRicevente(initialRecord.mandanteRicevente || '');
      setNote(initialRecord.note || '');
      setRicorrente(Boolean(initialRecord.ricorrente));
      setBankAccountId(initialRecord.bankAccountId || bankAccounts[0]?.id || '');
      setIsInternalTransfer(Boolean(initialRecord.isInternalTransfer));
      setTargetBankAccountId(initialRecord.targetBankAccountId || '');
      setTargetInvestmentId(initialRecord.targetInvestmentId || '');
      setCreditCardId((initialRecord as CreditCardMovement).creditCardId || creditCards[0]?.id || '');
      setDeferToNextMonth(Boolean((initialRecord as CreditCardMovement).deferToNextMonth));
      setCardNumber((initialRecord as CreditCardMovement).cardNumber || '5364236400033394');
      setCausale((initialRecord as CreditCardMovement).causale || '');
      setRecurrenceCount(1);
    } else {
      setIsCC(defaultIsCreditCard);
      setType('USCITA');
      setAmount('');
      setValidato(defaultValidato);
      setData(today);
      setIsExtraordinary(false);
      setCategoriaPrincipale('');
      setSottoCategoria('');
      setUnico('');
      setNoteSpesa('');
      setMandanteRicevente('');
      setNote('');
      setBankAccountId(bankAccounts[0]?.id || '');
      setIsInternalTransfer(false);
      setTargetBankAccountId('');
      setTargetInvestmentId('');
      setCreditCardId(creditCards[0]?.id || '');
      setDeferToNextMonth(false);
      setCardNumber(creditCards[0]?.cardNumber || dictionaries.cards[0] || '5364236400033394');
      setCausale('');
      setRicorrente(false);
      setRecurrenceCount(1);
      setRecurrenceFrequency('monthly');
    }
  }, [isOpen, initialRecord, defaultIsCreditCard, defaultValidato, today, dictionaries.cards]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount.replace(',', '.'));
    if (!numAmt || numAmt <= 0) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        type,
        amount: numAmt,
        validato,
        data,
        isExtraordinary,
        categoriaPrincipale,
        sottoCategoria,
        unico,
        noteSpesa,
        mandanteRicevente,
        note,
        ricorrente: ricorrente || recurrenceCount > 1,
        recurrenceCount: isEdit ? 1 : recurrenceCount,
        recurrenceFrequency,
      };
      if (isCC) {
        const selectedCard = creditCards.find(c => c.id === creditCardId);
        payload.creditCardId = creditCardId;
        payload.deferToNextMonth = deferToNextMonth;
        payload.cardNumber = selectedCard?.cardNumber || cardNumber;
        payload.causale = causale || noteSpesa || mandanteRicevente || note;
      } else {
        payload.bankAccountId = bankAccountId;
        payload.isInternalTransfer = isInternalTransfer;
        payload.targetBankAccountId = isInternalTransfer && !targetInvestmentId ? targetBankAccountId : '';
        payload.targetInvestmentId = isInternalTransfer ? targetInvestmentId : '';
      }
      await onSave(payload, isEdit, isCC, initialRecord?.id);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Errore durante il salvataggio.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            {isCC ? (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                <CreditCard className="h-5 w-5" />
              </div>
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <Wallet className="h-5 w-5" />
              </div>
            )}
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                {readOnly ? (
                  <>
                    <Eye className="h-4 w-4 text-slate-500" />
                    Dettaglio Movimento
                  </>
                ) : isEdit ? (
                  'Modifica Movimento'
                ) : isCC ? (
                  'Nuovo Movimento Carta di Credito'
                ) : (
                  'Nuovo Movimento Conto'
                )}
                {isLockedRecord && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                    <Lock className="h-3 w-3" /> Sola Lettura
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500">
                {isCC
                  ? 'Le spese su Carta di Credito vengono addebitate nel ciclo del mese successivo (M+1).'
                  : 'Registra una voce consuntiva (SI) o una previsione di budget (NO).'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {readOnly && !isLockedRecord && isEdit && (
              <button
                type="button"
                onClick={() => setReadOnly(false)}
                title="Abilita Modifica"
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Modifica
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <fieldset disabled={readOnly} className="space-y-5 disabled:opacity-90">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {!isEdit && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setIsCC(false)}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                  !isCC ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" />
                Movimento Conto
              </button>
              <button
                type="button"
                onClick={() => setIsCC(true)}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                  isCC ? 'bg-white text-violet-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                Carta di Credito (Separata)
              </button>
            </div>
          )}

          {/* Type & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Direzione</label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setType('USCITA')}
                  className={`py-2 rounded-lg text-sm font-semibold transition ${
                    type === 'USCITA' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  − Uscita / Spesa
                </button>
                <button
                  type="button"
                  onClick={() => setType('ENTRATA')}
                  className={`py-2 rounded-lg text-sm font-semibold transition ${
                    type === 'ENTRATA' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  + Entrata
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Stato Movimento</label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setValidato('SI')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold transition ${
                    validato === 'SI' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Contabilizzato
                </button>
                <button
                  type="button"
                  onClick={() => setValidato('NO')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold transition ${
                    validato === 'NO' ? 'bg-white text-amber-600 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  Previsto
                </button>
              </div>
            </div>
          </div>

          {/* Amount + Single Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Importo (€) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold tabular-nums focus:border-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                <Calendar className="inline h-3.5 w-3.5 mr-1 -mt-0.5 text-slate-400" />
                Data *
              </label>
              <input
                type="date"
                required
                value={data}
                onChange={e => setData(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 outline-none"
              />
            </div>

            {isCC ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Carta di Credito *</label>
                <select
                  value={creditCardId}
                  onChange={e => setCreditCardId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-violet-500 outline-none"
                >
                  {creditCards.map(cc => (
                    <option key={cc.id} value={cc.id}>
                      {cc.name} (*{cc.cardNumber.slice(-4)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Conto Corrente *</label>
                <select
                  value={bankAccountId}
                  onChange={e => setBankAccountId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 outline-none"
                >
                  {bankAccounts.map(ba => (
                    <option key={ba.id} value={ba.id}>
                      {ba.bankName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {isCC ? (
            <label className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/60 px-3.5 py-2.5 text-xs font-medium text-violet-900 cursor-pointer">
              <input
                type="checkbox"
                checked={deferToNextMonth}
                onChange={e => setDeferToNextMonth(e.target.checked)}
                className="h-4 w-4 rounded border-violet-300 text-violet-600"
              />
              Sposta addebito al mese ulteriore successivo (M+2 invece di M+1)
            </label>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isInternalTransfer}
                    onChange={e => {
                      setIsInternalTransfer(e.target.checked);
                      if (e.target.checked && !targetBankAccountId) {
                        const other = bankAccounts.find(b => b.id !== bankAccountId);
                        if (other) setTargetBankAccountId(other.id);
                      }
                    }}
                    className="h-4 w-4 rounded border-indigo-300 text-indigo-600"
                  />
                  Movimento verso altro CC / Investimento Risparmio
                </label>

                {isInternalTransfer && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-indigo-800 mb-1">
                        Conto Corrente di Destinazione
                      </label>
                      <select
                        required={isInternalTransfer && !targetInvestmentId}
                        value={targetBankAccountId}
                        onChange={e => {
                          setTargetBankAccountId(e.target.value);
                          if (e.target.value) setTargetInvestmentId('');
                        }}
                        className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-medium outline-none"
                      >
                        <option value="">-- Nessun CC (o scegli sotto) --</option>
                        {bankAccounts
                          .filter(b => b.id !== bankAccountId)
                          .map(ba => (
                            <option key={ba.id} value={ba.id}>
                              {ba.bankName}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-emerald-800 mb-1">
                        Investimento / Risparmio di Destinazione
                      </label>
                      <select
                        required={isInternalTransfer && !targetBankAccountId}
                        value={targetInvestmentId}
                        onChange={e => {
                          const invId = e.target.value;
                          setTargetInvestmentId(invId);
                          if (invId) {
                            setTargetBankAccountId('');
                            const inv = investments.find(i => i.id === invId);
                            if (inv?.bankAccountId) setBankAccountId(inv.bankAccountId);
                            if (categories.some(c => c.name === 'Risparmio & Investimenti')) {
                              setCategoriaPrincipale('Risparmio & Investimenti');
                            }
                          }
                        }}
                        className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-medium outline-none"
                      >
                        <option value="">-- Nessun Investimento / Risparmio --</option>
                        {investments.map(inv => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} ({inv.type})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isExtraordinary}
                  onChange={e => setIsExtraordinary(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-amber-600"
                />
                Movimento Straordinario (es. ristrutturazione, acquisti una tantum)
              </label>
            </div>
          )}

          {/* Categorization Cascading Dropdowns + UNICO */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Categoria Principale</label>
              <select
                value={categoriaPrincipale}
                onChange={e => {
                  setCategoriaPrincipale(e.target.value);
                  setSottoCategoria('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 outline-none"
              >
                <option value="">-- Seleziona --</option>
                {categories.map(c => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Sotto-Categoria</label>
              <select
                value={sottoCategoria}
                onChange={e => setSottoCategoria(e.target.value)}
                disabled={!categoriaPrincipale}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 outline-none disabled:bg-slate-100"
              >
                <option value="">-- Seleziona --</option>
                {(categories.find(c => c.name === categoriaPrincipale)?.subcategories || []).map(sub => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tag</label>
              <input
                list="unico-options"
                value={unico}
                onChange={e => setUnico(e.target.value)}
                placeholder="Es. Ristrutturazione, Vacanza, 730..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 outline-none"
              />
              <datalist id="unico-options">
                {dictionaries.unicos.map(u => <option key={u} value={u} />)}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Mandante / Ricevente (Controparte)</label>
            <input
              list="mandante-options"
              value={mandanteRicevente}
              onChange={e => setMandanteRicevente(e.target.value)}
              placeholder="Es. ESSELUNGA, VOLKSWAGEN, ENEL..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 outline-none"
            />
            <datalist id="mandante-options">
              {dictionaries.mandanti.slice(0, 80).map(m => <option key={m} value={m} />)}
            </datalist>
          </div>

          {isCC && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Causale Carta</label>
              <input
                type="text"
                value={causale}
                onChange={e => setCausale(e.target.value)}
                placeholder="Es. Esselunga spa, Iliad italia..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Note</label>
            <textarea
              rows={2}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Dettagli aggiuntivi..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 outline-none resize-none"
            />
          </div>

          {!isEdit && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Repeat className="h-4 w-4 text-indigo-600" />
                  Generazione Ricorrente (Budget / Forecast multi-mese)
                </div>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ricorrente}
                    onChange={e => setRicorrente(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Segna come Ricorrente
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Ripeti per N volte</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={recurrenceCount}
                    onChange={e => setRecurrenceCount(Math.max(1, Number(e.target.value)))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Frequenza</label>
                  <select
                    value={recurrenceFrequency}
                    onChange={e => setRecurrenceFrequency(e.target.value as 'monthly' | 'quarterly' | 'yearly')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="monthly">Mensile</option>
                    <option value="quarterly">Trimestrale</option>
                    <option value="yearly">Annuale</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          </fieldset>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {readOnly ? 'Chiudi' : 'Annulla'}
            </button>
            {!readOnly && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Salvataggio...' : isEdit ? 'Salva Modifiche' : recurrenceCount > 1 ? `Crea ${recurrenceCount} Voci` : 'Salva Voce'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
