import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage8-'));
  const db = new MobileLedgerDb(join(dir, 'test.db'));
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '', address: 'Lahore',
    currency: 'PKR', financialYearStart: '2026-07-01', adminUsername: 'admin',
    adminPassword: 'strong-password', openingCashPaisa: 500_000_00, openingBankPaisa: 0,
  });
  const samsung = db.listBrands().find((brand) => brand.name === 'Samsung')!;
  const phone = db.saveProduct({
    brandId: samsung.id, name: 'Galaxy A55', model: 'SM-A556E', category: 'new_mobile',
    ram: '8 GB', storage: '256 GB', color: 'Navy', condition: 'new', description: '',
    barcode: '', warrantyInfo: '1 year', trackImei: true, openingQuantity: 0, reorderLevel: 0,
    defaultPurchasePaisa: 100_000_00, defaultSellingPaisa: 120_000_00,
  });
  return { dir, db, phone };
}

function addHandset(db: MobileLedgerDb, productId: string, imei: string, cost: number, price: number) {
  return db.saveHandset({
    productId, imei1: imei, imei2: '', serialNumber: '', status: 'in_stock',
    purchasePricePaisa: cost, additionalCostPaisa: 0, sellingPricePaisa: price,
    purchaseDate: '2026-12-20', warrantyExpiry: '', notes: '',
  });
}

