# MobileLedger Pro — Architecture

**Tagline:** Smart Business Management for Mobile Retailers.
**Market:** Pakistani mobile retail + wholesale shops. **Currency:** PKR. **Timezone:** Asia/Karachi.
**Operation:** Completely offline for all essential business operations.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Desktop shell | Electron | Windows installer, printing, file dialogs, USB backup |
| UI | React + TypeScript + Tailwind CSS | Fast forms/tables, type-safe money and IMEI handling |
| Database | SQLite (better-sqlite3) in Windows AppData | Single-file, offline, transactional, easy backup |
| ORM / schema | Drizzle ORM | Typed schema mirroring the SQL migrations |
| Validation | Zod at every IPC boundary | Renderer input is never trusted |
| Packaging | electron-builder (NSIS x64) | Normal Windows installer |

## Security model

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Renderer reaches the main process only through a typed preload bridge (`window.mobileLedger`).
- Every IPC payload is parsed with Zod in the main process before any database work.
- Admin passwords are hashed with scrypt + per-user salt in the main process; plaintext never reaches disk.
- No remote content, no online authentication, no external assets for core functionality.

## Money rules (non-negotiable)

- All money is stored as **integer paisa** (`*_paisa` columns). No floats anywhere near accounting.
- Every journal entry must balance: total debit = total credit, enforced in the posting service and by tests.
- Posted transactions are never silently deleted; corrections are reversal entries.
- Customer/supplier balances are derived from ledgers and must reconcile.
- Handset profit uses that handset's actual purchase cost + additional cost.

## IMEI integrity

Each physical handset is one `handsets` row. IMEI 1 and IMEI 2 are also written to
`imei_registry` where `imei` is the primary key, so the same IMEI can never be registered
twice — not as IMEI 1 on one phone and IMEI 2 on another. A sold/unavailable handset
cannot be sold again; status transitions are checked inside the sale transaction.

## Data model (Stage 1 schema, all modules)

`settings`, `users`, `financial_years`, `brands`, `products`, `handsets`, `imei_registry`,
`stock_movements`, `customers`, `suppliers`, `purchases`, `purchase_items`, `sales`,
`sale_items`, `payments`, `accounts` (chart of accounts), `journal_entries`,
`journal_lines`, `expense_categories`, `expenses`, `returns`, `return_items`,
`warranties`, `repairs`, `backups`, `audit_log`.

Foreign keys are ON, journal mode is WAL, and every multi-table business operation
(purchase, sale, payment, return, exchange) runs in one SQLite transaction.

## Default chart of accounts (seeded)

Cash in Hand, Bank, Easypaisa, JazzCash, Accounts Receivable, Inventory, Accounts Payable,
Owner Capital, Sales Revenue, Cost of Goods Sold, Sales Returns, Purchase Returns,
Discount Allowed, Discount Received, Tax Payable, and one expense account per category.

## Module stages

1. **Foundation — DONE:** project structure, secure Electron shell, design system,
   sidebar/header, setup wizard, login, SQLite schema + migrations + seeds, dashboard
   reading real aggregates, global search IPC, all 16 module pages.
2. **Brands, products & inventory — DONE:** brand add/rename/deactivate with duplicate
   protection; product/model/variant catalogue (category, RAM, storage, colour, condition,
   barcode, warranty, default prices, IMEI-tracking flag); search and brand/category/status
   filters; accessory opening stock and stock adjustments that write stock movements plus
   balanced inventory journals; inventory page with stock value, low-stock and movement history.
3. **IMEI management — DONE:** individual handset registration (IMEI 1/2, serial, actual
   purchase + additional cost, selling price, purchase/warranty dates), cross-slot duplicate
   IMEI blocking, opening-handset inventory journals, controlled status lifecycle
   (in stock/reserved/defective/under repair/returned/sold rules, inspection note before a
   defective or returned unit becomes sellable, sold only through POS), IMEI/serial search
   with detail and purchase/stock/sale/warranty/repair history timeline.
