import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-test-'));
  return { dir, path: join(dir, 'test.db') };
}

const setup = {
  shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '0300-0000000', address: 'Lahore',
  currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
  adminPassword: 'strong-password', openingCashPaisa: 500_000_00, openingBankPaisa: 1_200_000_00,
};

test('setup seeds defaults, posts opening balances and persists after reopen', () => {
  const { dir, path } = tempDb();
  try {
    const db = new MobileLedgerDb(path);
    assert.equal(db.state().setupComplete, false);
    const state = db.completeSetup(setup);
    assert.equal(state.setupComplete, true);
    assert.equal(state.authenticated, true);
    assert.equal(state.shop?.shopName, 'Noor Mobile Centre');

    const brands = db.sqlite.prepare('SELECT COUNT(*) AS n FROM brands').get() as { n: number };
    const accounts = db.sqlite.prepare('SELECT COUNT(*) AS n FROM accounts').get() as { n: number };
    const categories = db.sqlite.prepare('SELECT COUNT(*) AS n FROM expense_categories').get() as { n: number };
    assert.ok(brands.n >= 11);
    assert.ok(accounts.n >= 20);
    assert.equal(categories.n, 8);

    const summary = db.dashboard('today');
    assert.equal(summary.cashInHandPaisa, setup.openingCashPaisa);
    assert.equal(summary.bankBalancePaisa, setup.openingBankPaisa);
    assert.equal(summary.todaySalesPaisa, 0);
    assert.equal(summary.inventory.total, 0);
    db.close();

    const reopened = new MobileLedgerDb(path);
    assert.equal(reopened.state().setupComplete, true);
    assert.throws(() => reopened.login('admin', 'wrong-password'), /Invalid username or password/);
    const loggedIn = reopened.login('admin', 'strong-password');
    assert.equal(loggedIn.authenticated, true);
    assert.equal(reopened.dashboard('today').cashInHandPaisa, setup.openingCashPaisa);
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('journal entries must balance in integer paisa', () => {
  const { dir, path } = tempDb();
  try {
    const db = new MobileLedgerDb(path);
    db.completeSetup({ ...setup, openingCashPaisa: 0, openingBankPaisa: 0 });
    assert.throws(
      () => db.postJournal({
        date: '2026-12-23', sourceType: 'test', description: 'Unbalanced',
        lines: [{ accountCode: '1000', debitPaisa: 1000 }, { accountCode: '3000', creditPaisa: 999 }],
      }),
      /does not balance/,
    );
    const entryId = db.postJournal({
      date: '2026-12-23', sourceType: 'test', description: 'Balanced',
      lines: [{ accountCode: '1000', debitPaisa: 2500_00 }, { accountCode: '3000', creditPaisa: 2500_00 }],
    });
    assert.ok(entryId);
    assert.equal(db.dashboard('today').cashInHandPaisa, 2500_00);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('IMEI registry blocks the same IMEI in any slot on any handset', () => {
  const { dir, path } = tempDb();
  try {
    const db = new MobileLedgerDb(path);
    db.completeSetup(setup);
    const ts = new Date().toISOString();
    const productId = randomUUID();
    db.sqlite.prepare(
      `INSERT INTO products(id,name,model,category,track_imei,created_at,updated_at)
       VALUES (?,?,?,?,1,?,?)`,
    ).run(productId, 'Galaxy A55', 'A55', 'new_mobile', ts, ts);

    const first = randomUUID();
    const second = randomUUID();
    const insertHandset = db.sqlite.prepare(
      `INSERT INTO handsets(id,product_id,imei1,imei2,status,created_at,updated_at)
       VALUES (?,?,?,?, 'in_stock',?,?)`,
    );
    insertHandset.run(first, productId, '351111111111111', '352222222222222', ts, ts);
    insertHandset.run(second, productId, '353333333333333', '354444444444444', ts, ts);

    const register = db.sqlite.prepare('INSERT INTO imei_registry(imei,handset_id,slot) VALUES (?,?,?)');
    register.run('351111111111111', first, 1);
    register.run('352222222222222', first, 2);
    // Same number reused as IMEI 2 of another handset must fail.
    assert.throws(() => register.run('351111111111111', second, 2), /UNIQUE constraint failed/);

    const results = db.globalSearch('351111');
    assert.equal(results.length, 1);
    assert.equal(results[0].kind, 'handset');
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
