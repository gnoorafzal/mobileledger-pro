import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage6-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 200_000_00, openingBankPaisa: 50_000_00,
  });
  return { dir, db };
}

function accountBalance(db: MobileLedgerDb, code: string): number {
  const row = db.sqlite.prepare(
    `SELECT COALESCE(SUM(jl.debit_paisa-jl.credit_paisa),0) AS balance
     FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code=?`,
  ).get(code) as { balance: number };
  return row.balance;
}

test('money transfer and owner capital update account books and journals', () => {
  const { dir, db } = tempDb();
  try {
    db.transferMoney({
      fromMethod: 'cash', toMethod: 'bank', amountPaisa: 50_000_00,
      date: '2026-12-23', reference: 'DEP-1', notes: 'Cash deposited',
    });
    db.recordOwnerCapital({
      kind: 'deposit', method: 'easypaisa', amountPaisa: 20_000_00,
      date: '2026-12-23', reference: '', notes: 'Extra working capital',
    });
    const overview = db.recordOwnerCapital({
      kind: 'withdrawal', method: 'cash', amountPaisa: 30_000_00,
      date: '2026-12-23', reference: '', notes: 'Owner withdrawal',
    });

    const balances = Object.fromEntries(overview.accounts.map((account) => [account.method, account.balancePaisa]));
    assert.deepEqual(balances, {
      cash: 120_000_00, bank: 100_000_00, easypaisa: 20_000_00, jazzcash: 0,
    });
    assert.equal(overview.totals.totalMoneyPaisa, 240_000_00);
    assert.equal(overview.totals.totalInPaisa, 20_000_00);
    assert.equal(overview.totals.totalOutPaisa, 30_000_00);
    assert.equal(overview.payments.length, 4); // transfer out + in, capital deposit, withdrawal
    assert.equal(accountBalance(db, '3000'), -240_000_00);

    const cashLedger = db.accountLedger('cash');
    assert.equal(cashLedger[0].balancePaisa, 120_000_00);
    assert.ok(cashLedger.some((entry) => entry.sourceType === 'money_transfer' && entry.creditPaisa === 50_000_00));
    assert.ok(cashLedger.some((entry) => entry.sourceType === 'owner_capital_withdrawal'));
    const bankLedger = db.accountLedger('bank');
    assert.equal(bankLedger[0].balancePaisa, 100_000_00);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('transfer and withdrawal cannot exceed account balance', () => {
  const { dir, db } = tempDb();
  try {
    assert.throws(() => db.transferMoney({
      fromMethod: 'cash', toMethod: 'cash', amountPaisa: 1_000_00,
      date: '2026-12-23', reference: '', notes: '',
    }), /two different accounts/);
    assert.throws(() => db.transferMoney({
      fromMethod: 'jazzcash', toMethod: 'cash', amountPaisa: 1_000_00,
      date: '2026-12-23', reference: '', notes: '',
    }), /Only PKR 0 is available/);
    assert.throws(() => db.recordOwnerCapital({
      kind: 'withdrawal', method: 'bank', amountPaisa: 50_001_00,
      date: '2026-12-23', reference: '', notes: '',
    }), /Only PKR 50,000 is available/);
    assert.equal(db.paymentOverview().payments.length, 0);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('payment overview brings customer and supplier party balances together', () => {
  const { dir, db } = tempDb();
  try {
    db.saveCustomer({
      name: 'Ali Raza', phone: '0321-5551234', cnic: '', address: '',
      openingBalancePaisa: 15_000_00, notes: '',
    });
    db.saveSupplier({
      name: 'Ahmed Mobiles', company: '', phone: '0300-1234567', address: '',
      openingBalancePaisa: 40_000_00, notes: '',
    });
    const overview = db.paymentOverview();
    assert.equal(overview.totals.receivablePaisa, 15_000_00);
    assert.equal(overview.totals.payablePaisa, 40_000_00);
    assert.equal(overview.customers[0].name, 'Ali Raza');
    assert.equal(overview.suppliers[0].name, 'Ahmed Mobiles');
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
