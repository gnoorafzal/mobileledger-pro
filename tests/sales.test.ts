import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';
import type { SaleInput } from '../src/lib/types';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage5-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '0300-0000000', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 0, openingBankPaisa: 0,
  });
  const samsung = db.listBrands().find((brand) => brand.name === 'Samsung')!;
  const phone = db.saveProduct({
    brandId: samsung.id, name: 'Galaxy A55', model: 'SM-A556E', category: 'new_mobile',
    ram: '8 GB', storage: '256 GB', color: 'Awesome Navy', condition: 'new',
    description: '', barcode: '', warrantyInfo: '1 year', trackImei: true,
    openingQuantity: 0, reorderLevel: 0,
    defaultPurchasePaisa: 110_000_00, defaultSellingPaisa: 124_000_00,
  });
  const handset = db.saveHandset({
    productId: phone.id, imei1: '351234567890123', imei2: '351234567890124',
    serialNumber: 'R5CX123ABC', status: 'in_stock',
    purchasePricePaisa: 108_000_00, additionalCostPaisa: 1_500_00,
    sellingPricePaisa: 124_000_00, purchaseDate: '2026-12-20',
    warrantyExpiry: '2027-12-20', notes: '',
  });
  const charger = db.saveProduct({
    brandId: null, name: 'Fast Charger 25W', model: 'USB-C', category: 'accessory',
    ram: '', storage: '', color: 'White', condition: 'new', description: '', barcode: '',
    warrantyInfo: '6 months', trackImei: false, openingQuantity: 20, reorderLevel: 5,
    defaultPurchasePaisa: 800_00, defaultSellingPaisa: 1_200_00,
  });
  const customer = db.saveCustomer({
    name: 'Ali Raza', phone: '0321-5551234', cnic: '', address: 'Lahore',
    openingBalancePaisa: 20_000_00, notes: '',
  });
  return { dir, db, phone, handset, charger, customer };
}

function accountBalance(db: MobileLedgerDb, code: string): number {
  const row = db.sqlite.prepare(
    `SELECT COALESCE(SUM(jl.debit_paisa-jl.credit_paisa),0) AS balance
     FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code=?`,
  ).get(code) as { balance: number };
  return row.balance;
}

function saleInput(ids: { customerId: string | null; phoneId: string; handsetId: string; chargerId: string }): SaleInput {
  return {
    customerId: ids.customerId,
    date: '2026-12-23',
    discountPaisa: 1_400_00,
    taxPaisa: 1_000_00,
    paidPaisa: 100_000_00,
    paymentMethod: 'cash',
    notes: '',
    lines: [
      { productId: ids.phoneId, handsetId: ids.handsetId, quantity: 1, unitPricePaisa: 124_000_00 },
      { productId: ids.chargerId, quantity: 2, unitPricePaisa: 1_200_00 },
    ],
  };
}

