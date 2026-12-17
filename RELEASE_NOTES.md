# Note di Rilascio / Release Notes — FlowFinance

## [1.1.1] - 2026-12-17
### Novità & Miglioramenti
- **Nuova gerarchia menu laterale:** riorganizzati i menu in 4 gruppi (`Operatività`, `Pianificazione`, `Analisi`, `Sistema`) con apertura al click/passaggio del mouse su desktop e sottomenu indentati.
- **Ottimizzazione schede principali:** migliorata la gerarchia KPI, introdotti grafici/analisi collassabili e filtri più puliti su *Dashboard*, *Movimenti Conto*, *Carte di Credito*, *Investimenti & Risparmio*, *Curva di Spesa*, *Confronto Multi-Anno*, *Spese & Scadenze* e *Anni Contabili*.
- **Impostazioni riorganizzate:** separata la scheda *Preferenze & Aspetto* da *Conti & Carte*.
- **Rimozione BGT Mese 13:** eliminato il supporto a Mese 13 da tutte le viste e importazioni.
- **Correzioni UI:** risolto il cambio tema Chiaro/Scuro istantaneo e aggiornati i link in *Info Programma*.

## [1.1.0] - 2026-12-12
### Novità (Added)
- **Nuova sezione `Spese & Scadenze` (Preventivi & Rate)**: gestione integrata di preventivi (es. *Condominio*, *Ristrutturazioni*, *Assicurazioni*) con inserimento delle singole rate in stato `NO` direttamente sul conto corrente scelto.
- **Cruscotto Preventivo**: riepilogo immediato di *Totale Preventivo*, *Già Consuntivato (`SI`)* e *Residuo da Pagare (`NO`)* con badge per rate *Pagate*, *Programmate* o *Scadute*.
- **Cambio Metodo di Addebito per singola voce**: su ogni rata è possibile cambiare in qualsiasi momento il metodo di pagamento tra **Conto Corrente** (spostandola tra conti diversi), **Carta di Credito** o **Contanti**, anche in fase di consuntivazione (`SI`).
- **Controllo Aggiornamenti Automatico**: verifica automatica di nuove release su GitHub all'avvio e pulsante *Verifica aggiornamenti* in *Info Programma* con download e avvio diretto dell'installer.
- **Miglioramenti localizzazione**: completata la traduzione inglese dell'interfaccia e centralizzato il dizionario in `src/locales/translations.json`.

## [1.0.5] - 2026-12-07
### Novità (Added)
- **Tema Chiaro / Scuro (Light & Dark Mode)**: nuova opzione **Tema Interfaccia (Chiara / Scura)** in *Impostazioni* (salvata su SQLite) e pulsante rapido Sole/Luna nella barra superiore.
- **Nuovo Design Fintech per Importa Excel / CSV**: header scuro con pulsante diretto *Importa N Movimenti*, banner riepilogativo del file caricato e scheda dedicata *Auto-Categorizzazione* con anteprima delle regole attive e Tag Predefinito.
- **Nuovo Design Portafoglio Investimenti**: selettore orizzonte temporale (`1M`, `6M`, `1A`, `Max`), 3 KPI Hero e 2 grafici Recharts integrati (*Andamento Portafoglio* ad area e *Allocazione* a ciambella con percentuali).
- **Nuovo Design Budget Mensili, Forecast & Scadenze**: header fintech con 4 KPI Hero (`% usato`, voci in attesa) e barre di avanzamento a colori dinamici per categoria.
- **Grafici rinnovati su tutto il programma**: restyling fintech scuro con gradienti e tooltip scuri su **Overview** (con selettore `Area / Barre`), **Movimenti Conto Corrente** (nuova fascia *Andamento Movimenti Filtrati* + *Top Categorie Spesa* a ciambella), **Curva di Spesa** e **Verifica Libera Multi-Anno** (con selettore `Barre / Area`).

### Miglioramenti & Correzioni (Improved / Fixed)
- **Sidebar & Menu coerenti**: barra laterale e intestazioni uniformate al nuovo stile fintech con logo **FF** sfumato.
- **Leggibilità Tema Scuro**: ottimizzato il contrasto di tutti i badge, filtri e toggle (incluse varianti *Escludi Straordinarie*, *Includi Carta di Credito*, tabelle e campi di input) su ogni vista.
- **Stabilità Avvio**: corretto l'ordine degli hook in `App.tsx` per il caricamento iniziale del tema.

