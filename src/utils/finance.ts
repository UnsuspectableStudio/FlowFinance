import type { AppSettings, BankAccount, CategoryItem, CreditCardConfig, CreditCardMovement, TransactionRecord } from '../types';

let _formatSettings: AppSettings = { currency: 'EUR', thousandsSeparator: '.' };

export function setFormatSettings(settings: AppSettings) {
  _formatSettings = settings;
}

export function getCurrencySymbol(currency = _formatSettings.currency): string {
  if (currency === 'USD') return '$';
  if (currency === 'GBP') return '£';
  if (currency === 'CHF') return 'CHF';
  return '€';
}

export const MONTH_NAMES = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

export const MONTH_SHORT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
];

export const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function getMonthName(month: number, lang: 'it' | 'en' = _formatSettings.language === 'en' ? 'en' : 'it'): string {
  const idx = Math.max(0, Math.min(11, month - 1));
  return lang === 'en' ? MONTH_NAMES_EN[idx] : MONTH_NAMES[idx];
}

export function formatEUR(value: number, compact = false): string {
  const num = Number.isFinite(value) ? value : 0;
  const { currency, thousandsSeparator } = _formatSettings;
  const symbol = getCurrencySymbol(currency);

  if (compact && Math.abs(num) >= 10000) {
    return new Intl.NumberFormat('it-IT', {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }

  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  const [intPart, decPart] = abs.toFixed(2).split('.');
  const formattedInt = thousandsSeparator
    ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSeparator)
    : intPart;
  const decSep = thousandsSeparator === ',' ? '.' : ',';
  return `${sign}${formattedInt}${decSep}${decPart} ${symbol}`;
}

export function formatDateIT(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export interface MonthlyBucket {
  month: number; // 1..12
  label: string;
  shortLabel: string;
  entrate: number;
  uscite: number;
  balance: number;
  incremental: number;
  entrateValidated: number;
  usciteValidated: number;
  entrateForecast: number;
  usciteForecast: number;
  incrementalEntrate: number;
  incrementalUscite: number;
  byGroup: Record<string, number>;
  speseExtra: number;
  creditCardSpend: number;
}

export interface AnnualSummary {
  year: number;
  months: MonthlyBucket[];
  bgtEntrate: number;
  bgtUscite: number;
  bgtBalance: number;
  totEntrate: number;
  totUscite: number;
  totBalance: number;
  fullBalance: number;
}

export function computeAnnualSummary(
  transactions: TransactionRecord[],
  creditCardMovements: CreditCardMovement[],
  year: number,
  categories: CategoryItem[] = [],
  options: {
    includeCreditCard?: boolean;
    validatoFilter?: 'ALL' | 'SI' | 'NO';
    excludeCardSettlementInBank?: boolean;
  } = {}
): AnnualSummary {
  const {
    includeCreditCard = true,
    validatoFilter = 'ALL',
    excludeCardSettlementInBank = false,
  } = options;

  const isEn = _formatSettings.language === 'en';
  const months: MonthlyBucket[] = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: isEn ? MONTH_NAMES_EN[idx] : MONTH_NAMES[idx],
    shortLabel: isEn ? MONTH_SHORT_EN[idx] : MONTH_SHORT[idx],
    entrate: 0,
    uscite: 0,
    balance: 0,
    incremental: 0,
    entrateValidated: 0,
    usciteValidated: 0,
    entrateForecast: 0,
    usciteForecast: 0,
    incrementalEntrate: 0,
    incrementalUscite: 0,
    byGroup: {},
    speseExtra: 0,
    creditCardSpend: 0,
  }));

  let bgtEntrate = 0;
  let bgtUscite = 0;

  const bankTagged = transactions
    .filter(t => !(excludeCardSettlementInBank && t.isCardSettlement))
    .map(t => ({ ...t, _isCC: false }));
  const ccTagged = includeCreditCard
    ? creditCardMovements.filter(c => !c.isSettlement).map(c => ({ ...c, _isCC: true }))
    : [];

  for (const r of [...bankTagged, ...ccTagged]) {
    if (Number(r.bgtYear) !== year) continue;
    if (validatoFilter !== 'ALL' && r.validato !== validatoFilter) continue;

    const ent = Number(r.entrate || 0);
    const usc = Number(r.uscite || 0);
    const m = Number(r.bgtMonth);

    if (m === 13) {
      bgtEntrate += ent;
      bgtUscite += usc;
      continue;
    }

    if (m >= 1 && m <= 12) {
      const b = months[m - 1];
      b.entrate += ent;
      b.uscite += usc;
      if (r.validato === 'SI') {
        b.entrateValidated += ent;
        b.usciteValidated += usc;
      } else {
        b.entrateForecast += ent;
        b.usciteForecast += usc;
      }

      if (r._isCC) {
        b.creditCardSpend += usc;
        b.byGroup['Carta di Credito'] = (b.byGroup['Carta di Credito'] || 0) + usc;
      } else {
        const grp = r.categoriaPrincipale === 'Risparmio & Investimenti' ? 'Accantonamento' : 'Ordinario';
        b.byGroup[grp] = (b.byGroup[grp] || 0) + usc;
      }

      if ((r.noteSpesa || '').toLowerCase() === 'spese extra') {
        b.speseExtra += usc;
      }
    }
  }

  let runningBal = 0;
  let runningEnt = 0;
  let runningUsc = 0;
  let totEntrate = 0;
  let totUscite = 0;

  for (const b of months) {
    b.balance = b.entrate - b.uscite;
    runningBal += b.balance;
    runningEnt += b.entrate;
    runningUsc += b.uscite;
    b.incremental = runningBal;
    b.incrementalEntrate = runningEnt;
    b.incrementalUscite = runningUsc;
    totEntrate += b.entrate;
    totUscite += b.uscite;
  }

  const totBalance = totEntrate - totUscite;
  const bgtBalance = bgtEntrate - bgtUscite;

  return {
    year,
    months,
    bgtEntrate,
    bgtUscite,
    bgtBalance,
    totEntrate,
    totUscite,
    totBalance,
    fullBalance: totBalance + bgtBalance,
  };
}

