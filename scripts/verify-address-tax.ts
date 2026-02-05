import { createPublicClient, http, parseAbi, formatEther, type Log } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://api.zan.top/node/v1/bsc/mainnet/77f416d5aad1442390728cc4b218e58f'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0' as const;

// 要验证的 beneficiary 地址
const TARGET_ADDRESS = (process.argv[2] || '0x5A0c1F73D39CCAFe275b5E6b3b9a731784A9d24C').toLowerCase();

// FlapTokenTaxSet event - 当代币设置税率和 beneficiary 时触发
const TAX_SET_ABI = parseAbi([
  'event FlapTokenTaxSet(address indexed token, uint256 taxRate, address taxRecipient)',
]);

// TokenBought and TokenSold events
const TRADE_ABI = parseAbi([
  'event TokenBought(address indexed token, address indexed buyer, uint256 amountIn, uint256 amountOut, uint256 fee)',
  'event TokenSold(address indexed token, address indexed seller, uint256 amountIn, uint256 amountOut, uint256 fee)',
]);

// 分批查询 logs，绕过 RPC 50000 区块限制
async function getLogsInBatches(
  params: {
    address: `0x${string}`;
    event: any;
    args?: any;
    fromBlock: bigint;
    toBlock: bigint;
  },
  batchSize = 9000n
): Promise<Log[]> {
  const allLogs: Log[] = [];
  let currentFrom = params.fromBlock;

  while (currentFrom < params.toBlock) {
    const currentTo = currentFrom + batchSize > params.toBlock ? params.toBlock : currentFrom + batchSize;

    const logs = await client.getLogs({
      ...params,
      fromBlock: currentFrom,
      toBlock: currentTo,
    });

    allLogs.push(...logs);
    currentFrom = currentTo + 1n;
  }

  return allLogs;
}

async function verify() {
  console.log('=== 验证地址收到的链上税费 ===\n');
  console.log('目标地址:', TARGET_ADDRESS);

  const currentBlock = await client.getBlockNumber();
  console.log('当前区块:', currentBlock.toString());

  // 查询更多区块 (约一周)
  const fromBlock = currentBlock - 200000n;
  console.log('查询区块范围:', fromBlock.toString(), '-', currentBlock.toString());

  // Step 1: 找出这个地址是哪些代币的 beneficiary (taxRecipient)
  console.log('\n1. 正在查询 FlapTokenTaxSet 事件 (分批查询)...');

  const taxSetLogs = await getLogsInBatches({
    address: PORTAL_ADDRESS,
    event: {
      type: 'event',
      name: 'FlapTokenTaxSet',
      inputs: [
        { type: 'address', indexed: true, name: 'token' },
        { type: 'uint256', indexed: false, name: 'taxRate' },
        { type: 'address', indexed: false, name: 'taxRecipient' },
      ],
    },
    fromBlock,
    toBlock: currentBlock,
  });

  console.log('   FlapTokenTaxSet 事件总数:', taxSetLogs.length);

  // 找出以目标地址为 taxRecipient 的代币
  const targetTokens = new Set<string>();
  const tokenTaxRates = new Map<string, number>();

  for (const log of taxSetLogs) {
    const recipient = (log.args.taxRecipient as string).toLowerCase();
    const token = (log.args.token as string).toLowerCase();
    const taxRate = Number(log.args.taxRate);

    if (recipient === TARGET_ADDRESS) {
      targetTokens.add(token);
      tokenTaxRates.set(token, taxRate);
    }
  }

  console.log('   该地址作为 beneficiary 的代币数量:', targetTokens.size);

  if (targetTokens.size === 0) {
    console.log('\n❌ 未找到该地址作为 beneficiary 的代币');
    console.log('可能原因: 代币创建时间超出查询范围，或者地址不正确');
    return;
  }

  console.log('   关联代币:', Array.from(targetTokens).slice(0, 5).join(', '), targetTokens.size > 5 ? '...' : '');

  // Step 2: 查询这些代币的交易事件并计算税费
  console.log('\n2. 正在查询代币交易事件...');

  let totalTax = 0n;
  let totalVolume = 0n;
  let totalTrades = 0;

  // 对每个代币查询交易事件
  for (const token of targetTokens) {
    try {
      // 查询买入事件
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
        args: { token: token as `0x${string}` },
        fromBlock,
        toBlock: currentBlock,
      });

      // 查询卖出事件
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
        args: { token: token as `0x${string}` },
        fromBlock,
        toBlock: currentBlock,
      });

      let tokenTax = 0n;
      let tokenVolume = 0n;
      let tokenTrades = 0;

      for (const log of buyLogs) {
        const fee = log.args.fee as bigint;
        const amountIn = log.args.amountIn as bigint;
        tokenTax += fee;
        tokenVolume += amountIn;
        tokenTrades++;
      }

      for (const log of sellLogs) {
        const fee = log.args.fee as bigint;
        const amountOut = log.args.amountOut as bigint;
        tokenTax += fee;
        tokenVolume += amountOut;
        tokenTrades++;
      }

      if (tokenTrades > 0) {
        console.log(`   代币 ${token.slice(0, 10)}...${token.slice(-4)}: ${tokenTrades} 笔交易, ${formatEther(tokenTax)} BNB 税费`);
      }

      totalTax += tokenTax;
      totalVolume += tokenVolume;
      totalTrades += tokenTrades;
    } catch (err: any) {
      console.log(`   代币 ${token}: 查询失败 - ${err.message}`);
    }
  }

  console.log('\n=== 链上验证结果 ===');
  console.log('关联代币数:', targetTokens.size);
  console.log('总交易笔数:', totalTrades);
  console.log('总交易量:', formatEther(totalVolume), 'BNB');
  console.log('总税费:', formatEther(totalTax), 'BNB');
  console.log('\n(注意: 只统计了最近 ~200000 个区块的数据)');
}

verify().catch(console.error);
