import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';

async function main() {
  console.log('Searching for TaxSet events with non-zero beneficiary...\n');

  const latestBlock = await client.getBlockNumber();
  console.log(`Latest block: ${latestBlock}`);

  // Search back 10000 blocks
  const fromBlock = latestBlock - 10000n;
  console.log(`Searching blocks ${fromBlock} to ${latestBlock}...\n`);

  const logs = await client.getLogs({
    address: PORTAL_ADDRESS,
    topics: [TAX_SET_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} TaxSet events\n`);

  // Filter for non-zero beneficiary
  let nonZeroCount = 0;
  const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

  for (const log of logs) {
    const data = log.data.slice(2);
    const token = '0x' + data.slice(24, 64);
    const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
    const beneficiary = '0x' + data.slice(152, 192);

    if (beneficiary.toLowerCase() !== ZERO_ADDR.toLowerCase()) {
      nonZeroCount++;
      console.log(`Token: ${token}`);
      console.log(`  TaxRate: ${taxRate} (${taxRate / 100}%)`);
      console.log(`  Beneficiary: ${beneficiary}`);
      console.log(`  Block: ${log.blockNumber}`);
      console.log(`  TxHash: ${log.transactionHash}`);
      console.log('---');

      if (nonZeroCount >= 20) {
        console.log('\n... showing first 20 results');
        break;
      }
    }
  }

  console.log(`\nTotal: ${nonZeroCount} events with non-zero beneficiary out of ${logs.length} total TaxSet events`);

  // Also show stats
  const zeroRate = logs.filter(l => {
    const data = l.data.slice(2);
    const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
    return taxRate === 0;
  }).length;

  console.log(`\nStats:`);
  console.log(`  Events with rate=0: ${zeroRate}`);
  console.log(`  Events with rate>0: ${logs.length - zeroRate}`);
  console.log(`  Events with non-zero beneficiary: ${nonZeroCount}`);
}

main().catch(console.error);