export interface CategoryAggregate {
  categoria: string;
  entrate: number;
  uscite: number;
  net: number;
  count: number;
  subcategories: { name: string; amount: number; count: number }[];
}

export function aggregateByCategory(
  records: TransactionRecord[],
  typeFilter: 'USCITA' | 'ENTRATA' | 'ALL' = 'USCITA'
): CategoryAggregate[] {
  const map = new Map<
    string,
    { entrate: number; uscite: number; count: number; subs: Map<string, { amount: number; count: number }> }
  >();

  for (const r of records) {
    if (typeFilter === 'USCITA' && r.uscite === 0) continue;
    if (typeFilter === 'ENTRATA' && r.entrate === 0) continue;

    const cat = r.categoriaPrincipale || 'Non Categorizzato';
    if (!map.has(cat)) {
      map.set(cat, { entrate: 0, uscite: 0, count: 0, subs: new Map() });
    }
    const entry = map.get(cat)!;
    entry.entrate += Number(r.entrate || 0);
    entry.uscite += Number(r.uscite || 0);
    entry.count += 1;

    const subName = r.noteSpesa || r.unico || r.mandanteRicevente || 'Generico';
    const subAmt = typeFilter === 'ENTRATA' ? Number(r.entrate || 0) : Number(r.uscite || 0);
    const sub = entry.subs.get(subName) || { amount: 0, count: 0 };
    sub.amount += subAmt;
    sub.count += 1;
    entry.subs.set(subName, sub);
  }

  return Array.from(map.entries())
    .map(([categoria, data]) => ({
      categoria,
      entrate: data.entrate,
      uscite: data.uscite,
      net: data.entrate - data.uscite,
      count: data.count,
      subcategories: Array.from(data.subs.entries())
        .map(([name, s]) => ({ name, amount: s.amount, count: s.count }))
        .sort((a, b) => b.amount - a.amount),
    }))
    .sort((a, b) => (typeFilter === 'ENTRATA' ? b.entrate - a.entrate : b.uscite - a.uscite));
}

/**
 * Generates automatic monthly Credit Card debit rows for the Bank Account ledger
 * on each card's configured billingDay, summing all movements of that card
 * whose effective billing month/year (M+1, or M+2 if deferToNextMonth) matches.
 */
export function computeVirtualCardCharges(
  creditCardMovements: CreditCardMovement[],
  creditCards: CreditCardConfig[],
  bankAccounts: BankAccount[]
): TransactionRecord[] {
  const cardMap = new Map<string, CreditCardConfig>();
  for (const cc of creditCards) cardMap.set(cc.id, cc);
  const bankMap = new Map<string, BankAccount>();
  for (const ba of bankAccounts) bankMap.set(ba.id, ba);

  const buckets = new Map<string, { card: CreditCardConfig; year: number; month: number; total: number; count: number; deferredCount: number }>();

  for (const m of creditCardMovements) {
    if (m.isSettlement) continue;
    const card = (m.creditCardId && cardMap.get(m.creditCardId)) || creditCards[0];
    if (!card || !card.bankAccountId) continue;

    const yr = Number(m.bgtYear);
    const mo = Number(m.bgtMonth);
    if (!yr || !mo || mo < 1 || mo > 12) continue;

    const key = `${card.id}_${yr}_${mo}`;
    if (!buckets.has(key)) {
      buckets.set(key, { card, year: yr, month: mo, total: 0, count: 0, deferredCount: 0 });
    }
    const b = buckets.get(key)!;
    b.total += Number(m.uscite || 0) - Number(m.entrate || 0);
    b.count += 1;
    if (m.deferToNextMonth) b.deferredCount += 1;
  }

  const out: TransactionRecord[] = [];
  for (const b of buckets.values()) {
    if (Math.abs(b.total) < 0.01) continue;
    const day = Math.max(1, Math.min(28, Number(b.card.billingDay || 5)));
    const dateIso = `${b.year}-${String(b.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isPositiveRefund = b.total < 0;
    const bankName = bankMap.get(b.card.bankAccountId)?.bankName || '';

    out.push({
      id: `vcard_${b.card.id}_${b.year}_${b.month}`,
      type: isPositiveRefund ? 'ENTRATA' : 'USCITA',
      entrate: isPositiveRefund ? Math.abs(Math.round(b.total * 100) / 100) : 0,
      uscite: isPositiveRefund ? 0 : Math.round(b.total * 100) / 100,
      validato: 'SI',
      data: dateIso,
      isBgtAnnual: false,
      regMonth: b.month,
      regYear: b.year,
      bgtMonth: b.month,
      bgtYear: b.year,
      categoriaPrincipale: 'CARTA DI CREDITO',
      unico: '',
      noteSpesa: `Addebito ${b.card.name}`,
      mandanteRicevente: b.card.name,
      ricorrente: true,
      note: `${b.count} movimenti carta${b.deferredCount > 0 ? ` (${b.deferredCount} posticipati M+2)` : ''} · ${bankName}`,
      bankAccountId: b.card.bankAccountId,
      isVirtualCardCharge: true,
    });
  }
  return out;
}
