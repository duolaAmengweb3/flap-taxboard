import { createPublicClient, http, parseAbiItem } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// FlapTokenTaxSet event
const taxSetEvent = parseAbiItem('event FlapTokenTaxSet(address token, uint256 taxRate, address beneficiary)');

async function verify() {
  console.log('=== 验证 FlapTokenTaxSet 事件 ===\n');

  const latestBlock = await client.getBlockNumber();
  console.log('当前区块:', latestBlock.toString());

  // 查询最近 1000 个区块的 TaxSet 事件
  const fromBlock = latestBlock - 1000n;

  console.log('查询区块范围:', fromBlock.toString(), '-', latestBlock.toString());
  console.log('');

  const logs = await client.getLogs({
    address: PORTAL_ADDRESS,
    event: taxSetEvent,
    fromBlock,
    toBlock: latestBlock,
  });

  console.log('找到', logs.length, '个 TaxSet 事件\n');

  // 显示最近 10 个
  const recent = logs.slice(-10);
  for (const log of recent) {
    const { token, taxRate, beneficiary } = log.args as any;
    console.log('Token:', token);
    console.log('  税率:', taxRate.toString(), '(' + (Number(taxRate) / 100) + '%)');
    console.log('  Beneficiary:', beneficiary);
    console.log('  区块:', log.blockNumber?.toString());
    console.log('');
  }

  // 验证特定代币
  console.log('=== 验证特定代币的 TaxSet 事件 ===\n');

  const tokensToCheck = [
    '0xb39c9ac1b6cac0e55ae7b179e7f2738f995f7777', // 币安财神
    '0xb9f619f6f0cce5d59e48e27c35695cf7701e7777', // 小老鼠
    '0x9004efedbf58ac0a9773996cf951524d08f27777', // SYNTH
  ];

  for (const tokenAddr of tokensToCheck) {
    const tokenLogs = logs.filter(l => (l.args as any).token?.toLowerCase() === tokenAddr.toLowerCase());
    if (tokenLogs.length > 0) {
      const latest = tokenLogs[tokenLogs.length - 1];
      const { taxRate, beneficiary } = latest.args as any;
      console.log('Token:', tokenAddr);
      console.log('  链上税率:', taxRate.toString(), '(' + (Number(taxRate) / 100) + '%)');
      console.log('  链上 Beneficiary:', beneficiary);
    } else {
      console.log('Token:', tokenAddr);
      console.log('  未找到 TaxSet 事件（可能在更早的区块）');
    }
    console.log('');
  }
}

verify().catch(console.error);
