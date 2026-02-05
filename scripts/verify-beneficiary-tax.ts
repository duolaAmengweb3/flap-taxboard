import { createPublicClient, http, parseAbi, formatEther } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// TokenBought and TokenSold events
const portalAbi = parseAbi([
  'event TokenBought(address indexed token, address indexed buyer, uint256 amountIn, uint256 amountOut, uint256 fee)',
  'event TokenSold(address indexed token, address indexed seller, uint256 amountIn, uint256 amountOut, uint256 fee)',
]);

// 要验证的 beneficiary 地址
const BENEFICIARY = process.argv[2] || '0x5A0c1F73D39CCAFe275b5E6b3b9a731784A9d24C';

async function verify() {
  console.log('=== 验证 Beneficiary 收到的税费 ===\n');
  console.log('Beneficiary:', BENEFICIARY);

  // 获取当前区块
  const currentBlock = await client.getBlockNumber();
  console.log('当前区块:', currentBlock.toString());

  // 查询最近 50000 个区块的事件 (约2天)
  const fromBlock = currentBlock - 50000n;

  console.log('\n正在查询 TokenBought 事件...');

  // 查询 TokenBought 事件
  const buyLogs = await client.getLogs({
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

  console.log('TokenBought 事件数量:', buyLogs.length);

  console.log('\n正在查询 TokenSold 事件...');

  // 查询 TokenSold 事件
  const sellLogs = await client.getLogs({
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

  console.log('TokenSold 事件数量:', sellLogs.length);

  // 计算总税费
  let totalFee = 0n;
  let txCount = 0;

  for (const log of [...buyLogs, ...sellLogs]) {
    const fee = log.args.fee as bigint;
    if (fee > 0n) {
      totalFee += fee;
      txCount++;
    }
  }

  console.log('\n=== 统计结果 ===');
  console.log('总交易数:', txCount);
  console.log('总税费:', formatEther(totalFee), 'BNB');
  console.log('\n注意: 这是所有交易的税费总和，不是单个 beneficiary 收到的');
  console.log('要验证特定 beneficiary 收到的税费，需要关联代币和 beneficiary 地址');
}

verify().catch(console.error);
