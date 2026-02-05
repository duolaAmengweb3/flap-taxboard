import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// 目标代币和其税收地址
const TARGET_TOKEN = '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';
const EXPECTED_BENEFICIARY = '0xA8645F5C41D86514c18A787b9e162d0ddC122f74';

// 已知的事件签名
const KNOWN_EVENTS: Record<string, string> = {
  '0x115c78ad17c4763fb97bca94f3e59dc8cb2e59c9d3862f24a694ec401200f562': 'TokenCreated',
  '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374': 'TaxSet',
  '0x1546924f4680b1b2e093fd251c437c8781d81a21ed8ad1895e1f2c9b78db0cd0': 'TaxRateSet',
  '0x03a4693e592f5e75dc7c136acb39b146d2b4966c0e509c34f362dee02b3b861a': 'TokenBought',
  '0x4c35e20d1e9bce377c7d9ec1572d934e46d62961f4da8af5beb8002d5906742d': 'TokenSold',
  '0xa800a2038683844fac66747f771bfdfae862eb28b16bcfa387afa9fbacce8ff7': 'Unknown-a800',
};

async function main() {
  console.log(`=== Tracing Token Lifecycle ===`);
  console.log(`Token: ${TARGET_TOKEN}`);
  console.log(`Expected Beneficiary: ${EXPECTED_BENEFICIARY}`);
  console.log();

  const latestBlock = await client.getBlockNumber();
  // 搜索最近 5000 个区块
  const fromBlock = latestBlock - 5000n;

  console.log(`Searching blocks ${fromBlock} to ${latestBlock}...\n`);

  // 获取所有来自 Portal 的日志
  const logs = await client.getLogs({
    address: PORTAL as `0x${string}`,
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} total logs from Portal\n`);

  // 找到所有与目标代币相关的日志
  const tokenLower = TARGET_TOKEN.toLowerCase().slice(2);
  const beneficiaryLower = EXPECTED_BENEFICIARY.toLowerCase().slice(2);

  // 找包含代币地址的日志
  const tokenLogs = logs.filter(log =>
    log.data.toLowerCase().includes(tokenLower)
  );

  console.log(`Found ${tokenLogs.length} events for target token\n`);

  // 按区块排序
  tokenLogs.sort((a, b) => Number(a.blockNumber) - Number(b.blockNumber));

  console.log(`=== Token Events Timeline ===\n`);

  for (const log of tokenLogs) {
    const topic0 = log.topics[0] || 'none';
    const eventName = KNOWN_EVENTS[topic0] || `Unknown(${topic0.slice(0, 20)}...)`;

    console.log(`Block ${log.blockNumber} - ${eventName}`);
    console.log(`  TxHash: ${log.transactionHash}`);
    console.log(`  Data length: ${log.data.length} chars`);

    // 检查是否包含 beneficiary 地址
    if (log.data.toLowerCase().includes(beneficiaryLower)) {
      console.log(`  ⭐ CONTAINS BENEFICIARY ADDRESS!`);
    }

    // 解析 TaxSet 事件
    if (topic0 === '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374') {
      const data = log.data.slice(2);
      if (data.length >= 192) {
        const token = '0x' + data.slice(24, 64);
        const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
        const beneficiary = '0x' + data.slice(152, 192);
        console.log(`  [TaxSet] token=${token.slice(0,10)}..., rate=${taxRate} (${taxRate/100}%), beneficiary=${beneficiary}`);
      }
    }

    // 解析 TaxRateSet 事件
    if (topic0 === '0x1546924f4680b1b2e093fd251c437c8781d81a21ed8ad1895e1f2c9b78db0cd0') {
      const data = log.data.slice(2);
      if (data.length >= 128) {
        const token = '0x' + data.slice(24, 64);
        const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
        console.log(`  [TaxRateSet] token=${token.slice(0,10)}..., rate=${taxRate} (${taxRate/100}%)`);
      }
    }

    // 解析 TokenCreated 事件
    if (topic0 === '0x115c78ad17c4763fb97bca94f3e59dc8cb2e59c9d3862f24a694ec401200f562') {
      const data = log.data.slice(2);
      // TokenCreated: ts, creator, nonce, token, name, symbol, metaUri
      const token = '0x' + data.slice(24 + 64 * 3, 64 + 64 * 3);
      console.log(`  [TokenCreated] token=${token.slice(0,10)}...`);
    }

    console.log();
  }

  // 额外：搜索是否有任何日志包含 beneficiary 地址
  console.log(`\n=== Searching for Beneficiary Address in ALL Portal Logs ===\n`);

  const beneficiaryLogs = logs.filter(log =>
    log.data.toLowerCase().includes(beneficiaryLower)
  );

  console.log(`Found ${beneficiaryLogs.length} events containing beneficiary address ${EXPECTED_BENEFICIARY}\n`);

  for (const log of beneficiaryLogs.slice(0, 10)) {
    const topic0 = log.topics[0] || 'none';
    const eventName = KNOWN_EVENTS[topic0] || `Unknown(${topic0.slice(0, 20)}...)`;

    console.log(`Block ${log.blockNumber} - ${eventName}`);
    console.log(`  TxHash: ${log.transactionHash}`);

    // 如果也包含代币地址
    if (log.data.toLowerCase().includes(tokenLower)) {
      console.log(`  ⭐ Also contains TARGET TOKEN!`);
    }
    console.log();
  }

  // 获取代币创建的交易，查看完整的 receipt
  console.log(`\n=== Checking Creation Transaction Receipt ===\n`);

  const creationLog = tokenLogs.find(log =>
    log.topics[0] === '0x115c78ad17c4763fb97bca94f3e59dc8cb2e59c9d3862f24a694ec401200f562'
  );

  if (creationLog) {
    console.log(`Creation transaction: ${creationLog.transactionHash}`);

    const receipt = await client.getTransactionReceipt({
      hash: creationLog.transactionHash
    });

    console.log(`\nAll logs in creation transaction:\n`);

    for (let i = 0; i < receipt.logs.length; i++) {
      const log = receipt.logs[i];
      const topic0 = log.topics[0] || 'none';
      const eventName = KNOWN_EVENTS[topic0] || `Unknown(${topic0.slice(0, 20)}...)`;
      const fromPortal = log.address.toLowerCase() === PORTAL.toLowerCase();

      console.log(`Log ${i}: ${eventName} ${fromPortal ? '[Portal]' : '[' + log.address.slice(0,10) + '...]'}`);

      // 检查是否包含 beneficiary
      if (log.data.toLowerCase().includes(beneficiaryLower)) {
        console.log(`  ⭐⭐⭐ CONTAINS BENEFICIARY!`);
        console.log(`  Data: ${log.data}`);
      }

      // 如果是 TaxSet 从 Portal
      if (fromPortal && topic0 === '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374') {
        const data = log.data.slice(2);
        if (data.length >= 192) {
          const beneficiary = '0x' + data.slice(152, 192);
          console.log(`  [TaxSet] beneficiary=${beneficiary}`);
        }
      }
    }
  }
}

main().catch(console.error);
