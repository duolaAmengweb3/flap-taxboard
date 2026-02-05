import { createPublicClient, http, formatEther } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// 要验证的代币 (数据库显示: 税率 1%, 交易量 0.0777 BNB, 税收 0.000781 BNB)
const TOKEN_TO_VERIFY = '0x50e1231410369b0efba9901e064d6dc407937777';

// Event topics
const TOKEN_BOUGHT_TOPIC = '0xd8e12d9bc5a260a96d6ea8c94fcc1f8cf0254cd2b88b2d8cc74f5ca9859a1bc5';
const TOKEN_SOLD_TOPIC = '0x2c8a1ea8cbe04b8cb3f9b3be2e589a69b7f8e29376f89a85bd4bb60d6a1e34ca';

async function verify() {
  console.log('=== 验证特定代币链上数据 ===');
  console.log('代币地址:', TOKEN_TO_VERIFY);
  console.log('');

  const latestBlock = await client.getBlockNumber();
  console.log('当前区块:', latestBlock.toString());

  // 查询该代币的所有 TokenBought 事件
  const fromBlock = latestBlock - 10000n; // 查询最近 10000 个区块

  console.log('查询区块范围:', fromBlock.toString(), '-', latestBlock.toString());
  console.log('');

  // 获取所有交易事件
  const boughtLogs = await client.getLogs({
    address: PORTAL_ADDRESS,
    topics: [TOKEN_BOUGHT_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  const soldLogs = await client.getLogs({
    address: PORTAL_ADDRESS,
    topics: [TOKEN_SOLD_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  // 过滤出目标代币的交易
  let totalVolume = 0n;
  let totalFee = 0n;
  let txCount = 0;

  for (const log of boughtLogs) {
    const data = log.data.slice(2);
    // 解析: ts(64) + token(64) + buyer(64) + amount(64) + eth(64) + fee(64) + postPrice(64)
    const token = '0x' + data.slice(64 + 24, 64 + 64);

    if (token.toLowerCase() === TOKEN_TO_VERIFY.toLowerCase()) {
      const eth = BigInt('0x' + data.slice(64 * 4, 64 * 5));
      const fee = BigInt('0x' + data.slice(64 * 5, 64 * 6));
      totalVolume += eth;
      totalFee += fee;
      txCount++;

      console.log('TokenBought #' + txCount + ':');
      console.log('  交易量:', formatEther(eth), 'BNB');
      console.log('  手续费:', formatEther(fee), 'BNB');
      console.log('  费率:', ((Number(fee) / Number(eth)) * 100).toFixed(2) + '%');
    }
  }

  for (const log of soldLogs) {
    const data = log.data.slice(2);
    const token = '0x' + data.slice(64 + 24, 64 + 64);

    if (token.toLowerCase() === TOKEN_TO_VERIFY.toLowerCase()) {
      const eth = BigInt('0x' + data.slice(64 * 4, 64 * 5));
      const fee = BigInt('0x' + data.slice(64 * 5, 64 * 6));
      totalVolume += eth;
      totalFee += fee;
      txCount++;

      console.log('TokenSold #' + txCount + ':');
      console.log('  交易量:', formatEther(eth), 'BNB');
      console.log('  手续费:', formatEther(fee), 'BNB');
    }
  }

  console.log('');
  console.log('=== 链上数据汇总 ===');
  console.log('交易次数:', txCount);
  console.log('总交易量:', formatEther(totalVolume), 'BNB');
  console.log('总手续费:', formatEther(totalFee), 'BNB');
  console.log('');
  console.log('=== 与数据库对比 ===');
  console.log('数据库记录: 交易量 0.0777 BNB, 税收 0.000781 BNB');
  console.log('链上实际: 交易量', formatEther(totalVolume), 'BNB, 税收', formatEther(totalFee), 'BNB');
}

verify().catch(console.error);
