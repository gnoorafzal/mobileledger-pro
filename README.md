# MobileLedger Pro

Smart Business Management for Mobile Retailers.

Offline Windows desktop ERP for Pakistani mobile phone shops: IMEI-level inventory,
purchases, POS sales, customers, suppliers, double-entry accounting, expenses,
returns/exchanges, warranty/repairs, reports and local backup — in PKR, with no
internet required for daily operations.

## 📖 Urdu Tutorial Guide (PDF)

**[MobileLedger Pro — Urdu Tutorial PDF download / parhein](docs/MobileLedger-Pro-Urdu-Tutorial.pdf)**

31 pages ki step-by-step Urdu guide: install, setup, dashboard ka har part,
saare 16 modules screenshots ke saath, rozana ka routine, common issues aur
English words ki Urdu dictionary. Software ke English terms bilkul waisay hi
likhe hain jaisay screen par nazar aate hain.

## ⬇️ Download Windows Installer

Latest installer GitHub Actions se banta hai:
[Actions → Windows Build](https://github.com/gnoorafzal/mobileledger-pro/actions)
mein sab se naye successful run ka **MobileLedger-Pro-Windows** artifact
download karein, zip extract karein aur `MobileLedger-Pro-Setup-1.0.0.exe`
chalayein.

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
