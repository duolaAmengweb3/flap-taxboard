import { createPublicClient, http, parseAbi, formatEther } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://api.zan.top/node/v1/bsc/mainnet/77f416d5aad1442390728cc4b218e58f'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0' as const;
const TOKEN_ADDRESS = '0x9214aa16944dd2a6de18514e511fe2d63dc97777' as const;

// Portal ABI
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
      console.log(`\n批次查询失败:`, err.message?.slice(0, 80));
    }

    currentFrom = currentTo + 1n;
  }

  return allLogs;
}

async function verify() {
  console.log('=== 验证 DPJF 代币链上数据 ===\n');
  console.log('代币地址:', TOKEN_ADDRESS);

  // 1. 查询代币基本信息
  console.log('\n1. 查询代币基本信息...');
  try {
    const result = await client.readContract({
      address: PORTAL_ADDRESS,
      abi: portalAbi,
      functionName: 'getTokenV7',
      args: [TOKEN_ADDRESS],
    });

    const [createdAt, reserve0, reserve1, buyFee, sellFee, quote] = result;
    console.log('   创建时间:', new Date(Number(createdAt) * 1000).toISOString());
    console.log('   Reserve1 (BNB):', formatEther(reserve1), 'BNB');
    console.log('   买入费率:', Number(buyFee) / 100, '%');
    console.log('   卖出费率:', Number(sellFee) / 100, '%');
    console.log('   Quote Token:', quote);
  } catch (err: any) {
    console.log('   查询失败:', err.message);
  }

  // 2. 查询该代币的交易事件
  const currentBlock = await client.getBlockNumber();
  const fromBlock = currentBlock - 100000n; // 最近 100000 区块

  console.log('\n2. 查询 TokenBought 事件...');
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
    args: { token: TOKEN_ADDRESS },
    fromBlock,
    toBlock: currentBlock,
  });
  console.log('\n   买入事件数量:', buyLogs.length);

  console.log('\n3. 查询 TokenSold 事件...');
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
    args: { token: TOKEN_ADDRESS },
    fromBlock,
    toBlock: currentBlock,
  });
  console.log('\n   卖出事件数量:', sellLogs.length);

  // 3. 统计
  let totalBuyVolume = 0n;
  let totalBuyFee = 0n;
  let totalSellVolume = 0n;
  let totalSellFee = 0n;

  for (const log of buyLogs) {
    totalBuyVolume += log.args.amountIn as bigint;
    totalBuyFee += log.args.fee as bigint;
  }

  for (const log of sellLogs) {
    totalSellVolume += log.args.amountOut as bigint;
    totalSellFee += log.args.fee as bigint;
  }

  const totalVolume = totalBuyVolume + totalSellVolume;
  const totalFee = totalBuyFee + totalSellFee;

  console.log('\n=== 链上统计结果 ===');
  console.log('买入笔数:', buyLogs.length);
  console.log('买入交易量:', formatEther(totalBuyVolume), 'BNB');
  console.log('买入税费:', formatEther(totalBuyFee), 'BNB');
  console.log('');
  console.log('卖出笔数:', sellLogs.length);
  console.log('卖出交易量:', formatEther(totalSellVolume), 'BNB');
  console.log('卖出税费:', formatEther(totalSellFee), 'BNB');
  console.log('');
  console.log('总交易量:', formatEther(totalVolume), 'BNB');
  console.log('总税费:', formatEther(totalFee), 'BNB');

  // 如果有交易，显示最近几笔
  if (buyLogs.length > 0 || sellLogs.length > 0) {
    console.log('\n=== 最近 5 笔交易 ===');
    const allTrades = [...buyLogs.map(l => ({ ...l, type: 'buy' })), ...sellLogs.map(l => ({ ...l, type: 'sell' }))];
    allTrades.sort((a, b) => Number(b.blockNumber) - Number(a.blockNumber));

    for (let i = 0; i < Math.min(5, allTrades.length); i++) {
      const trade = allTrades[i];
      const fee = trade.args.fee as bigint;
      const amount = trade.type === 'buy' ? (trade.args.amountIn as bigint) : (trade.args.amountOut as bigint);
      console.log(`${i + 1}. ${trade.type === 'buy' ? '买入' : '卖出'}: ${formatEther(amount)} BNB, 税费: ${formatEther(fee)} BNB (区块 ${trade.blockNumber})`);
    }
  }
}

verify().catch(console.error);
