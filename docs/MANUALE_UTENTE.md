# Manuale Utente — FlowFinance

**FlowFinance** è un'applicazione desktop locale per la gestione della finanza personale, dei conti correnti, delle carte di credito, degli investimenti/risparmi e del budget. Tutti i dati vengono salvati esclusivamente sul tuo computer in un database SQLite locale (`data/finance.db`), garantendo piena privacy e controllo.

---

## 1. Primo Avvio e Configurazione Iniziale

All'apertura del programma, il database parte pronto all'uso con le **Categorie Principali** e **Sotto-Categorie** predefinite già configurate e **0 movimenti**. Prima di iniziare, configura la tua struttura nella sezione **Impostazioni**:

1. **Conti Correnti**: aggiungi uno o più conti correnti specificando nome banca, intestatario, IBAN (opzionale) e saldo iniziale.
2. **Carte di Credito**: aggiungi le tue carte collegandole al relativo **Conto Corrente di appoggio** e indicando il giorno di addebito mensile. In caso di eliminazione di una carta, puoi scegliere esplicitamente se **eliminare solo la carta** (mantenendo i movimenti contabilizzati nello storico) oppure **eliminare carta e tutti i suoi movimenti**.
3. **Investimenti / Risparmi & PAC**: configura piani di accumulo (PAC), ETF/Azioni, Conti Deposito, Fondi Pensione o Obbligazioni indicando:
   - Nome strumento / fondo, Tipologia e ISIN/Codice (opzionale)
   - **Conto Corrente di appoggio** (per addebiti PAC e accrediti/disinvestimenti)
   - Rata mensile PAC, giorno addebito e **Saldo Iniziale**