test('POS sale sells exact IMEI, decrements accessories and posts profit journals', () => {
  const { dir, db, phone, handset, charger, customer } = tempDb();
  try {
    const detail = db.createSale(saleInput({
      customerId: customer.id, phoneId: phone.id, handsetId: handset.id, chargerId: charger.id,
    }));
    assert.equal(detail.sale.invoiceNo, 'INV-000001');
    assert.equal(detail.sale.subtotalPaisa, 126_400_00);
    assert.equal(detail.sale.totalPaisa, 126_000_00);
    assert.equal(detail.sale.costPaisa, 111_100_00);
    assert.equal(detail.sale.grossProfitPaisa, 13_900_00);
    assert.equal(detail.sale.balancePaisa, 26_000_00);
    assert.equal(detail.items[0].imei1, handset.imei1);
    assert.equal(detail.shop?.shopName, 'Noor Mobile Centre');

    assert.equal(db.handsetDetail(handset.imei1)?.handset.status, 'sold');
    assert.ok(db.handsetDetail(handset.imei1)?.history.some((event) => event.kind === 'handset_sold'));
    assert.equal(db.inventoryOverview().products.find((product) => product.id === charger.id)?.quantityOnHand, 18);
    assert.equal(db.customerDetail(customer.id).customer.balancePaisa, 46_000_00);

    assert.equal(accountBalance(db, '1100'), 46_000_00);
    assert.equal(accountBalance(db, '1000'), 100_000_00);
    assert.equal(accountBalance(db, '4000'), -125_000_00);
    assert.equal(accountBalance(db, '2100'), -1_000_00);
    assert.equal(accountBalance(db, '5000'), 111_100_00);
    assert.equal(accountBalance(db, '1200'), 14_400_00);

    const dashboard = db.dashboard('today');
    assert.equal(dashboard.todaySalesPaisa, 126_000_00);
    assert.equal(dashboard.todayGrossProfitPaisa, 13_900_00);
    assert.equal(dashboard.customerReceivablesPaisa, 46_000_00);
    assert.deepEqual(dashboard.outstandingCustomers, [{ customer: 'Ali Raza', balancePaisa: 46_000_00 }]);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('customer receipt allocates to sale and ledger reconciles', () => {
  const { dir, db, phone, handset, charger, customer } = tempDb();
  try {
    const detail = db.createSale(saleInput({
      customerId: customer.id, phoneId: phone.id, handsetId: handset.id, chargerId: charger.id,
    }));
    const afterReceipt = db.receiveCustomerPayment({
      customerId: customer.id, saleId: detail.sale.id, amountPaisa: 26_000_00,
      method: 'easypaisa', date: '2026-12-23', reference: 'EP-123', notes: 'Balance cleared',
    });
    assert.equal(afterReceipt.balancePaisa, 20_000_00); // opening balance remains
    assert.equal(db.saleDetail(detail.sale.id).sale.balancePaisa, 0);
    assert.equal(accountBalance(db, '1100'), 20_000_00);
    assert.equal(accountBalance(db, '1020'), 26_000_00);

    const ledger = db.customerDetail(customer.id).ledger;
    assert.equal(ledger.length, 4); // opening, sale, sale receipt, balance receipt
    assert.equal(ledger[0].balancePaisa, 20_000_00);
    assert.throws(() => db.receiveCustomerPayment({
      customerId: customer.id, amountPaisa: 20_001_00, method: 'cash',
      date: '2026-12-23', reference: '', notes: '',
    }), /greater than the customer balance/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sold IMEI cannot be resold and invalid sales roll back', () => {
  const { dir, db, phone, handset, charger, customer } = tempDb();
  try {
    assert.throws(() => db.createSale(saleInput({
      customerId: null, phoneId: phone.id, handsetId: handset.id, chargerId: charger.id,
    })), /Choose a customer/);
    assert.equal(db.listSales().length, 0);
    assert.equal(db.handsetDetail(handset.imei1)?.handset.status, 'in_stock');

    const overstock = saleInput({
      customerId: customer.id, phoneId: phone.id, handsetId: handset.id, chargerId: charger.id,
    });
    overstock.lines[1].quantity = 99;
    assert.throws(() => db.createSale(overstock), /Only 20 unit/);
    assert.equal(db.listSales().length, 0);

    db.createSale(saleInput({
      customerId: customer.id, phoneId: phone.id, handsetId: handset.id, chargerId: charger.id,
    }));
    assert.throws(() => db.createSale(saleInput({
      customerId: customer.id, phoneId: phone.id, handsetId: handset.id, chargerId: charger.id,
    })), /cannot be sold/);
    assert.equal(db.listSales().length, 1);
    assert.equal(db.inventoryOverview().products.find((product) => product.id === charger.id)?.quantityOnHand, 18);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('customer duplicate phone is blocked', () => {
  const { dir, db, customer } = tempDb();
  try {
    assert.throws(() => db.saveCustomer({
      name: 'Another Ali', phone: customer.phone, cnic: '', address: '',
      openingBalancePaisa: 0, notes: '',
    }), /already exists/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
