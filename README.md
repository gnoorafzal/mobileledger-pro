# MobileLedger Pro

Smart Business Management for Mobile Retailers.

Offline Windows desktop ERP for Pakistani mobile phone shops: IMEI-level inventory,
purchases, POS sales, customers, suppliers, double-entry accounting, expenses,
returns/exchanges, warranty/repairs, reports and local backup — in PKR, with no
internet required for daily operations.

## 📸 Screenshots

![MobileLedger Pro](docs/screenshots/MobileLedger-Pro-1920x1080.png)

### Dashboard
![Dashboard](docs/screenshots/dashboard-stage1.png)

### IMEI Management
![IMEI Management](docs/screenshots/imei-stage3.png)

### Sales & POS
![Sales and POS](docs/screenshots/sales-stage5.png)

### Purchases
![Purchases](docs/screenshots/purchases-stage4.png)

### Inventory
![Inventory](docs/screenshots/inventory-stage2.png)

### Accounting
![Accounting](docs/screenshots/accounting-stage6.png)

### Reports
![Reports](docs/screenshots/reports-stage9.png)

### Backup & Restore
![Backup and Restore](docs/screenshots/backup-stage10.png)

## 📖 Urdu Tutorial Guide (PDF)

**[MobileLedger Pro — Urdu Tutorial PDF download / parhein](docs/MobileLedger-Pro-Urdu-Tutorial.pdf)**

31 pages ki step-by-step Urdu guide: install, setup, dashboard ka har part,
saare 16 modules screenshots ke saath, rozana ka routine, common issues aur
English words ki Urdu dictionary. Software ke English terms bilkul waisay hi
likhe hain jaisay screen par nazar aate hain.

## ⬇️ Download Windows Installer

**[MobileLedger Pro v1.0.0 Release — Installer + Urdu Tutorial download karein](https://github.com/gnoorafzal/mobileledger-pro/releases/tag/v1.0.0)**

Release page se `MobileLedger-Pro-Setup-1.0.0.exe` download karke chalhayein.
Agar Windows SmartScreen "Windows protected your PC" dikhaye to
**More info → Run anyway** dabayein. Urdu Tutorial PDF bhi wahin mojood hai.

## Status

All 10 stages are implemented: secure Electron shell, setup wizard + login,
SQLite/Drizzle with migrations, dashboard, brands/products/inventory, IMEI
management, purchases/suppliers, sales POS/customers, payments/ledgers,
double-entry accounting, expenses/returns/exchanges, reports, warranty/repairs,
users/permissions with audit log, validated backup/restore, settings, and the
Windows NSIS installer configuration. See `docs/ARCHITECTURE.md` for details.
The installer must still be installed and smoke-tested on a clean Windows PC
before distribution.

## Develop

```bash
npm install
npm run dev        # renderer preview at http://127.0.0.1:5174
npm run typecheck
npm test
npm run build      # renderer + Electron main/preload bundles
npm start          # build and launch the desktop app
```

In the browser preview, data is kept in browser storage so the UI can be reviewed;
the Windows app stores everything in SQLite under the user's AppData folder.

## Windows installer

```bash
npm run dist:win   # NSIS x64 installer via electron-builder (run on Windows or Windows CI)
```

This produces `release/MobileLedger-Pro-Setup-1.0.0.exe`. The GitHub Actions
workflow in `.github/workflows/windows-build.yml` runs typecheck and tests on
Windows, builds the installer, and uploads it as the
`MobileLedger-Pro-Windows` artifact. The database is stored in the user's
Windows AppData folder and is kept when the app is uninstalled.