4. **Categorie Principali & Sotto-Categorie**: gestisci le categorie nella tab dedicata (ordinate automaticamente in ordine alfabetico A→Z, con **campo di ricerca** per nome o sotto-categoria e pulsante **Ripristina Predefinite**).
5. **Regole Automatiche**: definisci parole chiave per assegnare automaticamente Categoria Principale, Sotto-Categoria e Tag ai movimenti importati.
6. **Valuta, Formattazione & Lingua**: scegli valuta (`EUR`, `USD`, `GBP`, `CHF`), separatore delle migliaia e lingua (`Italiano` / `English`, con cambio immediato su tutta l'interfaccia).

---

## 2. Creazione e Gestione dei Movimenti

Dal pulsante **Nuovo Movimento** puoi registrare operazioni su Conto Corrente o Carta di Credito:

- **Tipo di Movimento**:
  - **Entrata** (accredito su conto/carta)
  - **Uscita** (spesa o addebito)
  - **Movimento verso altro CC / Investimento Risparmio**: attiva due menu a tendina separati a **scelta univoca** per trasferire fondi verso un altro **Conto Corrente** (generando il giroconto speculare) oppure verso un **Investimento / Risparmio (PAC)** collegato al conto di appoggio.
- **Stato del Movimento**:
  - **Contabilizzato**: movimento già avvenuto ed effettivo sul conto o sulla carta.
  - **Previsto**: movimento pianificato o futuro (es. bolletta in scadenza, stipendio atteso, rata PAC futura). Può essere convertito in *Contabilizzato* con un clic.
- **Classificazione**:
  - **Categoria Principale** e **Sotto-Categoria**
  - **Tag** (etichetta trasversale per raggruppare spese specifiche tra più categorie)
  - **Controparte** (esercente, datore di lavoro, beneficiario o ordinante)
  - **Note** (dettagli aggiuntivi liberi)

---

## 3. Le Viste del Programma

### Panoramica
Cruscotto principale organizzato in tre livelli:
1. **Riepilogo Anno Selezionato** (in alto): *Totale Entrate*, *Totale Uscite*, *Totale Balance* (con *Saldo Reale Conto*), *Carta di Credito* (spesa annua e addebito previsto M+1) e *Investimenti & Risparmi* (flusso annuo e patrimonio totale con saldi iniziali).
2. **Grafico Annuale & Coda Previsti**: grafico mensile Entrate vs Uscite dell'intero anno e lista dei **Movimenti Previsti** del mese selezionato da contabilizzare al volo.
3. **Focus Mese Selezionato** (sotto il grafico annuale): riepilogo dedicato al mese scelto, seguito dal dettaglio per Categoria Principale e per singoli strumenti di Investimento / Risparmio.

### Movimenti Conto Corrente
Registro completo delle operazioni bancarie:
- Filtri per conto corrente, anno, mese, stato (`Contabilizzato` / `Previsto`), Categoria Principale, Tag e ricerca testuale.
- Colonna **Saldo Conto** progressiva movimento per movimento (calcolata cronologicamente dal Saldo Iniziale).
- Include automaticamente gli **addebiti mensili della Carta di Credito** (registrati con Categoria Principale `Carta di Credito` alla data di contabilizzazione sul conto).
- Pulsante **Esporta Excel (.xlsx)** con filtri per *Data Inizio / Fine*, *Conto Corrente*, *Categoria Principale*, *Sotto-Categoria* e *Controparte*: genera un foglio con colonna unica `Importo` (`+/-`), `Saldo Conto Corrente`, `Data`, `Stato`, `Conto Corrente`, `Categoria Principale`, `Sotto-Categoria`, `Controparte`, `Tag` e `Note`.
- Azioni massive su più righe selezionate (**Contabilizza**, **Segna Previsto**, eliminazione).

### Carte di Credito
Gestione dedicata alle spese con carta di credito:
- Filtro per singola carta, stato, categoria e periodo.
- Monitoraggio dell'estratto conto mensile e del totale da addebitare sul conto corrente collegato.

### Investimenti / Risparmio
Sezione dedicata a PAC, ETF, Conti Deposito e Fondi:
- Riepilogo KPI con *Valore Complessivo (con Saldo Iniziale)*, *Totale Versato / Investito*, *Totale Disinvestito / Cedole* e numero operazioni.
- Filtri completi per strumento/PAC, Conto Corrente di appoggio, anno, mese, stato, Categoria Principale, Tag e ricerca testuale, con azioni massive e inserimento diretto.

### Curva di Spesa
Analisi grafica e tabellare dell'andamento annuale:
- Filtri per stato, Conti Correnti, singola **Carta di Credito**, Categoria Principale e Sotto-Categoria.
- Grafici con uscite in negativo, valori formattati secondo le Impostazioni e **Saldo Progressivo** cumulato.
- **Tabella aggiuntiva selezionabile** sotto la Spending Curve per confrontare mese per mese singole **Carte di Credito** e **Categorie Principali**.

### Confronto Multi-Anno
Confronto storico tra più anni contabili filtrabile per **Categoria Principale**, **Sotto-Categoria**, **Tag**, **Conto Corrente** o **Carta di Credito**, sia in tabella che graficamente.

### Budget & Previsioni
Pianificazione del budget mensile/annuale per categoria e confronto tra importi previsti e consuntivi.

### Anni Contabili
Gestione degli esercizi annuali (`Aperto` / `Chiuso`), oltre a **Backup e Ripristino** completo in formato JSON.

### Importa Dati
Importazione universale da estratti conto bancari o carte di credito in formato **CSV**, **XLSX** o **XLS**:
1. Carica il file dal tuo computer.
2. Scegli la destinazione (**Conto Corrente** o **Carta di Credito**) e il relativo conto/carta.
3. Seleziona il foglio Excel e la riga di intestazione.
4. Verifica la **mappatura delle colonne** (`Data`, `Descrizione / Controparte`, `Importo` unico o `Entrate` / `Uscite` separate, `Categoria`, `Note`).
5. Imposta formato data, separatore decimali, eventuale inversione del segno e stato predefinito (`Contabilizzato` o `Previsto`), quindi seleziona le righe nell'anteprima e importa.

### Impostazioni
Gestione completa di Conti Correnti, Carte di Credito, Investimenti / Risparmi & PAC, Categorie Principali, Regole Automatiche, Valuta, Formattazione e Lingua.

### Info Programma
Informazioni sulla versione di FlowFinance, dettagli tecnici e **apertura diretta del Manuale Utente** nella lingua attiva.

---

## 4. Backup Strutturato e Sicurezza dei Dati

- Tutti i dati attivi risiedono nel file `data/finance.db`.
- I backup strutturati vengono salvati automaticamente nella cartella **`data/backup/`** tramite **Impostazioni → Backup Dati**:
  - **Backup Completo (`fulldb`)**: salva l'intero database (`FlowFinance_Backup_AAAA-MM-GG_HH-MM-SS_fulldb.json`).
  - **Backup Filtrato**: permette di esportare solo i dati relativi a un **Anno** (`year_...`), un **Conto Corrente** (`cc_...`), una **Carta di Credito** (`card_...`) o un **Investimento / PAC** (`inv_...`).
  - **Importa Backup**: consente di selezionare un file `.json` da qualsiasi cartella del PC; il programma esegue automaticamente un **controllo di compatibilità**, mostra il riepilogo dei dati trovati e permette di scegliere tra **Unisci ai dati esistenti** o **Sostituisci dati attuali**.
  - Dall'archivio integrato è possibile **Scaricare**, **Ripristinare (Unisci)** o **Eliminare** qualsiasi backup salvato.
- Puoi inoltre esportare i movimenti in formato Excel (`.xlsx`) o effettuare backup annuali dalla vista **Anni Contabili**.

---

## 5. Spese & Scadenze (Preventivi & Rate)

- Dalla scheda **Spese & Scadenze** puoi creare un **Preventivo / Piano di Spesa** (es. *Condominio 2026*, *Ristrutturazione*, *Assicurazioni*) scegliendo categoria e conto corrente predefinito.
- Ogni voce/rata inserita viene salvata direttamente come movimento previsto (`NO`) sul conto scelto, così compare subito anche nel *Conto Corrente* e in *Panoramica*.
- Il cruscotto mostra in tempo reale **Totale Preventivo**, **Già Consuntivato (`SI`)** e **Residuo da Pagare (`NO`)**, evidenziando eventuali rate scadute.
- Per ogni singola rata puoi cambiare in qualsiasi momento il **Metodo di Addebito** tra **Conto Corrente** (spostandola anche su un altro conto), **Carta di Credito** o **Contanti**, e segnarla come pagata con il pulsante **Consuntiva**.

---

## 6. Aggiornamenti Automatici

- All'avvio e nella scheda **Info Programma** (*Verifica aggiornamenti*), FlowFinance controlla se è disponibile una nuova versione su GitHub Releases e permette di scaricare e avviare l'installer mantenendo intatti dati e backup.