## [1.4.0] - 2026-12-05
### Novità (Added)
- **Informativa sulla Privacy (Microsoft Store Ready)**: aggiunta `docs/PRIVACY_POLICY.txt` bilingue (Italiano / Inglese) con endpoint dedicato `/api/privacy` e accesso diretto dalla scheda *Info Programma* (`Apri PRIVACY_POLICY.txt`).
- **Documentazione di distribuzione**: aggiunti `docs/GITHUB_README.md` e landing page HTML professionale in `docs/landing-page/index.html` con link di download diretto e supporto Ko-fi.

## [1.0.4] - 2026-12-04
### Novità (Added)
- **Licenza Freeware Proprietaria & Brand UnsuspectableStudio**: aggiornata la licenza d'uso a *Proprietaria Freeware (All Rights Reserved)* per distribuzione gratuita con tutela della proprietà intellettuale sui binari offuscati, aggiornati i riferimenti a **Paolo Scalia — UnsuspectableStudio** (`unsuspectablestudio@gmail.com`, `https://UnsuspectableStudio.studio`) e integrato il supporto volontario su Ko-fi (`https://ko-fi.com/unsuspectablestudio`).

### Correzioni (Fixed)
- **Aggiunta Sotto-Categoria in Electron (`+ Sotto-cat.`)**: sostituito `window.prompt()` (non supportato dal runtime Electron sia in versione standalone che installata) con un campo di inserimento inline con conferma rapida (`Invio` / ✓) e annullamento (`Esc` / ✕) nella sezione *Categorie*.

## [1.0.3] - 2026-12-04
### Novità (Added)
- **Mappatura libera delle colonne in Importa Dati**: durante l'importazione di file Excel (`.xlsx`, `.xlsm`, `.xls`) o CSV è ora possibile scegliere manualmente l'abbinamento tra le colonne del foglio e tutti i campi del programma (*Data*, *Controparte/Descrizione*, *Importo* o *Entrate/Uscite*, *Categoria Principale*, *Sotto-Categoria*, *Tag*, *Stato*, *Note*).
- **Regole Automatiche e Tag in importazione**: opzione per applicare le *Regole Auto* (`Categoria Principale`, `Sotto-Categoria`, `Tag`) in base alle parole chiave su descrizione e note, campo **Tag Predefinito**, e modifica diretta di *Categoria Principale*, *Sotto-Categoria* e *Tag* nella tabella di anteprima prima dell'importazione.
- **Tutela Proprietà Intellettuale & Licenza GNU GPL v3**: aggiunta dichiarazione di copyright per distribuzione gratuita con obbligo di citazione, file `LICENSE.txt` (GPL v3), metadati autore integrati negli eseguibili e offuscamento del codice backend (`server/index.cjs`).

## [1.0.2] - 2026-12-04
### Novità (Added)
- Icona personalizzata in stile fintech integrata negli eseguibili Windows (`FlowFinance.exe`, `FlowFinance Setup.exe`), finestra desktop e collegamento sul Desktop.
- Nota esplicativa sotto **Saldo Reale Conto / Actual Bank Balance** nella vista *Panoramica*.
- Note di Rilascio integrate nella scheda *Info Programma* e nell'installer.

### Miglioramenti (Improved)
- Server locale vincolato esclusivamente a `127.0.0.1:3001` (nessun popup di Windows Defender Firewall per reti pubbliche/private).
- Collegamento Desktop configurato automaticamente dal Setup NSIS (`FlowFinance`).

## [1.0.1] - 2026-12-04
### Novità (Added)
- Controllo versione già installata nell'installer Electron NSIS con scelta tra **Aggiorna mantenendo dati e backup** oppure **Installazione pulita da zero**.
- Popup bilingue (IT/EN) al primo avvio quando non è ancora configurato nessun conto corrente.
- Pulsante **Importa Backup (.json)** in *Impostazioni → Backup Dati* con verifica automatica di compatibilità.
- Esportazione Excel (`.xlsx`) da *Movimenti Conto Corrente* con colonna unica `Importo` (`+/-`), `Saldo Conto Corrente` e filtri per data, conto, categoria, sotto-categoria e controparte.

### Miglioramenti (Improved)
- Migrazione database `schemaVersion: 5` (importo unico con segno su SQLite, zero ridondanze).
- Pacchetto standalone ottimizzato a soli 10 file totali.

## [1.0.0] - 2026-12-03
### Novità (Added)
- Prima release completa di **FlowFinance — Personal Finance & Budget Studio** con database SQLite locale, 11 viste (inclusa sezione *Investimenti / Risparmio & PAC*), importazione universale CSV/Excel, supporto bilingue IT/EN e manuali utente integrati.
