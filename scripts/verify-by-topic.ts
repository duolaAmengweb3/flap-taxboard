import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
const TAX_RATE_SET_TOPIC = '0x1546924f4680b1b2e093fd251c437c8781d81a21ed8ad1895e1f2c9b78db0cd0';

async function verify() {
  console.log('=== 通过 Topic 验证链上税收事件 ===\n');

  const latestBlock = await client.getBlockNumber();
  console.log('当前区块:', latestBlock.toString());

  // 查询最近 500 个区块
  const fromBlock = latestBlock - 500n;
  console.log('查询区块范围:', fromBlock.toString(), '-', latestBlock.toString());
  console.log('');

  // 查询 TaxRateSet 事件 (更常见)
  const taxRateLogs = await client.getLogs({
    address: PORTAL_ADDRESS,
    topics: [TAX_RATE_SET_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  console.log('找到', taxRateLogs.length, '个 TaxRateSet 事件\n');

  // 显示最近 5 个
  const recent = taxRateLogs.slice(-5);
  for (const log of recent) {
    const data = log.data.slice(2);
    const token = '0x' + data.slice(24, 64);
    const taxRate = parseInt(data.slice(64, 128), 16);

    console.log('TaxRateSet 事件:');
    console.log('  Token:', token);
    console.log('  税率:', taxRate, '(' + (taxRate / 100) + '%)');
    console.log('  区块:', log.blockNumber?.toString());
    console.log('  交易:', log.transactionHash);
    console.log('');
  }

  // 查询 TokenBought 事件验证交易量
  console.log('=== 验证 TokenBought 事件 ===\n');

  const TOKEN_BOUGHT_TOPIC = '0xd8e12d9bc5a260a96d6ea8c94fcc1f8cf0254cd2b88b2d8cc74f5ca9859a1bc5';

  const boughtLogs = await client.getLogs({
    address: PORTAL_ADDRESS,
    topics: [TOKEN_BOUGHT_TOPIC],
    fromBlock: latestBlock - 100n,
    toBlock: latestBlock,
  });

  console.log('最近 100 个区块找到', boughtLogs.length, '个 TokenBought 事件\n');

  // 显示最近 3 个
  const recentBought = boughtLogs.slice(-3);
  for (const log of recentBought) {
    const data = log.data.slice(2);
    // ts(32) + token(32) + buyer(32) + amount(32) + eth(32) + fee(32) + postPrice(32)
    const token = '0x' + data.slice(24 + 64, 64 + 64);
    const eth = BigInt('0x' + data.slice(64 * 4, 64 * 5));
    const fee = BigInt('0x' + data.slice(64 * 5, 64 * 6));

    console.log('TokenBought 事件:');
    console.log('  Token:', token);
    console.log('  交易量 (BNB):', (Number(eth) / 1e18).toFixed(6));
    console.log('  手续费 (BNB):', (Number(fee) / 1e18).toFixed(6));
    console.log('  手续费率:', ((Number(fee) / Number(eth)) * 100).toFixed(2) + '%');
    console.log('  区块:', log.blockNumber?.toString());
    console.log('');
  }
}

verify().catch(console.error);