test('expenses post to accounts and void reverses them', () => {
  const { dir, db } = tempDb();
  try {
    const rent = db.expenseOverview().categories.find((category) => category.name === 'Shop Rent')!;
    const expense = db.createExpense({
      categoryId: rent.id, date: '2026-12-23', amountPaisa: 25_000_00,
      method: 'cash', description: 'December rent',
    });
    assert.equal(db.expenseOverview().totals.totalPaisa, 25_000_00);
    assert.equal(db.dashboard('today').totalExpensesPaisa, 25_000_00);
    assert.equal(db.accountingOverview().profitAndLoss.totalExpensesPaisa, 25_000_00);

    const category = db.saveExpenseCategory('Marketing');
    assert.equal(category.accountCode, '6200');
    assert.throws(() => db.saveExpenseCategory('marketing'), /already exists/);

    db.voidExpense(expense.id, 'Recorded in wrong month');
    assert.equal(db.expenseOverview().totals.totalPaisa, 0);
    assert.equal(db.accountingOverview().profitAndLoss.totalExpensesPaisa, 0);
    assert.equal(db.paymentOverview().accounts.find((account) => account.method === 'cash')?.balancePaisa, 500_000_00);
    assert.throws(() => db.voidExpense(expense.id, 'Again'), /already been voided/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('customer return restores inventory, refund and customer balance with inspection rule', () => {
  const { dir, db, phone } = tempDb();
  try {
    const handset = addHandset(db, phone.id, '351111111111111', 100_000_00, 120_000_00);
    const customer = db.saveCustomer({
      name: 'Ali Raza', phone: '0321-5551234', cnic: '', address: '',
      openingBalancePaisa: 0, notes: '',
    });
    const sale = db.createSale({
      customerId: customer.id, date: '2026-12-23', discountPaisa: 0, taxPaisa: 0,
      paidPaisa: 80_000_00, paymentMethod: 'cash', notes: '',
      lines: [{ productId: phone.id, handsetId: handset.id, quantity: 1, unitPricePaisa: 120_000_00 }],
    });
    assert.throws(() => db.createSaleReturn({
      saleId: sale.sale.id, date: '2026-12-23', refundPaisa: 80_000_00, method: 'cash',
      inspectionNote: '', notes: '',
      lines: [{
        productId: phone.id, handsetId: handset.id, quantity: 1,
        unitValuePaisa: 120_000_00, condition: 'in_stock',
      }],
    }), /inspection note/);

    const returned = db.createSaleReturn({
      saleId: sale.sale.id, date: '2026-12-23', refundPaisa: 80_000_00, method: 'cash',
      inspectionNote: 'Screen fault confirmed', notes: 'Faulty screen',
      lines: [{
        productId: phone.id, handsetId: handset.id, quantity: 1,
        unitValuePaisa: 120_000_00, condition: 'defective',
      }],
    });
    assert.equal(returned.returnNo, 'RET-000001');
    assert.equal(db.handsetDetail(handset.imei1)?.handset.status, 'defective');
    assert.equal(db.customerDetail(customer.id).customer.balancePaisa, 0);
    assert.equal(db.saleDetail(sale.sale.id).sale.balancePaisa, 0);
    assert.equal(db.saleDetail(sale.sale.id).sale.grossProfitPaisa, 0);
    assert.equal(db.paymentOverview().accounts.find((account) => account.method === 'cash')?.balancePaisa, 500_000_00);
    assert.equal(db.accountingOverview().trialBalance.differencePaisa, 0);
    assert.equal(db.dashboard('today').todaySalesPaisa, 0);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('supplier return reduces payable and removes handset from sellable stock', () => {
  const { dir, db, phone } = tempDb();
  try {
    const supplier = db.saveSupplier({
      name: 'Ahmed Mobiles', company: '', phone: '0300-1234567', address: '',
      openingBalancePaisa: 0, notes: '',
    });
    const purchase = db.createPurchase({
      supplierId: supplier.id, supplierInvoiceNo: 'AHM-1', date: '2026-12-23',
      discountPaisa: 0, additionalCostPaisa: 0, taxPaisa: 0,
      paidPaisa: 40_000_00, paymentMethod: 'cash', notes: '',
      lines: [{
        productId: phone.id, quantity: 1, unitPricePaisa: 100_000_00,
        imei1: '352222222222221', imei2: '', serialNumber: '',
        additionalCostPaisa: 0, sellingPricePaisa: 120_000_00,
      }],
    });
    const handset = db.listHandsets()[0];
    const returned = db.createPurchaseReturn({
      purchaseId: purchase.purchase.id, date: '2026-12-23',
      refundReceivedPaisa: 40_000_00, method: 'cash', notes: 'Dead on arrival',
      lines: [{
        productId: phone.id, handsetId: handset.id, quantity: 1,
        unitValuePaisa: 100_000_00, condition: 'returned',
      }],
    });
    assert.equal(returned.kind, 'purchase_return');
    assert.equal(db.handsetDetail(handset.imei1)?.handset.status, 'returned');
    assert.equal(db.supplierDetail(supplier.id).supplier.balancePaisa, 0);
    assert.equal(db.purchaseDetail(purchase.purchase.id).purchase.balancePaisa, 0);
    assert.equal(db.paymentOverview().accounts.find((account) => account.method === 'cash')?.balancePaisa, 500_000_00);
    assert.equal(db.accountingOverview().trialBalance.differencePaisa, 0);
    assert.equal(db.dashboard('today').todayPurchasesPaisa, 0);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('exchange swaps handsets and records difference payment and profit', () => {
  const { dir, db, phone } = tempDb();
  try {
    const oldHandset = addHandset(db, phone.id, '353333333333331', 100_000_00, 120_000_00);
    const newHandset = addHandset(db, phone.id, '354444444444441', 130_000_00, 150_000_00);
    const customer = db.saveCustomer({
      name: 'Ali Raza', phone: '0321-5551234', cnic: '', address: '',
      openingBalancePaisa: 0, notes: '',
    });
    const sale = db.createSale({
      customerId: customer.id, date: '2026-12-23', discountPaisa: 0, taxPaisa: 0,
      paidPaisa: 120_000_00, paymentMethod: 'cash', notes: '',
      lines: [{ productId: phone.id, handsetId: oldHandset.id, quantity: 1, unitPricePaisa: 120_000_00 }],
    });
    const exchange = db.createExchange({
      saleId: sale.sale.id, oldHandsetId: oldHandset.id, newHandsetId: newHandset.id,
      oldValuePaisa: 120_000_00, newPricePaisa: 150_000_00,
      paidPaisa: 30_000_00, refundPaisa: 0, method: 'cash',
      condition: 'returned', inspectionNote: '', date: '2026-12-23', notes: 'Customer upgraded',
    });
    assert.equal(exchange.kind, 'exchange');
    assert.equal(exchange.exchangeImei, newHandset.imei1);
    assert.equal(db.handsetDetail(oldHandset.imei1)?.handset.status, 'returned');
    assert.equal(db.handsetDetail(newHandset.imei1)?.handset.status, 'sold');
    assert.equal(db.customerDetail(customer.id).customer.balancePaisa, 0);
    assert.equal(db.saleDetail(sale.sale.id).sale.grossProfitPaisa, 20_000_00);
    assert.equal(db.paymentOverview().accounts.find((account) => account.method === 'cash')?.balancePaisa, 650_000_00);
    assert.equal(db.accountingOverview().trialBalance.differencePaisa, 0);
    assert.equal(db.accountingOverview().balanceSheet.differencePaisa, 0);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
