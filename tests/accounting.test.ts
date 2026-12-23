import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage7-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 200_000_00, openingBankPaisa: 50_000_00,
  });
  return { dir, db };
}

test('manual journal updates trial balance, profit and loss and balance sheet', () => {
  const { dir, db } = tempDb();
  try {
    const journal = db.createManualJournal({
      date: '2026-12-23',
      description: 'December shop rent paid in cash',
      lines: [
        { accountCode: '6100', debitPaisa: 10_000_00, creditPaisa: 0, memo: 'Rent' },
        { accountCode: '1000', debitPaisa: 0, creditPaisa: 10_000_00, memo: 'Cash paid' },
      ],
    });
    assert.equal(journal.entry.totalDebitPaisa, 10_000_00);
    assert.equal(journal.entry.totalCreditPaisa, 10_000_00);
    assert.equal(journal.lines.length, 2);

    const overview = db.accountingOverview('2026-12-01', '2026-12-31');
    assert.equal(overview.trialBalance.differencePaisa, 0);
    assert.equal(overview.trialBalance.totalDebitPaisa, overview.trialBalance.totalCreditPaisa);
    assert.equal(overview.profitAndLoss.totalExpensesPaisa, 10_000_00);
    assert.equal(overview.profitAndLoss.netProfitPaisa, -10_000_00);
    assert.equal(overview.balanceSheet.totalAssetsPaisa, 240_000_00);
    assert.equal(overview.balanceSheet.totalEquityPaisa, 250_000_00);
    assert.equal(overview.balanceSheet.retainedEarningsPaisa, -10_000_00);
    assert.equal(overview.balanceSheet.differencePaisa, 0);
    assert.ok(overview.accounts.some((account) => account.code === '6100' && account.balancePaisa === 10_000_00));
    assert.ok(overview.journals.some((entry) => entry.id === journal.entry.id));
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('unbalanced journal and duplicate account code are blocked', () => {
  const { dir, db } = tempDb();
  try {
    assert.throws(() => db.createManualJournal({
      date: '2026-12-23', description: 'Wrong entry',
      lines: [
        { accountCode: '6100', debitPaisa: 10_000_00, creditPaisa: 0, memo: '' },
        { accountCode: '1000', debitPaisa: 0, creditPaisa: 9_000_00, memo: '' },
      ],
    }), /does not balance/);

    const account = db.saveAccount({ code: '6200', name: 'Marketing Expense', type: 'expense' });
    assert.equal(account.code, '6200');
    assert.throws(() => db.saveAccount({ code: '6200', name: 'Duplicate', type: 'expense' }), /already exists/);
    assert.throws(() => db.saveAccount({ code: '1000', name: 'Duplicate Cash', type: 'asset' }), /already exists/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('manual journal reversal cancels effect and cannot be repeated', () => {
  const { dir, db } = tempDb();
  try {
    const journal = db.createManualJournal({
      date: '2026-12-23', description: 'Electricity bill paid',
      lines: [
        { accountCode: '6110', debitPaisa: 5_000_00, creditPaisa: 0, memo: '' },
        { accountCode: '1010', debitPaisa: 0, creditPaisa: 5_000_00, memo: '' },
      ],
    });
    const reversal = db.reverseJournal(journal.entry.id, '2026-12-23', 'Entered twice by mistake');
    assert.equal(reversal.entry.reversalOfId, journal.entry.id);
    assert.equal(db.journalDetail(journal.entry.id).entry.reversedById, reversal.entry.id);

    const overview = db.accountingOverview('2026-12-01', '2026-12-31');
    assert.equal(overview.profitAndLoss.totalExpensesPaisa, 0);
    assert.equal(overview.balanceSheet.totalAssetsPaisa, 250_000_00);
    assert.equal(overview.trialBalance.differencePaisa, 0);
    assert.throws(
      () => db.reverseJournal(journal.entry.id, '2026-12-23', 'Again'),
      /already been reversed/,
    );

    const opening = overview.journals.find((entry) => entry.sourceType === 'opening_balance')!;
    assert.throws(
      () => db.reverseJournal(opening.id, '2026-12-23', 'Try operational reversal'),
      /Only manual journal entries/,
    );
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
