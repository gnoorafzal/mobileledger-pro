import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';
import type { PurchaseInput } from '../src/lib/types';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage4-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 500_000_00, openingBankPaisa: 0,
  });
  const samsung = db.listBrands().find((brand) => brand.name === 'Samsung')!;
  const phone = db.saveProduct({
    brandId: samsung.id, name: 'Galaxy A55', model: 'SM-A556E', category: 'new_mobile',
    ram: '8 GB', storage: '256 GB', color: 'Awesome Navy', condition: 'new',
    description: '', barcode: '', warrantyInfo: '1 year', trackImei: true,
    openingQuantity: 0, reorderLevel: 0,
    defaultPurchasePaisa: 110_000_00, defaultSellingPaisa: 125_000_00,
  });
  const charger = db.saveProduct({
    brandId: null, name: 'Fast Charger 25W', model: 'USB-C', category: 'accessory',
    ram: '', storage: '', color: 'White', condition: 'new', description: '', barcode: '',
    warrantyInfo: '6 months', trackImei: false, openingQuantity: 10, reorderLevel: 5,
    defaultPurchasePaisa: 800_00, defaultSellingPaisa: 1_200_00,
  });
  const supplier = db.saveSupplier({
    name: 'Ahmed Mobiles', company: 'Ahmed Trading', phone: '0300-1234567',
    address: 'Hall Road, Lahore', openingBalancePaisa: 50_000_00, notes: '',
  });
  return { dir, db, phone, charger, supplier };
}

function accountBalance(db: MobileLedgerDb, code: string): number {
  const row = db.sqlite.prepare(
    `SELECT COALESCE(SUM(jl.debit_paisa-jl.credit_paisa),0) AS balance
     FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code=?`,
  ).get(code) as { balance: number };
  return row.balance;
}

function purchaseInput(ids: { supplierId: string; phoneId: string; chargerId: string }): PurchaseInput {
  return {
    supplierId: ids.supplierId,
    supplierInvoiceNo: 'AHM-7781',
    date: '2026-12-23',
    discountPaisa: 9_000_00,
    additionalCostPaisa: 5_000_00,
    taxPaisa: 0,
    paidPaisa: 100_000_00,
    paymentMethod: 'cash',
    notes: '',
    lines: [
      {
        productId: ids.phoneId, quantity: 1, unitPricePaisa: 100_000_00,
        imei1: '351111111111111', imei2: '351111111111112', serialNumber: 'A55-001',
        additionalCostPaisa: 0, sellingPricePaisa: 118_000_00,
      },
      {
        productId: ids.phoneId, quantity: 1, unitPricePaisa: 110_000_00,
        imei1: '352222222222221', imei2: '', serialNumber: 'A55-002',
        additionalCostPaisa: 0, sellingPricePaisa: 126_000_00,
      },
      {
        productId: ids.chargerId, quantity: 10, unitPricePaisa: 900_00,
        imei1: '', imei2: '', serialNumber: '', additionalCostPaisa: 0, sellingPricePaisa: 0,
      },
    ],
  };
}

