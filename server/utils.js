import XLSX from 'xlsx';

export function decodeHtmlEntities(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function parseAnyDate(val) {
  if (val === null || val === undefined || val === '') return null;

  if (typeof val === 'number' && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  if (val instanceof Date && !isNaN(val.getTime())) {
    const adjusted = new Date(val.getTime() + 12 * 3600 * 1000);
    return `${adjusted.getUTCFullYear()}-${pad2(adjusted.getUTCMonth() + 1)}-${pad2(adjusted.getUTCDate())}`;
  }

  const s = String(val).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    return `${m[3]}-${pad2(Number(m[2]))}-${pad2(Number(m[1]))}`;
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (m) {
    const yr = Number(m[3]) >= 70 ? `19${m[3]}` : `20${m[3]}`;
    return `${yr}-${pad2(Number(m[2]))}-${pad2(Number(m[1]))}`;
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    return `${m[1]}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`;
  }

  return null;
}

export function parseNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
  let s = String(val).replace(/[€\s]/g, '').trim();
  if (!s || s === '-') return 0;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',') && !s.includes('.')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function normalizeValidato(val) {
  const s = String(val || '').trim().toUpperCase();
  if (s === 'NO' || s === 'N' || s === 'FALSE' || s === 'FORECAST') return 'NO';
  return 'SI';
}

export function normalizeCategoria(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (s.toUpperCase() === 'SATISPAY PAOLO') return 'SATISPAY Paolo';
  return s;
}

export function normalizeUnico(val) {
  if (val === null || val === undefined || val === '') return '';
  const s = String(val).trim();
  if (s.toUpperCase() === 'PEDAGGI') return 'PEDAGGI';
  return s;
}

export function resolveCategoryFromLegacy(rawOrigine, rawCategoria) {
  const cat = normalizeCategoria(rawCategoria);
  if (cat) return cat;

  const orig = String(rawOrigine || '').trim();
  const low = orig.toLowerCase();
  if (low === 'trasferta lambo') return 'LAMBO';
  if (low === 'bgt') return 'BGT BOX2';
  if (low === 'satispay') return 'SATISPAY Paolo';
  if (low === 'accantonamento') return 'DEPOSITO';
  if (low === 'carta di credito') return 'CARTA DI CREDITO';
  return '';
}

/**
 * Computes single-date calendar parts (months 1-12 only, no M13) and (for credit cards) M+1/M+2 billing cycle.
 */
export function computeDatePeriod(dateIso, { isCreditCard = false, deferToNextMonth = false } = {}) {
  if (!dateIso) {
    return { month: 1, year: 2026, bgtMonth: 1, bgtYear: 2026 };
  }
  const [y, m] = dateIso.split('-').map(Number);
  if (isCreditCard) {
    const offset = deferToNextMonth ? 2 : 1;
    const totalMonths = m - 1 + offset;
    const nextYear = y + Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    return { month: m, year: y, bgtMonth: nextMonth, bgtYear: nextYear };
  }
  return { month: m, year: y, bgtMonth: m, bgtYear: y };
}

export const OPTIMIZED_CATEGORIES = [
  { name: 'Entrate', group: 'Entrate', typeHint: 'ENTRATA', subcategories: ['Stipendio', 'Assegno / Sussidi', 'Interessi & Rendite', 'Rimborsi & Accrediti'] },
  { name: 'Abitazione & Utenze', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Mutuo / Affitto', 'Condominio', 'Energia Elettrica', 'Gas', 'Internet & Telefonia', 'Tasse Casa / Rifiuti', 'Manutenzione & Arredo', 'Prestiti'] },
  { name: 'Alimentari & Casa', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Supermercato', 'Casalinghi & Igiene', 'Elettrodomestici'] },
  { name: 'Famiglia & Persone', group: 'Satispay', typeHint: 'USCITA', subcategories: ['Spese Personali', 'Famiglia & Figli', 'Pagamenti Digitali', 'Telefonia Mobile'] },
  { name: 'Trasporti & Auto', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Carburante', 'Assicurazione & Bollo', 'Manutenzione Auto', 'Trasporti Pubblici & Pedaggi'] },
  { name: 'Ristorazione & Tempo Libero', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Ristoranti & Bar', 'Vacanze & Viaggi', 'Sport & Hobby'] },
  { name: 'Salute & Cura', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Farmacia & Medicinali', 'Visite Mediche & Dentista'] },
  { name: 'Istruzione & Lavoro', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Istruzione & Formazione', 'Trasferte & Spese Lavoro'] },
  { name: 'Animali (Pet)', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Cibo & Accessori', 'Veterinario'] },
  { name: 'Donazioni & Sociale', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Donazioni', 'Associazioni & Beneficenza'] },
  { name: 'Risparmio & Investimenti', group: 'Accantonamento', typeHint: 'USCITA', subcategories: ['Fondi & ETF', 'Piano di Accumulo (PAC)', 'Conto Deposito', 'Salvadanaio'] },
  { name: 'Gestione Bancaria', group: 'Ordinario', typeHint: 'USCITA', subcategories: ['Imposta di Bollo', 'Commissioni Bancarie', 'Addebiti Carta di Credito'] },
];

export function mapLegacyToOptimized(oldCat, oldNoteSpesa = '') {
  const up = String(oldCat || '').toUpperCase().trim();
  const sub = String(oldNoteSpesa || '').toUpperCase().trim();

  if (up === 'STIPENDIO') return { categoriaPrincipale: 'Entrate', sottoCategoria: 'Stipendio' };
  if (up === 'ASSEGNO UNICO') return { categoriaPrincipale: 'Entrate', sottoCategoria: 'Assegno Unico' };
  if (up === 'INTERESSI MATURATI') return { categoriaPrincipale: 'Entrate', sottoCategoria: 'Interessi / Remunerazioni' };
  if (up === 'ACCREDITO') return { categoriaPrincipale: 'Entrate', sottoCategoria: 'Rimborsi / Accrediti' };

  if (up === 'CONDOMINIO') return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Condominio' };
  if (up === 'BOX' || up === 'BGT BOX2' || up === 'IMU BOX 2') return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Manutenzione / Box' };
  if (up === 'CASA') {
    if (sub.includes('ALIMENTARI')) return { categoriaPrincipale: 'Alimentari & Casa', sottoCategoria: 'Supermercato' };
    if (sub.includes('CASALINGHI') || sub.includes('ELETTRODOMESTICI')) return { categoriaPrincipale: 'Alimentari & Casa', sottoCategoria: 'Casalinghi' };
    if (sub.includes('MUTUO')) return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Mutuo' };
    if (sub.includes('LUCE')) return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Luce' };
    if (sub.includes('GAS')) return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Gas' };
    if (sub.includes('TELEFONIA') || sub.includes('ADSL')) return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Fibra / ADSL' };
    if (sub.includes('TARI')) return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'TARI' };
    return { categoriaPrincipale: 'Abitazione & Utenze', sottoCategoria: 'Manutenzione / Box' };
  }

  if (up === 'SPESE PAOLO') return { categoriaPrincipale: 'Famiglia & Persone', sottoCategoria: 'Spese Paolo' };
  if (up === 'SPESE MARIA R') return { categoriaPrincipale: 'Famiglia & Persone', sottoCategoria: 'Spese Maria R.' };
  if (up === 'SPESE MARCO') return { categoriaPrincipale: 'Famiglia & Persone', sottoCategoria: 'Spese Marco' };
  if (up === 'SPESE DAVIDE') return { categoriaPrincipale: 'Famiglia & Persone', sottoCategoria: 'Spese Davide' };
  if (up === 'SATISPAY PAOLO' || up === 'SATISPAY MARIA R') return { categoriaPrincipale: 'Famiglia & Persone', sottoCategoria: 'Satispay' };

  if (up === 'AUTO') return { categoriaPrincipale: 'Trasporti & Auto', sottoCategoria: 'Manutenzione Auto' };
  if (up === 'TRASPORTI') return { categoriaPrincipale: 'Trasporti & Auto', sottoCategoria: 'Trasporti Pubblici / Pedaggi' };
  if (up === 'RISTORANTI') return { categoriaPrincipale: 'Ristorazione & Tempo Libero', sottoCategoria: 'Ristoranti / Bar' };
  if (up === 'VACANZE') return { categoriaPrincipale: 'Ristorazione & Tempo Libero', sottoCategoria: 'Vacanze & Viaggi' };
  if (up === 'MEDICINALI') return { categoriaPrincipale: 'Salute & Cura', sottoCategoria: 'Farmacia / Medicinali' };
  if (up === 'ISTRUZIONE') return { categoriaPrincipale: 'Istruzione & Lavoro', sottoCategoria: 'Istruzione' };
  if (up === 'LAMBO') return { categoriaPrincipale: 'Istruzione & Lavoro', sottoCategoria: 'Lambo / Trasferte' };
  if (up === 'PET') return { categoriaPrincipale: 'Animali (Pet)', sottoCategoria: 'Cibo & Accessori' };
  if (up === 'CHIESA') return { categoriaPrincipale: 'Donazioni & Sociale', sottoCategoria: 'Chiesa / Decima' };
  if (up === 'COMPASSION') return { categoriaPrincipale: 'Donazioni & Sociale', sottoCategoria: 'Compassion / Associazioni' };

  if (up === 'FONDO MFS MERIDIAN') return { categoriaPrincipale: 'Risparmio & Investimenti', sottoCategoria: 'Fondo MFS Meridian' };
  if (up === 'FONDO BLACKROCK') return { categoriaPrincipale: 'Risparmio & Investimenti', sottoCategoria: 'Fondo BlackRock' };
  if (up === 'CC SCALABLE') return { categoriaPrincipale: 'Risparmio & Investimenti', sottoCategoria: 'Scalable Capital' };
  if (up === 'SATISPAY REMUNERATO') return { categoriaPrincipale: 'Risparmio & Investimenti', sottoCategoria: 'Satispay Remunerato' };
  if (up === 'DEPOSITO' || up === 'SALVADANAIO') return { categoriaPrincipale: 'Risparmio & Investimenti', sottoCategoria: 'Deposito / Salvadanaio' };

  if (up === 'GESTIONE CONTO') return { categoriaPrincipale: 'Gestione Bancaria', sottoCategoria: 'Imposta di Bollo' };
  if (up === 'CARTA DI CREDITO') return { categoriaPrincipale: 'Gestione Bancaria', sottoCategoria: 'Addebiti Carta di Credito' };

  return { categoriaPrincipale: oldCat || '', sottoCategoria: '' };
}

export function shiftDateYear(isoDate, targetYear) {
  if (!isoDate) return `${targetYear}-01-01`;
  const [, m, d] = isoDate.split('-').map(Number);
  const maxDay = new Date(Date.UTC(targetYear, m, 0, 12, 0, 0)).getUTCDate();
  const safeDay = Math.min(d || 1, maxDay);
  return `${targetYear}-${pad2(m)}-${pad2(safeDay)}`;
}

export function mergeNotes(noteSpesa, note1, note) {
  const parts = [];
  const seen = new Set();
  for (const raw of [noteSpesa, note1, note]) {
    if (!raw) continue;
    const clean = decodeHtmlEntities(String(raw)).trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      parts.push(clean);
    }
  }
  return parts.join(' · ');
}

export function inferCategoryGroup(name) {
  const up = String(name || '').toUpperCase();
  if (['FONDO MFS MERIDIAN', 'FONDO BLACKROCK', 'CC SCALABLE', 'SATISPAY REMUNERATO', 'DEPOSITO'].includes(up)) {
    return 'Accantonamento';
  }
  if (up.startsWith('SATISPAY')) return 'Satispay';
  if (['STIPENDIO', 'ASSEGNO UNICO', 'INTERESSI MATURATI', 'ACCREDITO'].includes(up)) return 'Entrate';
  if (['BGT BOX2', 'BOX', 'IMU BOX 2'].includes(up)) return 'BGT / Straordinario';
  if (up === 'CARTA DI CREDITO') return 'Carta di Credito';
  return 'Ordinario';
}

export function inferCategoryTypeHint(name) {
  const up = String(name || '').toUpperCase();
  if (['STIPENDIO', 'ASSEGNO UNICO', 'INTERESSI MATURATI', 'ACCREDITO'].includes(up)) return 'ENTRATA';
  return 'USCITA';
}

const CLASSIFICATION_RULES = [
  {
    match: /ricevuta mese precedente|ricevuta precedente/i,
    categoria: 'CARTA DI CREDITO',
    subCategoria: 'Regolamento Mese Precedente',
    mandante: 'BBVA',
    isSettlement: true,
    isCardSettlement: true,
  },
  {
    match: /addebito mensile della carta/i,
    categoria: 'CARTA DI CREDITO',
    subCategoria: 'Addebito Mensile Carta di Credito',
    mandante: 'BBVA',
    isCardSettlement: true,
  },
  {
    match: /arrotondamento acquisti/i,
    categoria: 'SALVADANAIO',
    subCategoria: 'Arrotondamento',
    mandante: 'BBVA',
  },
  {
    match: /accredito dello stipendio|volkswagen/i,
    categoria: 'STIPENDIO',
    unico: 'STIPENDIO',
    subCategoria: 'STIPENDIO',
    mandante: 'VOLKSWAGEN',
  },
  {
    match: /assegno unico/i,
    categoria: 'ASSEGNO UNICO',
    unico: 'ASSEGNO UNICO',
    subCategoria: 'ASSEGNO UNICO',
    mandante: 'INPS',
  },
  {
    match: /liquidazione interessi|interessi sul saldo/i,
    categoria: 'INTERESSI MATURATI',
    unico: 'Remunerazione BBVA',
    subCategoria: 'Remunerazione Conto BBVA',
    mandante: 'BBVA',
  },
  {
    match: /imposta di bollo/i,
    categoria: 'GESTIONE CONTO',
    subCategoria: 'IMPOSTA DI BOLLO',
    mandante: 'BBVA',
  },
  {
    match: /rata mutuo/i,
    categoria: 'CASA',
    unico: 'MUTUO',
    subCategoria: 'MUTUO',
    mandante: 'BBVA',
    ricorrente: true,
  },
  {
    match: /rata prestito/i,
    categoria: 'CASA',
    unico: 'RISTR.CASA 2026',
    subCategoria: 'Rata Prestito',
    mandante: 'BBVA',
    ricorrente: true,
  },
  {
    match: /satispay/i,
    categoria: 'SATISPAY Paolo',
    unico: 'SATISPAY PAOLO',
    subCategoria: 'Satispay',
    mandante: 'SATISPAY',
  },
  {
    match: /enel energia/i,
    test: (text, amt) => {
      const a = Math.abs(amt);
      if (Math.abs(a - 17.9) < 0.05) {
        return { categoria: 'CASA', unico: 'ADSL', subCategoria: 'TELEFONIA / FIBRA', mandante: 'ENEL', ricorrente: true };
      }
      return { categoria: 'CASA', unico: 'LUCE', subCategoria: 'LUCE / GAS', mandante: 'ENEL', ricorrente: true };
    },
  },
  {
    match: /unipol/i,
    categoria: 'AUTO',
    subCategoria: 'ASSICURAZIONE / UNIPOLTECH',
    mandante: 'UNIPOL',
  },
  {
    match: /findomestic/i,
    categoria: 'SPESE Paolo',
    unico: 'RATA S24 ULTRA',
    subCategoria: 'RATA S24 ULTRA',
    mandante: 'FINDOMESTIC',
    ricorrente: true,
  },
  {
    match: /mfs meridi/i,
    categoria: 'FONDO MFS MERIDIAN',
    unico: 'FONDO MFS MERIDIAN',
    subCategoria: 'FONDI',
    mandante: 'MFS MERIDIAN',
    ricorrente: true,
  },
  {
    match: /scalable capital/i,
    categoria: 'CC SCALABLE',
    unico: 'CC SCALABLE',
    subCategoria: 'FONDI',
    mandante: 'SCALABLE CAPITAL',
    ricorrente: true,
  },
  {
    match: /blackrock/i,
    categoria: 'FONDO BLACKROCK',
    unico: 'FONDO BLACKROCK',
    subCategoria: 'FONDI',
    mandante: 'BLACKROCK',
  },
  {
    match: /scalia.*condominio|condominio.*scalia/i,
    categoria: 'CONDOMINIO',
    unico: 'CONDOMINIO Via d. Croce 9',
    subCategoria: 'CONDOMINIO',
    mandante: 'SCALIA',
    ricorrente: true,
  },
  {
    match: /offerta liberale/i,
    categoria: 'CHIESA',
    unico: 'DECIMA',
    subCategoria: 'DECIMA',
    mandante: 'CHIESA',
    ricorrente: true,
  },
  {
    match: /compassion/i,
    categoria: 'COMPASSION',
    unico: 'COMPASSION',
    subCategoria: 'COMPASSION',
    mandante: 'COMPASSION',
    ricorrente: true,
  },
  {
    match: /iliad/i,
    test: (text, amt) => {
      const a = Math.abs(amt);
      if (Math.abs(a - 11.99) < 0.05) return { categoria: 'CASA', unico: 'SIM PAOLO', subCategoria: 'TELEFONIA', mandante: 'ILIAD', ricorrente: true };
      if (Math.abs(a - 7.99) < 0.05) return { categoria: 'CASA', unico: 'SIM MR', subCategoria: 'TELEFONIA', mandante: 'ILIAD', ricorrente: true };
      return { categoria: 'SPESE Paolo', unico: 'SIM', subCategoria: 'TELEFONIA', mandante: 'ILIAD', ricorrente: true };
    },
  },
  {
    match: /esselunga|lidl|conad|carrefour|carerefour|eurospin|mercato'|il gigante|nova coop|beinasco s\.r\.l|latteria due madonne|4 madonne|aldi|pescheria|macelleria/i,
    categoria: 'CASA',
    subCategoria: 'ALIMENTARI',
  },
  {
    match: /action|tigota|leroy merlin|lm torino|ikea|bricoman|acqua e sapone|casa one/i,
    categoria: 'CASA',
    subCategoria: 'CASALINGHI',
  },
  {
    match: /farmacia|wikenfarma/i,
    categoria: 'MEDICINALI',
    subCategoria: 'FARMACIA',
  },
  {
    match: /arcaplanet|agrifarma/i,
    categoria: 'PET',
    unico: 'PET',
    subCategoria: 'PET',
  },
  {
    match: /eataly|mc donald|burger king|osteria|pizza|bar |ke gusto|atlantic|la casa di toto/i,
    categoria: 'RISTORANTI',
    subCategoria: 'RISTORANTE',
  },
  {
    match: /norauto|laser car wash|stazione di servizio|autol|ads san martino/i,
    categoria: 'AUTO',
    subCategoria: 'AUTO / CARBURANTE',
  },
  {
    match: /gtt|biglietto metro|tper|mooney/i,
    categoria: 'TRASPORTI',
    subCategoria: 'TRASPORTI',
  },
  {
    match: /rit\. contanti|sport\. aut\./i,
    categoria: 'SALVADANAIO',
    unico: 'BANCOMAT',
    subCategoria: 'PRELIEVO',
    mandante: 'BANCOMAT',
  },
  {
    match: /fineco personale.*ristrutturazione|ristrutturazione casa/i,
    categoria: 'CASA',
    unico: 'RISTR.CASA 2026',
    subCategoria: 'Giroconto Ristrutturazione',
    mandante: 'FINECO',
  },
  {
    match: /cc condiviso.*spese casa/i,
    categoria: 'CASA',
    unico: 'REVOLUT &',
    subCategoria: 'SPESE COMUNI',
    mandante: 'CC CONDIVISO',
  },
  {
    match: /lamborghini/i,
    categoria: 'LAMBO',
    unico: 'TRASFERTA LAMBO',
    subCategoria: 'RIMBORSO / SPESE LAMBO',
    mandante: 'LAMBORGHINI',
  },
  {
    match: /amazon/i,
    categoria: 'SPESE Paolo',
    subCategoria: 'AMAZON',
    mandante: 'AMAZON',
  },
];

export function suggestClassification(text, amount, historicalIndex = [], customRules = []) {
  const cleanText = decodeHtmlEntities(String(text || ''));
  const lowText = cleanText.toLowerCase();

  for (const cr of customRules || []) {
    if (cr.keyword && lowText.includes(cr.keyword.toLowerCase())) {
      return {
        categoriaPrincipale: cr.categoriaPrincipale || '',
        sottoCategoria: cr.sottoCategoria || '',
        unico: cr.unico || '',
        noteSpesa: cr.sottoCategoria || '',
        mandanteRicevente: cr.keyword,
        ricorrente: false,
        isSettlement: false,
        isCardSettlement: false,
        confidence: 'high',
      };
    }
  }

  for (const rule of CLASSIFICATION_RULES) {
    if (rule.match.test(cleanText)) {
      const res = typeof rule.test === 'function' ? rule.test(cleanText, amount) : rule;
      return {
        categoriaPrincipale: res.categoria || '',
        unico: res.unico || '',
        noteSpesa: res.subCategoria || '',
        mandanteRicevente: res.mandante || '',
        ricorrente: Boolean(res.ricorrente),
        isSettlement: Boolean(res.isSettlement),
        isCardSettlement: Boolean(res.isCardSettlement),
        confidence: 'high',
      };
    }
  }

  const low = cleanText.toLowerCase();
  for (const hist of historicalIndex) {
    if (hist.keyword && low.includes(hist.keyword)) {
      return {
        categoriaPrincipale: hist.categoriaPrincipale || '',
        unico: hist.unico || '',
        noteSpesa: hist.noteSpesa || '',
        mandanteRicevente: hist.mandanteRicevente || '',
        ricorrente: false,
        isSettlement: false,
        isCardSettlement: false,
        confidence: 'medium',
      };
    }
  }

  return {
    categoriaPrincipale: '',
    unico: '',
    noteSpesa: '',
    mandanteRicevente: '',
    ricorrente: false,
    isSettlement: false,
    isCardSettlement: false,
    confidence: 'low',
  };
}

export function buildHistoricalIndex(transactions, creditCardMovements) {
  const map = new Map();
  for (const item of [...transactions, ...creditCardMovements]) {
    const merchant = (item.mandanteRicevente || '').trim();
    if (merchant.length >= 4 && item.categoriaPrincipale) {
      const kw = merchant.toLowerCase();
      if (!map.has(kw)) {
        map.set(kw, {
          keyword: kw,
          categoriaPrincipale: item.categoriaPrincipale,
          unico: item.unico || '',
          noteSpesa: item.noteSpesa || '',
          mandanteRicevente: merchant,
        });
      }
    }
  }
  return Array.from(map.values());
}

export function daysDiff(isoA, isoB) {
  if (!isoA || !isoB) return 9999;
  const a = new Date(`${isoA}T12:00:00Z`).getTime();
  const b = new Date(`${isoB}T12:00:00Z`).getTime();
  return Math.abs(a - b) / (1000 * 3600 * 24);
}
