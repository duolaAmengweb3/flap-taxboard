/**
 * 测试 beneficiary 提取功能
 * 验证从创建交易的 calldata 中提取 beneficiary 是否正确
 */
import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0'.toLowerCase();
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

// 复制 chain-listener.ts 中的 extractBeneficiaryFromCalldata 函数
function extractBeneficiaryFromCalldata(
  input: string,
  creator: string,
  portalAddress: string
): string | null {
  const data = input.slice(10);
  const excludeAddrs = new Set([
    portalAddress.toLowerCase(),
    ZERO_ADDRESS,
    creator.toLowerCase(),
  ]);

  const addresses: { index: number; addr: string }[] = [];

  for (let i = 0; i < data.length - 64; i += 64) {
    const chunk = data.slice(i, i + 64);

    if (chunk.startsWith('000000000000000000000000')) {
      const addr = '0x' + chunk.slice(24);
      const addrLower = addr.toLowerCase();
      const num = BigInt('0x' + chunk);

      if (!excludeAddrs.has(addrLower) && num > BigInt('0x1000000000000')) {
        addresses.push({ index: i / 64, addr: addrLower });
      }
    }
  }

  return addresses.length > 0 ? addresses[0].addr : null;
}

async function main() {
  console.log('Testing beneficiary extraction...\n');

  // 获取最近的 TokenCreated 事件
  const latestBlock = await client.getBlockNumber();
  const logs = await client.getLogs({
    address: PORTAL_ADDRESS as `0x${string}`,
    event: {
      type: 'event',
      name: 'TokenCreated',
      inputs: [
        { name: 'ts', type: 'uint256', indexed: false },
        { name: 'creator', type: 'address', indexed: false },
        { name: 'nonce', type: 'uint256', indexed: false },
        { name: 'token', type: 'address', indexed: false },
        { name: 'name', type: 'string', indexed: false },
        { name: 'symbol', type: 'string', indexed: false },
        { name: 'metaUri', type: 'string', indexed: false },
      ],
    },
    fromBlock: latestBlock - 5000n,
    toBlock: 'latest',
  });

  console.log(`Found ${logs.length} TokenCreated events\n`);

  let withBeneficiary = 0;
  let withoutBeneficiary = 0;

  // 测试最近 20 个
  for (const log of logs.slice(-20)) {
    const tx = await client.getTransaction({ hash: log.transactionHash! });
    const creator = log.args.creator?.toLowerCase() || '';

    const beneficiary = extractBeneficiaryFromCalldata(tx.input, creator, PORTAL_ADDRESS);

    if (beneficiary && beneficiary !== ZERO_ADDRESS) {
      withBeneficiary++;
      console.log(`✓ ${log.args.symbol}`);
      console.log(`  Token: ${log.args.token}`);
      console.log(`  Creator: ${creator}`);
      console.log(`  Beneficiary: ${beneficiary}`);
      console.log('');
    } else {
      withoutBeneficiary++;
      console.log(`✗ ${log.args.symbol} - no beneficiary`);
    }
  }

  console.log('\n=== Summary ===');
  console.log(`With beneficiary: ${withBeneficiary}`);
  console.log(`Without beneficiary: ${withoutBeneficiary}`);
  console.log(`Success rate: ${((withBeneficiary / (withBeneficiary + withoutBeneficiary)) * 100).toFixed(1)}%`);
}

main().catch(console.error);
