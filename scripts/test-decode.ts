import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0'.toLowerCase();
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

/**
 * 从 calldata 中智能提取 beneficiary
 * 策略: 找到所有看起来像地址的值，排除已知地址，返回可能的 beneficiary
 */
function extractBeneficiaryFromCalldata(
  input: string,
  creator: string,
  token: string
): { taxRate: number; beneficiary: string } | null {
  const data = input.slice(10); // 去掉 selector
  const excludeAddrs = new Set([
    PORTAL_ADDRESS,
    ZERO_ADDRESS,
    creator.toLowerCase(),
    token.toLowerCase(),
  ]);

  // 策略1: 查找 taxRate + beneficiary 的典型模式
  // 通常 taxRate 是一个小数字 (0-10000)，紧跟着 beneficiary 地址

  const addresses: { index: number; addr: string }[] = [];
  const smallNumbers: { index: number; value: number }[] = [];

  for (let i = 0; i < data.length - 64; i += 64) {
    const chunk = data.slice(i, i + 64);
    const num = BigInt('0x' + chunk);

    // 检查是否是小数字 (可能是 taxRate)
    if (num <= 10000n && num >= 0n) {
      smallNumbers.push({ index: i / 64, value: Number(num) });
    }

    // 检查是否是地址格式
    if (chunk.startsWith('000000000000000000000000')) {
      const addr = '0x' + chunk.slice(24);
      const addrLower = addr.toLowerCase();

      // 排除已知地址和无效地址
      if (!excludeAddrs.has(addrLower) && num > BigInt('0x1000000000000')) {
        addresses.push({ index: i / 64, addr: addrLower });
      }
    }
  }

  // 查找模式: taxRate (小数字) 后面紧跟 beneficiary (地址)
  for (const sn of smallNumbers) {
    if (sn.value > 0 && sn.value <= 10000) {
      // 检查下一个 chunk 是否是地址
      const nextAddr = addresses.find(a => a.index === sn.index + 1);
      if (nextAddr) {
        return {
          taxRate: sn.value,
          beneficiary: nextAddr.addr,
        };
      }
    }
  }

  // 如果没找到连续的模式，返回第一个有效地址作为 beneficiary
  if (addresses.length > 0) {
    // 找一个可能的 taxRate
    const possibleTaxRate = smallNumbers.find(s => s.value > 0 && s.value <= 10000);
    return {
      taxRate: possibleTaxRate?.value || 0,
      beneficiary: addresses[0].addr,
    };
  }

  return null;
}

async function main() {
  const latestBlock = await client.getBlockNumber();
  console.log('Latest block:', latestBlock);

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
    fromBlock: latestBlock - 20000n,
    toBlock: 'latest',
  });

  console.log('Found', logs.length, 'TokenCreated events\n');

  // 统计
  let withBeneficiary = 0;
  let withoutBeneficiary = 0;
  const selectors: Record<string, number> = {};

  console.log('--- Tokens with beneficiary ---\n');

  for (const log of logs.slice(-200)) {
    const tx = await client.getTransaction({ hash: log.transactionHash! });
    const selector = tx.input.slice(0, 10);
    selectors[selector] = (selectors[selector] || 0) + 1;

    const result = extractBeneficiaryFromCalldata(
      tx.input,
      log.args.creator || '',
      log.args.token || ''
    );

    if (result && result.beneficiary !== ZERO_ADDRESS) {
      withBeneficiary++;
      if (withBeneficiary <= 10) {
        console.log(`${log.args.symbol} (${log.args.token})`);
        console.log(`  Creator: ${log.args.creator}`);
        console.log(`  TaxRate: ${result.taxRate} (${result.taxRate / 100}%)`);
        console.log(`  Beneficiary: ${result.beneficiary}`);
        console.log(`  Selector: ${selector}`);
        console.log('');
      }
    } else {
      withoutBeneficiary++;
    }
  }

  console.log('\n--- Summary ---');
  console.log('With beneficiary:', withBeneficiary);
  console.log('Without beneficiary:', withoutBeneficiary);
  console.log('\nSelectors used:');
  for (const [sel, count] of Object.entries(selectors).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${sel}: ${count}`);
  }
}

main().catch(console.error);
