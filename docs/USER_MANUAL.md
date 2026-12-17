# User Manual — FlowFinance

**FlowFinance** is a local desktop application for managing personal finance, bank accounts, credit cards, investments/savings, and budgets. All data is stored exclusively on your computer in a local SQLite database (`data/finance.db`), ensuring full privacy and control.

---

## 1. First Launch and Initial Setup

When you first open the application, the database starts ready-to-use with default **Categories & Subcategories** configured and **0 transactions**. Configure your structure in **Settings**:

1. **Bank Accounts**: add one or more bank accounts with bank name, account holder, IBAN (optional), and initial balance.
2. **Credit Cards**: add your cards linked to their **settlement bank account** and monthly billing day. When deleting a card, you can explicitly choose to **delete only the card** (keeping booked transactions in history) or **delete the card and all its transactions**.
3. **Investments / Savings & PAC**: configure regular savings plans (PAC), ETFs/Stocks, Deposit Accounts, Pension Funds, or Bonds with:
   - Instrument / Fund name, Type, and ISIN/Code (optional)
   - **Linked Bank Account** (for contributions and redemptions)
   - Monthly contribution, billing day, and **Initial Balance**
4. **Categories & Subcategories**: manage categories in the dedicated tab (automatically sorted alphabetically A→Z, with a **search field** by category/subcategory and a **Restore Defaults** button).
5. **Auto Rules**: define keywords to automatically assign Category, Subcategory, and Tag to imported movements.
6. **Currency, Formatting & Language**: choose currency (`EUR`, `USD`, `GBP`, `CHF`), thousands separator, and interface language (`Italiano` / `English`, applied immediately across the entire app).

---

## 2. Creating and Managing Transactions

From **New Transaction**, you can record Bank Account or Credit Card entries:

- **Transaction Type**:
  - **Income**
  - **Expense**
  - **Transfer to Bank Account / Investment & Savings**: opens two separate **mutually exclusive** dropdowns to transfer funds to another **Bank Account** (creating a mirror entry) or to an **Investment / Savings (PAC)** linked to its settlement bank account.
- **Status**:
  - **Booked**: a transaction that has already occurred.
  - **Forecast**: a planned or upcoming transaction (e.g., upcoming bill, expected salary, scheduled PAC contribution). Can be converted to *Booked* with one click.
- **Classification**:
  - **Category** and **Subcategory**
  - **Tag** (cross-cutting label across categories)
  - **Counterparty** (merchant, employer, recipient, or payer)
  - **Notes** (free-form details)

---

## 3. Application Views

### Overview
Main dashboard structured in three sections:
1. **Selected Year Recap** (top): *Total Income*, *Total Expenses*, *Total Balance* (with *Actual Bank Balance*), *Credit Card* (annual spend and M+1 expected bill), and *Investments & Savings* (annual net flow and total portfolio including initial balances).
2. **Annual Chart & Forecast Queue**: monthly Income vs Expenses bar chart for the whole year and the **Forecast Movements** queue for quick booking.
3. **Selected Month Focus** (below the annual chart): monthly KPIs for the chosen month, followed by Category breakdown and Investment / Savings instruments.

### Bank Transactions
Complete bank register:
- Filters by bank account, year, month, status (`Booked` / `Forecast`), Category, Tag, and text search.
- Running **Account Balance** column showing the chronological balance after each movement.
- Automatically includes monthly **Credit Card settlements** (recorded under Category `Carta di Credito` on the settlement date).
- **Export Excel (.xlsx)** button with filters for *Start / End Date*, *Bank Account*, *Category*, *Subcategory*, and *Counterparty*: exports a single signed `Amount` (`+/-`) column, `Saldo Conto Corrente`, `Data`, `Stato`, `Conto Corrente`, `Categoria Principale`, `Sotto-Categoria`, `Controparte`, `Tag`, and `Note`.
- Bulk actions on selected rows (**Mark Booked**, **Mark Forecast**, delete).

### Credit Cards
Dedicated credit card expense tracking by card, status, category, and billing period.

### Investments & Savings
Dedicated view for PAC, ETFs, Deposit Accounts, and Funds:
- KPIs for *Total Value (with Initial Balance)*, *Total Invested*, *Total Redeemed / Dividends*, and filtered count.
- Full filters by instrument/PAC, linked bank account, year, month, status, Category, Tag, and text search, plus bulk actions.

### Spending Curve
Graphical and tabular annual analysis:
- Filters by status, Bank Accounts, individual **Credit Card**, Category, and Subcategory.
- Charts with negative expenses, numbers formatted per Settings, and **Cumulative Balance**.
- **Additional selectable table** below the Spending Curve to compare selected **Credit Cards** and **Categories** month by month.

### Multi-Year Comparison
Historical year-over-year comparison filterable by **Category**, **Subcategory**, **Tag**, **Bank Account**, or **Credit Card**.

### Budget & Forecast
Monthly/annual budget planning and variance analysis.

### Accounting Years
Manage fiscal years (`Open` / `Closed`) and full JSON **Backup & Restore**.

### Import Data
Universal import from bank or credit card statements in **CSV**, **XLSX**, or **XLS** format with sheet/header selection, column mapping, date/decimal parsing, and row selection preview.

### Settings
Manage Bank Accounts, Credit Cards, Investments / Savings & PAC, Categories, Auto Rules, Currency, Formatting, and Language.

### About
Version info, technical details, and **direct opening of the User Manual** in the active language.

---

## 4. Structured Backup and Data Security

- All active data resides in `data/finance.db`.
- Structured backups are automatically stored in **`data/backup/`** via **Settings → Backup Dati**:
  - **Full Backup (`fulldb`)**: saves the entire database (`FlowFinance_Backup_YYYY-MM-DD_HH-MM-SS_fulldb.json`).
  - **Filtered Backup**: exports only data matching a selected **Year** (`year_...`), **Bank Account** (`cc_...`), **Credit Card** (`card_...`), or **Investment / PAC** (`inv_...`).
  - **Import Backup**: lets you pick a `.json` file from any folder on your PC; FlowFinance automatically runs a **compatibility check**, previews the found records, and lets you choose between **Merge with existing data** or **Replace current data**.
  - From the built-in archive you can **Download**, **Restore (Merge)**, or **Delete** any saved backup file.
- You can also export Excel (`.xlsx`) files or annual JSON backups from **Accounting Years**.

---

## 5. Bills & Plans (Estimates & Installments)

- From the **Bills & Plans** tab you can create an **Expense Plan / Estimate** (e.g., *Condo 2026*, *Home Renovation*, *Insurance*) with a default category and bank account.
- Every installment added is stored directly as a forecasted movement (`NO`) on the selected account, so it immediately appears in *Bank Transactions* and *Overview*.
- The dashboard shows **Total Estimate**, **Already Paid (`SI`)**, and **Remaining to Pay (`NO`)** in real time, highlighting overdue installments.
- For each individual installment you can switch the **Payment Method** at any time between **Bank Account** (moving it across accounts), **Credit Card**, or **Cash**, and mark it as paid with **Mark Paid**.

---

## 6. Automatic Updates

- At startup and in the **About** tab (*Check for updates*), FlowFinance checks GitHub Releases for newer versions and lets you download and launch the installer while preserving all your data and backups.
