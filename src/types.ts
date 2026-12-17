export type TransactionType = 'ENTRATA' | 'USCITA';
export type ValidatoStatus = 'SI' | 'NO';

export interface TransactionRecord {
  id: string;
  type: TransactionType;
  entrate: number;
  uscite: number;
  validato: ValidatoStatus;
  data: string; // YYYY-MM-DD
  isBgtAnnual?: boolean;
  regMonth: number;
  regYear: number;
  bgtMonth: number; // 1..12 or 13 for BGT
  bgtYear: number;
  categoriaPrincipale: string;
  sottoCategoria?: string;
  isExtraordinary?: boolean;
  unico: string;
  noteSpesa: string;
  mandanteRicevente: string;
  ricorrente: boolean;
  note: string;
  sourceFile?: string;
  isCardSettlement?: boolean;
  bankAccountId?: string;
  isVirtualCardCharge?: boolean;
  isInternalTransfer?: boolean;
  targetBankAccountId?: string;
  targetInvestmentId?: string;
  linkedTransferId?: string;
  isMirrorTransfer?: boolean;
  disponibile?: number | null;
  planId?: string;
  paymentMethod?: 'BANK' | 'CREDIT_CARD' | 'CASH';
  createdAt?: string;
}

export interface CreditCardMovement extends TransactionRecord {
  creditCardId?: string;
  deferToNextMonth?: boolean;
  cardNumber: string;
  causale: string;
  isSettlement?: boolean;
  settlementAmount?: number;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  iban: string;
  notes: string;
  initialBalance?: number;
}

export interface CreditCardConfig {
  id: string;
  name: string;
  holderName: string;
  cardNumber: string;
  billingDay: number;
  bankAccountId: string;
}

export type InvestmentType = 'PAC' | 'ETF / Azioni' | 'Conto Deposito' | 'Fondo Pensione' | 'Obbligazioni' | 'Altro Risparmio';

export interface InvestmentAccount {
  id: string;
  name: string;
  type: InvestmentType;
  isin?: string;
  holderName: string;
  bankAccountId: string;
  monthlyContribution?: number;
  billingDay?: number;
  initialBalance?: number;
  notes?: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  scope: 'ALL' | 'BANK' | 'CREDIT_CARD';
  typeHint: 'USCITA' | 'ENTRATA' | 'BOTH';
  subcategories?: string[];
  monthlyBudget?: number;
}

export interface AutoRule {
  id: string;
  keyword: string;
  categoriaPrincipale: string;
  sottoCategoria?: string;
  unico?: string;
}

export interface AccountingYear {
  year: number;
  status: 'open' | 'closed';
  closedAt?: string;
  note?: string;
}

export interface FundSummary {
  cc: string;
  fondo: string;
  actual: number;
  fullForecast: number;
  forecastAtDate: number;
  actualBbva: number;
  forecastBbva: number;
  status: string;
}

export interface Dictionaries {
  categories: string[];
  unicos: string[];
  mandanti: string[];
  noteSpesaOptions: string[];
  cards: string[];
  years: number[];
}

export interface ImportHistoryItem {
  id: string;
  filename: string;
  type: string;
  importedAt: string;
  transactionsCount: number;
  creditCardCount: number;
}

export interface ExpensePlan {
  id: string;
  name: string;
  category?: string;
  defaultBankAccountId?: string;
  year?: number;
  notes?: string;
  createdAt?: string;
}

export interface AppSettings {
  currency: 'EUR' | 'USD' | 'GBP' | 'CHF';
  thousandsSeparator: '.' | ',' | ' ' | '';
  language?: 'it' | 'en';
  theme?: 'light' | 'dark';
}

export interface BootstrapPayload {
  transactions: TransactionRecord[];
  creditCardMovements: CreditCardMovement[];
  categories: CategoryItem[];
  accountingYears: AccountingYear[];
  bankAccounts: BankAccount[];
  creditCards: CreditCardConfig[];
  investments?: InvestmentAccount[];
  autoRules?: AutoRule[];
  expensePlans?: ExpensePlan[];
  settings?: AppSettings;
  funds: FundSummary[];
  payrollSnapshots: Record<number, Record<number, number>>;
  importHistory: ImportHistoryItem[];
  dictionaries: Dictionaries;
}

export interface ImportPreviewRow extends CreditCardMovement {
  targetLedger: 'transactions' | 'credit_card';
  isDuplicate: boolean;
  duplicateReason: string | null;
  selected: boolean;
  confidence: 'high' | 'medium' | 'low';
}

export interface ImportPreviewResult {
  detectedType: string;
  filename: string;
  totalRows: number;
  duplicateCount: number;
  newCount: number;
  rows: ImportPreviewRow[];
}

export type TabId =
  | 'overview'
  | 'transactions'
  | 'credit-card'
  | 'investments'
  | 'spending-curve'
  | 'free-check'
  | 'forecast'
  | 'plans'
  | 'years'
  | 'categories'
  | 'settings'
  | 'import'
  | 'about';
