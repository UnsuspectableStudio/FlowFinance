import React, { createContext, useContext } from 'react';
import type { AppLanguage } from './i18n';

const CATEGORY_EN_MAP: Record<string, string> = {
  'Da Categorizzare': 'Uncategorized',
  'Casa': 'Home',
  'Affitto': 'Rent',
  'Mutuo': 'Mortgage',
  'Bollette': 'Bills',
  'Luce': 'Electricity',
  'Gas': 'Gas',
  'Acqua': 'Water',
  'Internet': 'Internet',
  'Alimentari': 'Groceries',
  'Supermercato': 'Supermarket',
  'Ristoranti': 'Restaurants',
  'Bar': 'Cafe / Bar',
  'Trasporti': 'Transport',
  'Carburante': 'Fuel',
  'Trasporto Pubblico': 'Public Transit',
  'Assicurazione': 'Insurance',
  'Manutenzione': 'Maintenance',
  'Salute': 'Health',
  'Farmacia': 'Pharmacy',
  'Visite Mediche': 'Medical Visits',
  'Tempo Libero': 'Leisure',
  'Viaggi': 'Travel',
  'Abbonamenti': 'Subscriptions',
  'Shopping': 'Shopping',
  'Abbigliamento': 'Clothing',
  'Tecnologia': 'Technology',
  'Stipendio': 'Salary',
  'Bonus': 'Bonus',
  'Rimborsi': 'Refunds',
  'Investimenti': 'Investments',
  'Risparmio': 'Savings',
  'Tasse': 'Taxes',
  'Commissioni Bancarie': 'Bank Fees',
  'Giroconto': 'Internal Transfer',
  'Altro': 'Other',
};

interface LanguageContextValue {
  lang: AppLanguage;
  tr: (it: string, en: string) => string;
  tc: (name: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'it',
  tr: (it) => it,
  tc: (name) => name,
});

export const LanguageProvider: React.FC<{ lang: AppLanguage; children: React.ReactNode }> = ({ lang, children }) => {
  const tr = (it: string, en: string) => (lang === 'en' ? en : it);
  const tc = (name: string) => {
    if (lang !== 'en' || !name) return name;
    return CATEGORY_EN_MAP[name] || name;
  };
  return <LanguageContext.Provider value={{ lang, tr, tc }}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
