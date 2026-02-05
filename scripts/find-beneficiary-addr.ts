import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

async function main() {
  const latestBlock = await client.getBlockNumber();
  const fromBlock = latestBlock - 5000n;

  console.log(`Searching for address containing A864 in blocks ${fromBlock}-${latestBlock}...`);

  const logs = await client.getLogs({
    address: PORTAL as `0x${string}`,
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} total logs`);

  // Search for A864 in data (beneficiary address from screenshot)
  const matches = logs.filter(l => l.data.toLowerCase().includes('a864'));

  console.log(`\nFound ${matches.length} logs containing A864:\n`);

  for (const log of matches.slice(0, 10)) {
    console.log(`Topic0: ${log.topics[0]}`);
    console.log(`Block: ${log.blockNumber}`);
    console.log(`TxHash: ${log.transactionHash}`);
    console.log(`Data length: ${log.data.length}`);
    console.log(`Data preview: ${log.data.substring(0, 300)}...`);
    console.log('---');
  }
}

main().catch(console.error);
