import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';
import type { ProductInput } from '../src/lib/types';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage2-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 0, openingBankPaisa: 0,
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

const accessory: ProductInput = {
  brandId: null, name: 'Fast Charger 25W', model: 'USB-C', category: 'accessory',
  ram: '', storage: '', color: 'White', condition: 'new', description: '',
  barcode: 'CHG-25W-001', warrantyInfo: '6 months', trackImei: false,
  openingQuantity: 20, reorderLevel: 5,
  defaultPurchasePaisa: 800_00, defaultSellingPaisa: 1_200_00,
};

test('brands can be added, renamed, deactivated and duplicates are blocked', () => {
  const { dir, db } = tempDb();
  try {
    assert.ok(db.listBrands().some((brand) => brand.name === 'Samsung'));
    const brand = db.saveBrand({ name: 'Nothing' });
    assert.equal(brand.isActive, true);
    assert.throws(() => db.saveBrand({ name: 'nothing' }), /already exists/);
    const renamed = db.saveBrand({ id: brand.id, name: 'Nothing Phone' });
    assert.equal(renamed.name, 'Nothing Phone');
    assert.equal(db.setBrandActive(brand.id, false).isActive, false);
    assert.equal(db.setBrandActive(brand.id, true).isActive, true);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('accessory opening stock creates movement, inventory journal and dashboard value', () => {
  const { dir, db } = tempDb();
  try {
    const product = db.saveProduct(accessory);
    assert.equal(product.quantityOnHand, 20);
    assert.equal(product.stockValuePaisa, 20 * 800_00);
    assert.equal(product.estimatedSellingValuePaisa, 20 * 1_200_00);
    assert.equal(accountBalance(db, '1200'), 20 * 800_00);
    assert.equal(accountBalance(db, '3000'), -20 * 800_00);

    const overview = db.inventoryOverview();
    assert.equal(overview.totals.accessoryUnits, 20);
    assert.equal(overview.totals.stockValuePaisa, 20 * 800_00);
    assert.equal(overview.movements[0].kind, 'opening');
    assert.equal(db.dashboard('today').inventory.purchaseValuePaisa, 20 * 800_00);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('products validate barcode and IMEI quantity, and can be edited/deactivated', () => {
  const { dir, db } = tempDb();
  try {
    const samsung = db.listBrands().find((brand) => brand.name === 'Samsung')!;
    const phone = db.saveProduct({
      brandId: samsung.id, name: 'Galaxy A55', model: 'SM-A556E', category: 'new_mobile',
      ram: '8 GB', storage: '256 GB', color: 'Awesome Navy', condition: 'new',
      description: '', barcode: 'GALAXY-A55-256', warrantyInfo: '1 year',
      trackImei: true, openingQuantity: 0, reorderLevel: 0,
      defaultPurchasePaisa: 110_000_00, defaultSellingPaisa: 125_000_00,
    });
    assert.equal(phone.brandName, 'Samsung');
    assert.equal(phone.availableHandsets, 0);

    assert.throws(
      () => db.saveProduct({ ...accessory, barcode: 'GALAXY-A55-256' }),
      /already used/,
    );
    assert.throws(
      () => db.saveProduct({ ...accessory, name: 'Galaxy Clone', barcode: '', category: 'new_mobile', trackImei: true, openingQuantity: 3 }),
      /individual handsets/,
    );

    const edited = db.saveProduct({
      id: phone.id, brandId: samsung.id, name: 'Galaxy A55 5G', model: 'SM-A556E',
      category: 'new_mobile', ram: '8 GB', storage: '256 GB', color: 'Awesome Iceblue',
      condition: 'new', description: '', barcode: 'GALAXY-A55-256', warrantyInfo: '1 year',
      trackImei: true, openingQuantity: 0, reorderLevel: 0,
      defaultPurchasePaisa: 108_000_00, defaultSellingPaisa: 124_000_00,
    });
    assert.equal(edited.name, 'Galaxy A55 5G');
    assert.equal(db.setProductActive(phone.id, false).isActive, false);
    assert.equal(db.inventoryOverview().totals.productCount, 0);
    assert.equal(db.setProductActive(phone.id, true).isActive, true);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stock adjustments update quantity, movements and inventory accounting safely', () => {
  const { dir, db } = tempDb();
  try {
    const product = db.saveProduct({ ...accessory, openingQuantity: 10, reorderLevel: 12 });
    assert.equal(db.inventoryOverview().totals.lowStockCount, 1);

    const increased = db.adjustStock({
      productId: product.id, quantityDelta: 5, reason: 'correction_in', note: 'Found in drawer',
    });
    assert.equal(increased.quantityOnHand, 15);
    assert.equal(accountBalance(db, '1200'), 15 * 800_00);
    assert.equal(accountBalance(db, '5000'), -5 * 800_00);

    const damaged = db.adjustStock({
      productId: product.id, quantityDelta: -2, reason: 'damaged', note: 'Broken pins',
    });
    assert.equal(damaged.quantityOnHand, 13);
    assert.equal(accountBalance(db, '1200'), 13 * 800_00);
    assert.equal(accountBalance(db, '5000'), -3 * 800_00);

    assert.throws(
      () => db.adjustStock({ productId: product.id, quantityDelta: -99, reason: 'correction_out', note: '' }),
      /would make stock negative/,
    );
    assert.throws(
      () => db.adjustStock({ productId: product.id, quantityDelta: 1, reason: 'damaged', note: '' }),
      /negative quantity/,
    );
    assert.equal(db.inventoryOverview().movements.length, 3);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