4. **Purchases & suppliers — DONE:** supplier records with opening payable balances,
   multi-line purchase invoices (IMEI handsets + accessory quantities in one invoice),
   discount/additional cost/tax allocated into landed handset cost and accessory weighted
   average cost, partial payment by cash/bank/Easypaisa/JazzCash, Inventory vs Accounts
   Payable journals, supplier payments allocated to invoices (oldest first), supplier
   ledger with running balance, duplicate-IMEI purchase rollback.
5. **Sales POS & customers — DONE:** customer records with opening receivable balances,
   POS cart searching IMEI/serial/model/accessories, exact-handset sale (sold IMEI can
   never be resold), accessory stock decrement, discount/tax, walk-in full-payment rule,
   customer credit/partial payment, revenue/tax/receivable and COGS/inventory journals,
   actual gross profit from handset landed cost and accessory average cost, customer
   receipts allocated to invoices, customer ledger, printable sale invoice with IMEI.
6. **Payments & ledgers — DONE:** Accounting page with cash/bank/Easypaisa/JazzCash
   account books (journal-based balances, money in/out, running-balance ledger per
   account), complete payment history with search/direction/account filters, customer
   and supplier balances with one-click party ledgers, internal money transfers between
   accounts, and owner capital deposit/withdrawal — all journal-backed, with overdraw
   prevention on transfers and withdrawals.
7. **Double-entry accounting — DONE:** chart of accounts with debit/credit balances and
   custom account creation, journal voucher list/detail for every operational and manual
   entry, manual multi-line journal posting (balanced-only), reversal entries for manual
   journals (original preserved, double reversal blocked; operational journals corrected
   through their own modules), trial balance, profit & loss for a date period, and balance
   sheet with retained earnings — all calculated from posted journals.
8. **Expenses, returns & exchanges — DONE:** expense categories (seeded + custom with
   chart accounts), expenses paid from cash/bank/wallets posting expense journals and
   feeding dashboard/P&L, expense void by reversal; customer returns against sale
   invoices (handset condition returned/defective/inspected-to-stock with inspection
   note rule, accessory quantities, refund + receivable reduction, inventory/COGS
   reversal, profit adjustment); supplier returns against purchase invoices (sold
   handset blocked, payable reduction + refund received); handset exchanges tracking
   both IMEIs with difference payment/refund/balance and margin recalculation.
   Return items table added in migration v3.
9. **Reports, warranty & repairs — DONE:** date-range reports (sales/purchases/gross
   and net profit/expenses/returns/inventory/receivable/payable, daily sales vs
   purchases, brand and product sales with profit, customer/supplier balances,
   expense categories, payment methods, low stock) with CSV export; warranty records
   by handset/IMEI with provider, expiry countdown, expiring-soon alerts and
   active/claimed/expired/void status; repair jobs (JOB numbers, customer/walk-in,
   device/IMEI, problem, technician, estimate, advance as customer-advance liability,
   status flow received→in progress→waiting parts→ready→delivered/cancelled, final
   cost and payment on delivery posting repair income, linked handset under_repair
   and restored after). Migration v4 adds repair/warranty fields.
10. **Backup, security & Windows installer — DONE (installer build via Windows CI):**
    admin/manager/cashier users with module permissions, password reset, last-login
    and audit log; shop settings and own-password change; validated SQLite backup
    (integrity check + required tables + completed setup), daily automatic backup
    after admin login, restore with pre-restore safety backup and rollback on
    failure; NSIS x64 installer configuration with app icon, desktop/start-menu
    shortcuts and better-sqlite3 unpacked from asar; GitHub Actions Windows workflow
    typechecks, tests and builds `MobileLedger-Pro-Setup-1.0.0.exe`. The installer
    still needs a clean-Windows install test before distribution.

## Honesty rule

A feature is only reported complete after it is implemented, persisted, and tested.
Placeholder module pages in Stage 1 are labelled with their stage; they never show
invented figures — dashboard numbers come from real database aggregates (zero on a fresh shop).
