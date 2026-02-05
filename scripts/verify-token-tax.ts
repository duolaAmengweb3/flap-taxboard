import { createPublicClient, http, parseAbi, formatEther } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://api.zan.top/node/v1/bsc/mainnet/77f416d5aad1442390728cc4b218e58f'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0' as const;

// 从截图获取的代币地址 (0x921...777)
// 需要找出完整地址
const TOKEN_PARTIAL = '0x921';

// 查询代币信息的 ABI
const portalAbi = parseAbi([
  'function getTokenV7(address token) view returns (uint256 createdAt, uint256 reserve0, uint256 reserve1, uint256 buyFee, uint256 sellFee, address quote, uint256 targetQuoteTokenAmount)',
]);

// 分批查询 logs
async function getLogsInBatches(params: any, batchSize = 5000n): Promise<any[]> {
  const allLogs: any[] = [];
  let currentFrom = params.fromBlock;

  while (currentFrom < params.toBlock) {
    const currentTo = currentFrom + batchSize > params.toBlock ? params.toBlock : currentFrom + batchSize;

    try {
      const logs = await client.getLogs({
        ...params,
        fromBlock: currentFrom,
        toBlock: currentTo,
      });
      allLogs.push(...logs);
      process.stdout.write('.');
    } catch (err: any) {
      console.log(`\n   批次 ${currentFrom}-${currentTo} 查询失败:`, err.message?.slice(0, 100));
    }

    currentFrom = currentTo + 1n;
  }

  return allLogs;
}

async function verify() {
  console.log('=== 验证代币税费 (直接查询交易事件) ===\n');

  const currentBlock = await client.getBlockNumber();
  console.log('当前区块:', currentBlock.toString());

  // 查询最近 100000 区块
  const fromBlock = currentBlock - 100000n;
  console.log('查询区块范围:', fromBlock.toString(), '-', currentBlock.toString());

  // 查询所有 TokenBought 事件
  console.log('\n1. 正在查询 TokenBought 事件...');
  const buyLogs = await getLogsInBatches({
    address: PORTAL_ADDRESS,
    event: {
      type: 'event',
      name: 'TokenBought',
      inputs: [
        { type: 'address', indexed: true, name: 'token' },
        { type: 'address', indexed: true, name: 'buyer' },
        { type: 'uint256', indexed: false, name: 'amountIn' },
        { type: 'uint256', indexed: false, name: 'amountOut' },
        { type: 'uint256', indexed: false, name: 'fee' },
      ],
    },
    fromBlock,
    toBlock: currentBlock,
  });
  console.log('\n   买入事件数量:', buyLogs.length);

  console.log('\n2. 正在查询 TokenSold 事件...');
  const sellLogs = await getLogsInBatches({
    address: PORTAL_ADDRESS,
    event: {
      type: 'event',
      name: 'TokenSold',
      inputs: [
        { type: 'address', indexed: true, name: 'token' },
        { type: 'address', indexed: true, name: 'seller' },
        { type: 'uint256', indexed: false, name: 'amountIn' },
        { type: 'uint256', indexed: false, name: 'amountOut' },
        { type: 'uint256', indexed: false, name: 'fee' },
      ],
    },
    fromBlock,
    toBlock: currentBlock,
  });
  console.log('\n   卖出事件数量:', sellLogs.length);

  // 按代币统计
  const tokenStats = new Map<string, { volume: bigint; tax: bigint; trades: number }>();

  for (const log of buyLogs) {
    const token = (log.args.token as string).toLowerCase();
    const fee = log.args.fee as bigint;
    const amountIn = log.args.amountIn as bigint;

    const stats = tokenStats.get(token) || { volume: 0n, tax: 0n, trades: 0 };
    stats.volume += amountIn;
    stats.tax += fee;
    stats.trades++;
    tokenStats.set(token, stats);
  }

  for (const log of sellLogs) {
    const token = (log.args.token as string).toLowerCase();
    const fee = log.args.fee as bigint;
    const amountOut = log.args.amountOut as bigint;

    const stats = tokenStats.get(token) || { volume: 0n, tax: 0n, trades: 0 };
    stats.volume += amountOut;
    stats.tax += fee;
    stats.trades++;
    tokenStats.set(token, stats);
  }

  // 找以 0x921 开头的代币
  console.log('\n=== 查找匹配代币 ===');

  let found = false;
  for (const [token, stats] of tokenStats) {
    if (token.startsWith('0x921')) {
      found = true;
      console.log('\n找到匹配代币:', token);
      console.log('  交易笔数:', stats.trades);
      console.log('  总交易量:', formatEther(stats.volume), 'BNB');
      console.log('  总税费:', formatEther(stats.tax), 'BNB');
    }
  }

  if (!found) {
    console.log('未找到以 0x921 开头的代币');
  }

  // 按税费排序，显示前 10
  console.log('\n=== 税费排名 Top 10 ===');
  const sorted = Array.from(tokenStats.entries())
    .sort((a, b) => (b[1].tax > a[1].tax ? 1 : -1))
    .slice(0, 10);

  for (let i = 0; i < sorted.length; i++) {
    const [token, stats] = sorted[i];
    console.log(`${i + 1}. ${token.slice(0, 10)}...${token.slice(-4)}: ${formatEther(stats.tax)} BNB (${stats.trades} 笔)`);
  }

  // 计算总税费
  let totalTax = 0n;
  for (const [, stats] of tokenStats) {
    totalTax += stats.tax;
  }
  console.log('\n所有代币总税费:', formatEther(totalTax), 'BNB');
}

verify().catch(console.error);
