import { createPublicClient, http, formatUnits, parseAbi, decodeEventLog } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://api.zan.top/node/v1/bsc/mainnet/77f416d5aad1442390728cc4b218e58f'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0' as const;
const TOKEN_ADDRESS = '0x9214aa16944dd2a6de18514e511fe2d63dc97777' as const;

// Portal ABI 使用 indexed topic
const PORTAL_ABI = parseAbi([
  'event TokenBought(address indexed token, address indexed buyer, uint256 amountIn, uint256 amountOut, uint256 fee)',
  'event TokenSold(address indexed token, address indexed seller, uint256 amountIn, uint256 amountOut, uint256 fee)',
]);

// 非 indexed 版本
const PORTAL_ABI_V2 = [
  {
    type: 'event',
    name: 'TokenBought',
    inputs: [
      { name: 'ts', type: 'uint256', indexed: false },
      { name: 'token', type: 'address', indexed: false },
      { name: 'buyer', type: 'address', indexed: false },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'eth', type: 'uint256', indexed: false },
      { name: 'fee', type: 'uint256', indexed: false },
      { name: 'postPrice', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'TokenSold',
    inputs: [
      { name: 'ts', type: 'uint256', indexed: false },
      { name: 'token', type: 'address', indexed: false },
      { name: 'seller', type: 'address', indexed: false },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'eth', type: 'uint256', indexed: false },
      { name: 'fee', type: 'uint256', indexed: false },
      { name: 'postPrice', type: 'uint256', indexed: false },
    ],
  },
] as const;

async function analyze() {
  console.log('=== 分析代币交易 ===\n');
  console.log('代币地址:', TOKEN_ADDRESS);

  const currentBlock = await client.getBlockNumber();
  console.log('当前区块:', currentBlock.toString());

  // 查询最近 50000 区块的所有 TokenBought/TokenSold 事件
  const fromBlock = currentBlock - 50000n;

  console.log('\n查询 Portal 合约的所有事件...');

  // 获取所有事件 logs
  const logs = await client.getLogs({
    address: PORTAL_ADDRESS,
    fromBlock,
    toBlock: currentBlock,
  });

  console.log('总事件数:', logs.length);

  // TokenBought topic0: keccak256("TokenBought(uint256,address,address,uint256,uint256,uint256,uint256)")
  // TokenSold topic0: keccak256("TokenSold(uint256,address,address,uint256,uint256,uint256,uint256)")

  // 筛选包含目标代币地址的事件
  const targetTokenLower = TOKEN_ADDRESS.toLowerCase();
  let matchingLogs = 0;
  let totalEth = 0n;
  let totalFee = 0n;
  let tradeCount = 0;

  for (const log of logs) {
    try {
      // 尝试解码事件
      const decoded = decodeEventLog({
        abi: PORTAL_ABI_V2,
        data: log.data,
        topics: log.topics,
      });

      const args = decoded.args as any;
      const tokenAddr = args.token?.toLowerCase();

      if (tokenAddr === targetTokenLower) {
        matchingLogs++;
        const eth = BigInt(args.eth || 0);
        const fee = BigInt(args.fee || 0);
        totalEth += eth;
        totalFee += fee;
        tradeCount++;

        if (matchingLogs <= 5) {
          console.log(`\n交易 ${matchingLogs}:`);
          console.log('  类型:', decoded.eventName);
          console.log('  ETH/Quote:', formatUnits(eth, 18));
          console.log('  Fee:', formatUnits(fee, 18));
          console.log('  区块:', log.blockNumber?.toString());
        }
      }
    } catch {
      // 解码失败，跳过
    }
  }

  console.log('\n=== 统计结果 ===');
  console.log('匹配的交易数:', tradeCount);
  console.log('总交易量 (假设 18 位精度):', formatUnits(totalEth, 18));
  console.log('总税费 (假设 18 位精度):', formatUnits(totalFee, 18));

  // 计算如果是 USDT (18位) 的话
  console.log('\n如果 Quote Token 是 USDT (18位精度):');
  console.log('  总交易量:', formatUnits(totalEth, 18), 'USDT');
  console.log('  总税费:', formatUnits(totalFee, 18), 'USDT');

  // 计算如果是 BNB 的话
  console.log('\n如果 Quote Token 是 BNB (18位精度):');
  console.log('  总交易量:', formatUnits(totalEth, 18), 'BNB');
  console.log('  总税费:', formatUnits(totalFee, 18), 'BNB');
}

analyze().catch(console.error);