test('purchase invoice creates handsets, accessory stock, journals and supplier balance', () => {
  const { dir, db, phone, charger, supplier } = tempDb();
  try {
    const detail = db.createPurchase(purchaseInput({
      supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id,
    }));
    assert.equal(detail.purchase.invoiceNo, 'PUR-000001');
    assert.equal(detail.purchase.subtotalPaisa, 219_000_00);
    assert.equal(detail.purchase.totalPaisa, 215_000_00);
    assert.equal(detail.purchase.paidPaisa, 100_000_00);
    assert.equal(detail.purchase.balancePaisa, 115_000_00);
    assert.equal(detail.items.length, 3);
    assert.equal(detail.purchase.handsetCount, 2);

    const handsets = db.listHandsets();
    assert.equal(handsets.length, 2);
    assert.ok(handsets.every((handset) => handset.status === 'in_stock'
      && handset.supplierId === supplier.id && handset.purchaseId === detail.purchase.id));
    const accessory = db.inventoryOverview().products.find((product) => product.id === charger.id)!;
    assert.equal(accessory.quantityOnHand, 20);
    const landedTotal = handsets.reduce((sum, handset) => sum + handset.totalCostPaisa, 0)
      + ((accessory.avgCostPaisa * 20) - 8_000_00);
    assert.ok(Math.abs(landedTotal - 215_000_00) <= 20, `landed total ${landedTotal}`);

    assert.equal(accountBalance(db, '1200'), 223_000_00); // opening chargers 8,000 + purchase 215,000
    assert.equal(accountBalance(db, '2000'), -165_000_00); // opening 50,000 + purchase 215,000 - paid 100,000
    assert.equal(accountBalance(db, '1000'), 400_000_00);
    assert.equal(db.supplierDetail(supplier.id).supplier.balancePaisa, 165_000_00);
    assert.equal(db.dashboard('today').supplierPayablesPaisa, 165_000_00);
    assert.equal(db.dashboard('today').todayPurchasesPaisa, 215_000_00);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('supplier payments allocate to invoices and ledger running balance reconciles', () => {
  const { dir, db, phone, charger, supplier } = tempDb();
  try {
    const detail = db.createPurchase(purchaseInput({
      supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id,
    }));
    const afterPayment = db.paySupplier({
      supplierId: supplier.id, amountPaisa: 65_000_00, method: 'bank',
      date: '2026-12-23', reference: 'TXN-123', notes: 'Partial payment',
    });
    assert.equal(afterPayment.balancePaisa, 100_000_00);
    assert.equal(db.purchaseDetail(detail.purchase.id).purchase.paidPaisa, 165_000_00);
    assert.equal(db.purchaseDetail(detail.purchase.id).purchase.balancePaisa, 50_000_00);
    assert.equal(accountBalance(db, '2000'), -100_000_00);
    assert.equal(accountBalance(db, '1010'), -65_000_00);

    const ledger = db.supplierDetail(supplier.id).ledger;
    assert.equal(ledger.length, 4); // opening, purchase, purchase payment, supplier payment
    assert.equal(ledger[0].balancePaisa, 100_000_00);
    assert.ok(ledger.some((entry) => entry.kind === 'purchase' && entry.creditPaisa === 215_000_00));
    assert.ok(ledger.some((entry) => entry.kind === 'payment' && entry.debitPaisa === 65_000_00));

    assert.throws(() => db.paySupplier({
      supplierId: supplier.id, amountPaisa: 100_001_00, method: 'cash',
      date: '2026-12-23', reference: '', notes: '',
    }), /greater than the supplier balance/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('duplicate IMEI rolls back the whole purchase with no partial stock or journal', () => {
  const { dir, db, phone, charger, supplier } = tempDb();
  try {
    db.createPurchase(purchaseInput({ supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id }));
    const inventoryBefore = accountBalance(db, '1200');
    const chargerBefore = db.inventoryOverview().products.find((product) => product.id === charger.id)!;

    const duplicate = purchaseInput({ supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id });
    duplicate.lines[0].imei1 = '359999999999991';
    duplicate.lines[0].imei2 = '351111111111111'; // already registered
    duplicate.lines[1].imei1 = '359999999999992';
    assert.throws(() => db.createPurchase(duplicate), /already registered/);

    assert.equal(db.listPurchases().length, 1);
    assert.equal(db.listHandsets().length, 2);
    assert.equal(accountBalance(db, '1200'), inventoryBefore);
    assert.equal(
      db.inventoryOverview().products.find((product) => product.id === charger.id)!.quantityOnHand,
      chargerBefore.quantityOnHand,
    );

    const overpaid = purchaseInput({ supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id });
    overpaid.lines[0].imei1 = '353333333333331'; overpaid.lines[0].imei2 = '';
    overpaid.lines[1].imei1 = '354444444444441';
    overpaid.paidPaisa = 999_000_00;
    assert.throws(() => db.createPurchase(overpaid), /greater than the purchase total/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('supplier duplicate and opening-balance lock are enforced', () => {
  const { dir, db, phone, charger, supplier } = tempDb();
  try {
    assert.throws(() => db.saveSupplier({
      name: 'ahmed mobiles', company: '', phone: '', address: '', openingBalancePaisa: 0, notes: '',
    }), /already exists/);
    db.createPurchase(purchaseInput({ supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id }));
    assert.throws(() => db.saveSupplier({
      id: supplier.id, name: supplier.name, company: supplier.company, phone: supplier.phone,
      address: supplier.address, openingBalancePaisa: 0, notes: '',
    }), /Opening balance is locked/);
    assert.equal(db.setSupplierActive(supplier.id, false).isActive, false);
    assert.throws(() => db.createPurchase(purchaseInput({
      supplierId: supplier.id, phoneId: phone.id, chargerId: charger.id,
    })), /inactive/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
