import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage9-'));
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
    barcode: '', warrantyInfo: '1 year', trackImei: true, openingQuantity: 0, reorderLevel: 1,
    defaultPurchasePaisa: 100_000_00, defaultSellingPaisa: 120_000_00,
  });
  return { dir, db, phone };
}

test('report totals, brand sales, balances and low stock come from real data', () => {
  const { dir, db, phone } = tempDb();
  try {
    const handset = db.saveHandset({
      productId: phone.id, imei1: '351111111111111', imei2: '', serialNumber: '',
      status: 'in_stock', purchasePricePaisa: 100_000_00, additionalCostPaisa: 0,
      sellingPricePaisa: 120_000_00, purchaseDate: '2026-12-20', warrantyExpiry: '', notes: '',
    });
    const customer = db.saveCustomer({
      name: 'Ali Raza', phone: '0321-5551234', cnic: '', address: '',
      openingBalancePaisa: 0, notes: '',
    });
    db.createSale({
      customerId: customer.id, date: '2026-12-23', discountPaisa: 0, taxPaisa: 0,
      paidPaisa: 100_000_00, paymentMethod: 'cash', notes: '',
      lines: [{ productId: phone.id, handsetId: handset.id, quantity: 1, unitPricePaisa: 120_000_00 }],
    });
    const rent = db.expenseOverview().categories.find((category) => category.name === 'Shop Rent')!;
    db.createExpense({
      categoryId: rent.id, date: '2026-12-23', amountPaisa: 5_000_00,
      method: 'cash', description: 'Rent share',
    });

    const report = db.reportOverview('2026-12-01', '2026-12-31');
    assert.equal(report.totals.salesPaisa, 120_000_00);
    assert.equal(report.totals.grossProfitPaisa, 20_000_00);
    assert.equal(report.totals.expensesPaisa, 5_000_00);
    assert.equal(report.totals.netProfitPaisa, 15_000_00);
    assert.equal(report.totals.receivablePaisa, 20_000_00);
    assert.equal(report.brandSales[0].label, 'Samsung');
    assert.equal(report.brandSales[0].profitPaisa, 20_000_00);
    assert.equal(report.customerBalances[0].amountPaisa, 20_000_00);
    assert.ok(report.lowStock.some((row) => row.label.includes('Galaxy A55')));
    assert.ok(report.daily.some((row) => row.date === '2026-12-23' && row.salesPaisa === 120_000_00));
    assert.throws(() => db.reportOverview('2026-12-31', '2026-12-01'), /start date/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('warranty tracks expiry and claim status', () => {
  const { dir, db, phone } = tempDb();
  try {
    const handset = db.saveHandset({
      productId: phone.id, imei1: '352222222222221', imei2: '', serialNumber: '',
      status: 'in_stock', purchasePricePaisa: 100_000_00, additionalCostPaisa: 0,
      sellingPricePaisa: 120_000_00, purchaseDate: '2026-12-20', warrantyExpiry: '', notes: '',
    });
    const warranty = db.createWarranty({
      handsetId: handset.id, imei: '', provider: 'Samsung Pakistan',
      startDate: '2026-12-23', expiryDate: '2027-12-23', notes: 'Official warranty',
    });
    assert.equal(warranty.imei, handset.imei1);
    assert.equal(warranty.status, 'active');
    assert.ok(warranty.daysRemaining > 300);
    assert.equal(db.handsetDetail(handset.imei1)?.handset.warrantyExpiry, '2027-12-23');
    assert.equal(db.warrantyRepairOverview().totals.activeWarranties, 1);

    const claimed = db.setWarrantyStatus(warranty.id, 'claimed');
    assert.equal(claimed.status, 'claimed');
    assert.throws(() => db.createWarranty({
      imei: '353333333333331', provider: '', startDate: '2026-12-23',
      expiryDate: '2026-12-01', notes: '',
    }), /expiry cannot be before/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('repair advance and delivery record income and restore handset status', () => {
  const { dir, db, phone } = tempDb();
  try {
    const handset = db.saveHandset({
      productId: phone.id, imei1: '354444444444441', imei2: '', serialNumber: '',
      status: 'defective', purchasePricePaisa: 100_000_00, additionalCostPaisa: 0,
      sellingPricePaisa: 120_000_00, purchaseDate: '2026-12-20', warrantyExpiry: '', notes: '',
    });
    const repair = db.createRepair({
      customerName: 'Usman Tariq', customerPhone: '0300-9998888',
      handsetId: handset.id, imei: '', device: '', problem: 'Screen broken',
      technician: 'Bilal', estimatedCostPaisa: 8_000_00, advancePaisa: 3_000_00,
      method: 'cash', receivedDate: '2026-12-23', deliveryDate: '2026-12-25', notes: '',
    });
    assert.equal(repair.jobNo, 'JOB-000001');
    assert.equal(repair.balancePaisa, 5_000_00);
    assert.equal(db.handsetDetail(handset.imei1)?.handset.status, 'under_repair');
    assert.equal(db.paymentOverview().accounts.find((account) => account.method === 'cash')?.balancePaisa, 503_000_00);

    const ready = db.updateRepair(repair.id, {
      status: 'ready', technician: 'Bilal', finalCostPaisa: 8_000_00,
      additionalPaidPaisa: 0, method: 'cash', deliveryDate: '2026-12-25', notes: 'Screen replaced',
    });
    assert.equal(ready.status, 'ready');

    const delivered = db.updateRepair(repair.id, {
      status: 'delivered', technician: 'Bilal', finalCostPaisa: 8_000_00,
      additionalPaidPaisa: 5_000_00, method: 'cash', deliveryDate: '2026-12-25', notes: 'Delivered',
    });
    assert.equal(delivered.balancePaisa, 0);
    assert.equal(db.handsetDetail(handset.imei1)?.handset.status, 'defective');
    assert.equal(db.paymentOverview().accounts.find((account) => account.method === 'cash')?.balancePaisa, 508_000_00);
    const accounting = db.accountingOverview('2026-12-01', '2026-12-31');
    assert.equal(accounting.profitAndLoss.income.find((line) => line.code === '4030')?.amountPaisa, 8_000_00);
    assert.equal(accounting.trialBalance.differencePaisa, 0);
    assert.equal(db.warrantyRepairOverview().totals.repairIncomePaisa, 8_000_00);
    assert.throws(() => db.updateRepair(repair.id, {
      status: 'ready', technician: '', finalCostPaisa: 0, additionalPaidPaisa: 0,
      method: 'cash', deliveryDate: '', notes: '',
    }), /already delivered/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
