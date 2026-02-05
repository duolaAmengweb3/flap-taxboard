import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'tokens.db');
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const MIN_VALID_ADDRESS = BigInt('0x1000000000000000000000000000000000000');

// 已知的 quote token 地址 (不是 beneficiary)
const KNOWN_QUOTE_TOKENS = new Set([
  '0x55d398326f99059ff775485246999027b3197955', // USDT on BSC
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c', // WBNB
  '0xe9e7cea3dedca5984780bafc599bd69add087d56', // BUSD
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', // USDC
  '0x2170ed0880ac9a755fd29b2688956bd959f933f8', // ETH on BSC
]);

console.log('Opening database:', DB_PATH);
const db = new Database(DB_PATH);

// 查找无效地址
const allAddresses = db.prepare(`
  SELECT address FROM address_stats
`).all() as { address: string }[];

const toDelete: string[] = [];

for (const row of allAddresses) {
  const addr = row.address?.toLowerCase();
  if (!addr || addr === ZERO_ADDRESS) {
    toDelete.push(row.address);
    continue;
  }

  // 检查是否是 quote token
  if (KNOWN_QUOTE_TOKENS.has(addr)) {
    toDelete.push(row.address);
    continue;
  }

  try {
    const addrNum = BigInt(addr);
    if (addrNum < MIN_VALID_ADDRESS) {
      toDelete.push(row.address);
    }
  } catch {
    toDelete.push(row.address);
  }
}

console.log(`Found ${toDelete.length} invalid addresses to delete:`, toDelete);

if (toDelete.length > 0) {
  const deleteStats = db.prepare('DELETE FROM address_stats WHERE address = ?');
  const deleteTokens = db.prepare('DELETE FROM address_tokens WHERE address = ?');
  const clearBeneficiary = db.prepare('UPDATE tokens SET beneficiary = ? WHERE beneficiary = ?');

  for (const addr of toDelete) {
    console.log(`Deleting: ${addr}`);
    deleteStats.run(addr);
    deleteTokens.run(addr);
    clearBeneficiary.run('', addr);
  }

  console.log('Cleanup complete!');
} else {
  console.log('No invalid addresses found.');
}

// 显示剩余的有效地址
const remaining = db.prepare('SELECT address, token_count FROM address_stats ORDER BY token_count DESC').all() as { address: string; token_count: number }[];
console.log(`\nRemaining valid addresses: ${remaining.length}`);
for (const r of remaining.slice(0, 10)) {
  console.log(`  ${r.address} (${r.token_count} tokens)`);
}

db.close();
