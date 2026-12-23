import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { MobileLedgerDb } from '../electron/db';

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'mobileledger-stage10-'));
  const path = join(dir, 'mobileledger.db');
  const db = new MobileLedgerDb(path);
  db.completeSetup({
    shopName: 'Noor Mobile Centre', ownerName: 'Noor', phone: '0300-1234567',
    address: 'Lahore', currency: 'PKR', financialYearStart: '2026-07-01',
    adminUsername: 'admin', adminPassword: 'strong-password',
    openingCashPaisa: 100_000_00, openingBankPaisa: 0,
  });
  return { dir, path, db };
}

test('users, roles, permissions and password reset work', () => {
  const { dir, db } = tempDb();
  try {
    const cashier = db.saveUser({
      username: 'cashier1', displayName: 'Cashier One', role: 'cashier',
      password: 'cashier-password', permissions: [], isActive: true,
    });
    assert.ok(cashier.permissions.includes('sales'));
    assert.ok(!cashier.permissions.includes('backup'));
    assert.throws(() => db.saveUser({
      username: 'cashier1', displayName: 'Duplicate', role: 'cashier',
      password: 'cashier-password', permissions: [], isActive: true,
    }), /already exists/);

    db.resetUserPassword(cashier.id, 'new-cashier-password');
    db.logout();
    const state = db.login('cashier1', 'new-cashier-password');
    assert.equal(state.user?.role, 'cashier');
    assert.throws(() => db.adminOverview(), /Only an admin/);
    assert.throws(() => db.backupOverview(), /Only an admin/);

    db.logout();
    db.login('admin', 'strong-password');
    const overview = db.adminOverview();
    assert.equal(overview.users.length, 2);
    assert.ok(overview.audit.some((entry) => entry.action === 'user_created'));
    assert.throws(() => db.saveUser({
      id: overview.currentUser!.id, username: 'admin', displayName: 'Noor',
      role: 'cashier', password: '', permissions: [], isActive: true,
    }), /own admin account/);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('shop settings and own password change persist', () => {
  const { dir, path, db } = tempDb();
  try {
    const state = db.updateShopProfile({
      shopName: 'Noor Mobiles Lahore', ownerName: 'Noor', phone: '0321-5551234',
      address: 'Hall Road, Lahore', currency: 'PKR', timezone: 'Asia/Karachi',
      financialYearStart: '2026-07-01',
    });
    assert.equal(state.shop?.shopName, 'Noor Mobiles Lahore');
    assert.throws(() => db.changeOwnPassword('wrong-password', 'new-strong-password'), /incorrect/);
    db.changeOwnPassword('strong-password', 'new-strong-password');
    db.close();

    const reopened = new MobileLedgerDb(path);
    assert.equal(reopened.state().shop?.shopName, 'Noor Mobiles Lahore');
    reopened.login('admin', 'new-strong-password');
    assert.equal(reopened.state().authenticated, true);
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validated backup restores data and invalid backup is rejected', async () => {
  const { dir, db } = tempDb();
  try {
    const samsung = db.listBrands().find((brand) => brand.name === 'Samsung')!;
    db.saveProduct({
      brandId: samsung.id, name: 'Galaxy A55', model: 'SM-A556E', category: 'new_mobile',
      ram: '8 GB', storage: '256 GB', color: 'Navy', condition: 'new', description: '',
      barcode: '', warrantyInfo: '1 year', trackImei: true, openingQuantity: 0,
      reorderLevel: 0, defaultPurchasePaisa: 100_000_00, defaultSellingPaisa: 120_000_00,
    });
    const backupPath = join(dir, 'backup.db');
    const backup = await db.createBackupAt(backupPath);
    assert.equal(backup.validated, true);
    assert.ok(existsSync(backupPath));
    assert.equal(db.backupOverview().backups.length, 1);

    db.saveBrand({ name: 'Temporary Brand' });
    assert.ok(db.listBrands().some((brand) => brand.name === 'Temporary Brand'));

    const invalidPath = join(dir, 'invalid.db');
    writeFileSync(invalidPath, 'not a database');
    await assert.rejects(() => db.restoreBackupFrom(invalidPath));

    const state = await db.restoreBackupFrom(backupPath);
    assert.equal(state.authenticated, false);
    db.login('admin', 'strong-password');
    assert.ok(!db.listBrands().some((brand) => brand.name === 'Temporary Brand'));
    assert.ok(db.inventoryOverview().products.some((product) => product.name === 'Galaxy A55'));

    db.setAutoBackup(true);
    assert.equal(db.backupOverview().autoBackup, true);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
