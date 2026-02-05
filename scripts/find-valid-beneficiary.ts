import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

async function main() {
  console.log('Searching for TaxSet events with DATA LENGTH = 194 and non-zero beneficiary...\n');

  const latestBlock = await client.getBlockNumber();
  const fromBlock = latestBlock - 20000n;

  console.log(`Searching blocks ${fromBlock} to ${latestBlock}...`);

  const logs = await client.getLogs({
    address: PORTAL as `0x${string}`,
    topics: [TAX_SET_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} TaxSet events total\n`);

  // Filter by data length = 194 (correct format: 3 params x 32 bytes + 0x)
  const correctLength = logs.filter(l => l.data.length === 194);
  console.log(`Events with correct data length (194): ${correctLength.length}\n`);

  // Find ones with non-zero beneficiary
  let found = 0;
  for (const log of correctLength) {
    const data = log.data.slice(2);
    const beneficiary = '0x' + data.slice(152, 192);

    if (beneficiary.toLowerCase() !== ZERO_ADDR) {
      const token = '0x' + data.slice(24, 64);
      const taxRate = Number(BigInt('0x' + data.slice(64, 128)));

      console.log(`✓ FOUND! Block: ${log.blockNumber}`);
      console.log(`  Token: ${token}`);
      console.log(`  TaxRate: ${taxRate} (${taxRate / 100}%)`);
      console.log(`  Beneficiary: ${beneficiary}`);
      console.log(`  TxHash: ${log.transactionHash}`);
      console.log('---');

      found++;
      if (found >= 20) {
        console.log('... showing first 20');
        break;
      }
    }
  }

  console.log(`\nTotal found: ${found} events with non-zero beneficiary and correct data length`);
}

main().catch(console.error);
