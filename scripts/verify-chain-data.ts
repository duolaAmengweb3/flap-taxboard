import { createPublicClient, http, parseAbi } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

const portalAbi = parseAbi([
  'function getTokenV7(address token) view returns (uint256 createdAt, uint256 reserve0, uint256 reserve1, uint256 buyFee, uint256 sellFee, address quote, uint256 targetQuoteTokenAmount)',
]);

const tokensToVerify = [
  { address: '0xb39c9ac1b6cac0e55ae7b179e7f2738f995f7777', name: '币安财神', expectedTax: 300 },
  { address: '0xb9f619f6f0cce5d59e48e27c35695cf7701e7777', name: '小老鼠', expectedTax: 1000 },
  { address: '0x9004efedbf58ac0a9773996cf951524d08f27777', name: 'SYNTH', expectedTax: 1000 },
];

async function verify() {
  console.log('=== 链上数据验证 ===\n');

  for (const token of tokensToVerify) {
    try {
      const result = await client.readContract({
        address: PORTAL_ADDRESS,
        abi: portalAbi,
        functionName: 'getTokenV7',
        args: [token.address as `0x${string}`],
      });

      const [createdAt, reserve0, reserve1, buyFee, sellFee, quote] = result;

      console.log('代币:', token.name, '(' + token.address + ')');
      console.log('  创建时间:', new Date(Number(createdAt) * 1000).toISOString());
      console.log('  Reserve1 (BNB):', (Number(reserve1) / 1e18).toFixed(6), 'BNB');
      console.log('  链上买入费率:', buyFee.toString(), '(' + (Number(buyFee) / 100) + '%)');
      console.log('  链上卖出费率:', sellFee.toString(), '(' + (Number(sellFee) / 100) + '%)');
      console.log('  我们记录的税率:', token.expectedTax, '(' + (token.expectedTax / 100) + '%)');
      console.log('  验证结果:', Number(buyFee) === token.expectedTax ? '✅ 税率匹配' : '❌ 税率不匹配');
      console.log('');
    } catch (err: any) {
      console.log('代币:', token.name, '(' + token.address + ')');
      console.log('  错误:', err.message);
      console.log('');
    }
  }

  const block = await client.getBlockNumber();
  console.log('当前区块:', block.toString());
  console.log('当前时间:', new Date().toISOString());
}

verify().catch(console.error);
