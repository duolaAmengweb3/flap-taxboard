import { createPublicClient, http, keccak256, toHex } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// Token to check
const targetToken = process.argv[2] || '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';

async function main() {
  console.log(`Searching for events related to token: ${targetToken}`);

  const latestBlock = await client.getBlockNumber();
  console.log(`Latest block: ${latestBlock}`);

  // Search back 2000 blocks
  const fromBlock = latestBlock - 2000n;
  console.log(`Searching blocks ${fromBlock} to ${latestBlock}...\n`);

  const logs = await client.getLogs({
    address: PORTAL_ADDRESS,
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} total logs from Portal`);

  // Find all events related to the target token
  const tokenLower = targetToken.toLowerCase().slice(2);
  const relatedLogs = logs.filter(log => {
    // Check data
    if (log.data.toLowerCase().includes(tokenLower)) return true;
    // Check topics
    for (const topic of log.topics) {
      if (topic && topic.toLowerCase().includes(tokenLower)) return true;
    }
    return false;
  });

  console.log(`Found ${relatedLogs.length} events related to token ${targetToken}\n`);

  // Decode and display
  for (const log of relatedLogs) {
    console.log(`Block: ${log.blockNumber}`);
    console.log(`TxHash: ${log.transactionHash}`);
    console.log(`Topic0: ${log.topics[0]}`);
    console.log(`Data length: ${log.data.length}`);

    // Try to decode based on data length
    const data = log.data.slice(2);

    // 194 chars = 3 params (address, uint256, address)
    if (data.length === 192) {
      const p1 = '0x' + data.slice(24, 64);
      const p2 = BigInt('0x' + data.slice(64, 128)).toString();
      const p3 = '0x' + data.slice(152, 192);
      console.log(`Decoded (3 params): ${p1}, ${p2}, ${p3}`);
    }
    // 128 chars = 2 params
    else if (data.length === 128) {
      const p1 = '0x' + data.slice(24, 64);
      const p2 = BigInt('0x' + data.slice(64, 128)).toString();
      console.log(`Decoded (2 params): ${p1}, ${p2}`);
    }

    console.log('---');
  }

  // Also find events with non-zero beneficiary addresses
  console.log('\n=== Events with non-zero beneficiary (potential tax settings) ===\n');

  // The TAX_SET_TOPIC
  const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
  const taxLogs = logs.filter(l => l.topics[0] === TAX_SET_TOPIC);

  let foundNonZero = 0;
  for (const log of taxLogs) {
    const data = log.data.slice(2);
    if (data.length >= 192) {
      const token = '0x' + data.slice(24, 64);
      const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
      const beneficiary = '0x' + data.slice(152, 192);

      if (beneficiary !== '0x0000000000000000000000000000000000000000' || taxRate > 0) {
        console.log(`Token: ${token}`);
        console.log(`TaxRate: ${taxRate} (${taxRate / 100}%)`);
        console.log(`Beneficiary: ${beneficiary}`);
        console.log(`Block: ${log.blockNumber}`);
        console.log('---');
        foundNonZero++;
      }
    }
  }

  if (foundNonZero === 0) {
    console.log('No TaxSet events with non-zero beneficiary or taxRate found in this block range');
  }
}

main().catch(console.error);
