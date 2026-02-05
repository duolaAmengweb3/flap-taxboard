import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'tokens.db');
const db = new Database(DB_PATH);

console.log('=== Recalculating Beneficiary Tax ===');

// 重置所有 beneficiary 的税费
db.prepare(`UPDATE address_stats SET total_tax_received = '0'`).run();

// 获取所有有 beneficiary 和 tax_rate 的代币
const taxTokens = db.prepare(`
  SELECT address, tax_rate, total_volume, beneficiary
  FROM tokens
  WHERE tax_rate > 0
    AND beneficiary != ''
    AND beneficiary != '0x0000000000000000000000000000000000000000'
`).all() as Array<{
  address: string;
  tax_rate: number;
  total_volume: string;
  beneficiary: string;
}>;

console.log('Found', taxTokens.length, 'tax tokens with beneficiary');

// 按 beneficiary 汇总
const beneficiaryTax = new Map<string, bigint>();

for (const t of taxTokens) {
  const volume = BigInt(t.total_volume || '0');
  const taxRate = BigInt(t.tax_rate);
  const tax = (volume * taxRate) / BigInt(10000);

  const addr = t.beneficiary.toLowerCase();
  const current = beneficiaryTax.get(addr) || BigInt(0);
  beneficiaryTax.set(addr, current + tax);
}

// 更新数据库
const updateStmt = db.prepare('UPDATE address_stats SET total_tax_received = ? WHERE address = ?');

for (const [addr, tax] of beneficiaryTax) {
  updateStmt.run(tax.toString(), addr);
  console.log(addr.slice(0,10) + '...:', (Number(tax) / 1e18).toFixed(6), 'BNB');
}

console.log('\nDone! Recalculated tax for', beneficiaryTax.size, 'beneficiaries');

db.close();
