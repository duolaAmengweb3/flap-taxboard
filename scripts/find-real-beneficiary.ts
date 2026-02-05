import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
const ZERO_ADDR = '0000000000000000000000000000000000000000';

async function main() {
  const latestBlock = await client.getBlockNumber();
  const fromBlock = latestBlock - 10000n;

  console.log(`Searching TaxSet events with non-zero beneficiary in blocks ${fromBlock}-${latestBlock}...`);

  const logs = await client.getLogs({
    address: PORTAL as `0x${string}`,
    topics: [TAX_SET_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} TaxSet events total\n`);

  let count = 0;
  for (const log of logs) {
    const data = log.data.slice(2); // remove 0x

    // Data structure: (address token, uint256 taxRate, address beneficiary)
    // Each param is 32 bytes = 64 hex chars
    if (data.length >= 192) {
      const beneficiaryPadded = data.slice(128, 192); // 3rd param
      const beneficiary = beneficiaryPadded.slice(24); // last 20 bytes = 40 chars

      if (beneficiary !== ZERO_ADDR) {
        const token = '0x' + data.slice(24, 64);
        const taxRate = parseInt(data.slice(64, 128), 16);

        console.log(`Token: ${token}`);
        console.log(`TaxRate: ${taxRate} (${taxRate / 100}%)`);
        console.log(`Beneficiary: 0x${beneficiary}`);
        console.log(`Block: ${log.blockNumber}`);
        console.log('---');

        count++;
        if (count >= 20) {
          console.log('... showing first 20');
          break;
        }
      }
    }
  }

  console.log(`\nFound ${count} events with non-zero beneficiary`);
}

main().catch(console.error);
