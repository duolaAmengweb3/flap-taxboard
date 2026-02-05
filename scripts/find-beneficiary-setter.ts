import { createPublicClient, http, keccak256, toHex } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// The token from screenshot that has beneficiary
const targetToken = '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';
// Expected beneficiary from screenshot: 0xA864...2f74

async function main() {
  console.log(`Looking for events that set beneficiary for token ${targetToken}\n`);

  const latestBlock = await client.getBlockNumber();
  // This token was created recently, search in a wider range
  const fromBlock = latestBlock - 3000n;

  console.log(`Searching blocks ${fromBlock} to ${latestBlock}...`);

  // Get ALL logs from Portal
  const logs = await client.getLogs({
    address: PORTAL as `0x${string}`,
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} total logs\n`);

  // Find all events related to our token
  const tokenLower = targetToken.toLowerCase().slice(2);
  const tokenLogs = logs.filter(log => log.data.toLowerCase().includes(tokenLower));

  console.log(`Found ${tokenLogs.length} events for this token\n`);

  // Group by unique topic0
  const byTopic = new Map<string, typeof tokenLogs>();
  for (const log of tokenLogs) {
    const topic = log.topics[0] || 'none';
    if (!byTopic.has(topic)) byTopic.set(topic, []);
    byTopic.get(topic)!.push(log);
  }

  console.log('Events by type:');
  for (const [topic, logs] of byTopic) {
    console.log(`\nTopic0: ${topic} (${logs.length} events)`);
    // Show first event data
    const first = logs[0];
    console.log(`  First event data length: ${first.data.length}`);
    console.log(`  First event block: ${first.blockNumber}`);
  }

  // Now look for any address-like values in the data
  console.log('\n\n=== Looking for addresses in token events ===\n');

  for (const log of tokenLogs) {
    const data = log.data.slice(2);
    // Look for 32-byte slots that look like addresses (24 zeros + 40 hex)
    for (let i = 0; i < data.length - 64; i += 64) {
      const slot = data.slice(i, i + 64);
      if (slot.startsWith('000000000000000000000000') && !slot.endsWith('0000000000000000000000000000000000000000')) {
        const addr = '0x' + slot.slice(24);
        // Skip zeros and the token itself
        if (addr !== '0x0000000000000000000000000000000000000000' &&
            addr.toLowerCase() !== targetToken.toLowerCase()) {
          console.log(`Topic0: ${log.topics[0]?.slice(0, 20)}...`);
          console.log(`  Block: ${log.blockNumber}`);
          console.log(`  Potential address at offset ${i}: ${addr}`);
          console.log(`  Full data: ${log.data.slice(0, 200)}...`);
          console.log();
        }
      }
    }
  }
}

main().catch(console.error);
