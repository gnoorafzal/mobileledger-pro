import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';
import type { HandsetInput } from '../src/lib/types';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage3-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 0, openingBankPaisa: 0,
  });
  const samsung = db.listBrands().find((brand) => brand.name === 'Samsung')!;
  const phone = db.saveProduct({
    brandId: samsung.id, name: 'Galaxy A55', model: 'SM-A556E', category: 'new_mobile',
    ram: '8 GB', storage: '256 GB', color: 'Awesome Navy', condition: 'new',
    description: '', barcode: '', warrantyInfo: '1 year', trackImei: true,
    openingQuantity: 0, reorderLevel: 0,
    defaultPurchasePaisa: 110_000_00, defaultSellingPaisa: 125_000_00,
  });
  return { dir, db, phone };
}

function accountBalance(db: MobileLedgerDb, code: string): number {
  const row = db.sqlite.prepare(
    `SELECT COALESCE(SUM(jl.debit_paisa-jl.credit_paisa),0) AS balance
     FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code=?`,
  ).get(code) as { balance: number };
  return row.balance;
}

function handsetInput(productId: string, overrides: Partial<HandsetInput> = {}): HandsetInput {
  return {
    productId,
    imei1: '351234567890123',
    imei2: '351234567890124',
    serialNumber: 'R5CX123ABC',
    status: 'in_stock',
    purchasePricePaisa: 108_000_00,
    additionalCostPaisa: 1_500_00,
    sellingPricePaisa: 124_000_00,
    purchaseDate: '2026-12-20',
    warrantyExpiry: '2027-12-20',
    notes: 'Box and cable included',
    ...overrides,
  };
}

test('registering an opening handset updates inventory, accounts, dashboard and history', () => {
  const { dir, db, phone } = tempDb();
  try {
    const handset = db.saveHandset(handsetInput(phone.id));
    assert.equal(handset.totalCostPaisa, 109_500_00);
    assert.equal(handset.expectedProfitPaisa, 14_500_00);
    assert.equal(accountBalance(db, '1200'), 109_500_00);
    assert.equal(accountBalance(db, '3000'), -109_500_00);

    const overview = db.handsetOverview();
    assert.equal(overview.totals.total, 1);
    assert.equal(overview.totals.inStock, 1);
    assert.equal(overview.totals.stockValuePaisa, 109_500_00);
    assert.equal(db.inventoryOverview().products[0].availableHandsets, 1);
    assert.equal(db.dashboard('today').inventory.available, 1);
    assert.equal(db.dashboard('today').inventory.purchaseValuePaisa, 109_500_00);

    const detail = db.handsetDetail('351234567890124');
    assert.equal(detail?.handset.id, handset.id);
    assert.ok(detail?.history.some((event) => event.kind === 'handset_created'));
    assert.equal(db.handsetDetail('R5CX123')?.handset.id, handset.id);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('IMEI validation blocks invalid, identical and cross-slot duplicate numbers', () => {
  const { dir, db, phone } = tempDb();
  try {
    db.saveHandset(handsetInput(phone.id));
    assert.throws(
      () => db.saveHandset(handsetInput(phone.id, { imei1: '12345', imei2: '' })),
      /14 to 17 digits/,
    );
    assert.throws(
      () => db.saveHandset(handsetInput(phone.id, { imei1: '359999999999991', imei2: '359999999999991' })),
      /cannot be the same/,
    );
    assert.throws(
      () => db.saveHandset(handsetInput(phone.id, { imei1: '359999999999992', imei2: '351234567890123' })),
      /already registered/,
    );
    assert.throws(
      () => db.saveHandset(handsetInput(phone.id, { imei1: '359999999999993', imei2: '', status: 'sold' })),
      /cannot start as sold/,
    );

    const accessory = db.saveProduct({
      brandId: null, name: 'Charger', model: '', category: 'accessory', ram: '', storage: '',
      color: '', condition: 'new', description: '', barcode: '', warrantyInfo: '',
      trackImei: false, openingQuantity: 0, reorderLevel: 0,
      defaultPurchasePaisa: 0, defaultSellingPaisa: 0,
    });
    assert.throws(
      () => db.saveHandset(handsetInput(accessory.id, { imei1: '359999999999994', imei2: '' })),
      /quantity-tracked/,
    );
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('handset lifecycle transitions are controlled and recorded in history', () => {
  const { dir, db, phone } = tempDb();
  try {
    const handset = db.saveHandset(handsetInput(phone.id));
    assert.equal(db.setHandsetStatus({ id: handset.id, status: 'reserved', note: 'Customer will collect tomorrow' }).status, 'reserved');
    assert.equal(db.setHandsetStatus({ id: handset.id, status: 'in_stock', note: 'Reservation cancelled' }).status, 'in_stock');
    assert.throws(
      () => db.setHandsetStatus({ id: handset.id, status: 'sold', note: '' }),
      /only through Sales & POS/,
    );
    assert.equal(db.setHandsetStatus({ id: handset.id, status: 'defective', note: 'Speaker fault found' }).status, 'defective');
    assert.throws(
      () => db.setHandsetStatus({ id: handset.id, status: 'in_stock', note: '' }),
      /inspection note/,
    );
    assert.equal(db.setHandsetStatus({ id: handset.id, status: 'under_repair', note: 'Sent to technician' }).status, 'under_repair');
    assert.equal(db.setHandsetStatus({ id: handset.id, status: 'in_stock', note: 'Repaired and fully tested' }).status, 'in_stock');

    const detail = db.handsetDetail(handset.imei1);
    const statusEvents = detail?.history.filter((event) => event.kind === 'handset_status_changed') ?? [];
    assert.equal(statusEvents.length, 5);
    assert.ok(statusEvents.some((event) => event.description.includes('Repaired and fully tested')));
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('editing IMEI and cost keeps registry and inventory account reconciled', () => {
  const { dir, db, phone } = tempDb();
  try {
    const first = db.saveHandset(handsetInput(phone.id));
    const second = db.saveHandset(handsetInput(phone.id, {
      imei1: '352222222222221', imei2: '', serialNumber: 'SECOND1',
    }));

    assert.throws(
      () => db.saveHandset(handsetInput(phone.id, {
        id: second.id, imei1: first.imei2, imei2: '', serialNumber: 'SECOND1',
      })),
      /already registered/,
    );

    const edited = db.saveHandset(handsetInput(phone.id, {
      id: first.id,
      imei1: '353333333333331',
      imei2: '353333333333332',
      purchasePricePaisa: 110_000_00,
      additionalCostPaisa: 1_500_00,
    }));
    assert.equal(edited.imei1, '353333333333331');
    assert.equal(db.handsetDetail(first.imei1), null);
    assert.equal(db.handsetDetail('353333333333332')?.handset.id, first.id);
    // Two handsets: edited cost 111,500 + second cost 109,500.
    assert.equal(accountBalance(db, '1200'), 221_000_00);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
