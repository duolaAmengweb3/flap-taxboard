import { createPublicClient, http, keccak256, toHex } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const targetToken = '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';

// Known event signatures
const KNOWN_EVENTS: Record<string, string> = {
  '0x504e7f360b2e5fe33cbaaae4c593bc55305328341bf79009e43e0e3b7f699603': 'TokenCreated',
  '0xa800a2038683844fac66747f771bfdfae862eb28b16bcfa387afa9fbacce8ff7': 'TokenBought',
  '0x03a4693e592f5e75dc7c136acb39b146d2b4966c0e509c34f362dee02b3b861a': 'TokenSold',
  '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374': 'TaxSet(token,rate,beneficiary)',
  '0x1546924f4680b1b2e093fd251c437c8781d81a21ed8ad1895e1f2c9b78db0cd0': 'TaxRateSet(token,rate)',
  '0x71a10912a55f73d3cced0d1515c2b33c396c80342522bad0e295ccbede556f37': 'Unknown1 (4 params)',
  '0x6f10bbe11587431707df676556a0551025a4f66551acdddc5793389e20f0d46e': 'Unknown2 (2 params)',
  '0x37502bf23c59a12e1036e7580a8dc056803623dbcd0885abb882adfa069ac89e': 'TokenVersionSet(token,version)',
  '0x3ceb902d3c555c21c3415b6aa839104b18e4825b2f8324011ff979089a507a8c': 'Unknown4 (2 params)',
  '0xcf2372b9357f0d392563d2cedb11e2b3bf0c14d2b8b75eb8bad073bbea9b0ff9': 'Unknown5 (2 params)',
  '0x115c78ad17c4763fb97bca94f3e59dc8cb2e59c9d3862f24a694ec401200f562': 'Unknown6 (2 params)',
};

async function main() {
  console.log(`Analyzing all events for token: ${targetToken}\n`);

  // Get token info first
  const tokenInfo = await client.readContract({
    address: PORTAL_ADDRESS,
    abi: [{
      name: 'getTokenV7',
      type: 'function',
      stateMutability: 'view',
      inputs: [{ name: 'token', type: 'address' }],
      outputs: [{
        name: 'state',
        type: 'tuple',
        components: [
          { name: 'status', type: 'uint8' },
          { name: 'reserve', type: 'uint256' },
          { name: 'circulatingSupply', type: 'uint256' },
          { name: 'price', type: 'uint256' },
          { name: 'tokenVersion', type: 'uint256' },
          { name: 'r', type: 'uint256' },
          { name: 'h', type: 'uint256' },
          { name: 'k', type: 'uint256' },
          { name: 'dexSupplyThresh', type: 'uint256' },
          { name: 'quoteTokenAddress', type: 'address' },
          { name: 'nativeToQuoteSwapEnabled', type: 'bool' },
          { name: 'extensionID', type: 'uint256' },
          { name: 'taxRate', type: 'uint256' },
          { name: 'pool', type: 'address' },
          { name: 'progress', type: 'uint256' },
          { name: 'lpFeeProfile', type: 'uint256' },
          { name: 'dexId', type: 'uint256' },
        ],
      }],
    }],
    functionName: 'getTokenV7',
    args: [targetToken as `0x${string}`],
  });

  console.log('Current token state from getTokenV7:');
  // @ts-ignore
  console.log(`  Tax Rate: ${tokenInfo.taxRate} (${Number(tokenInfo.taxRate) / 100}%)`);
  // @ts-ignore
  console.log(`  Token Version: ${tokenInfo.tokenVersion}`);

  // Search for the token creation block by looking at TokenCreated events
  const latestBlock = await client.getBlockNumber();
  console.log(`\nSearching for token events around block ${latestBlock}...`);

  // Search back 3000 blocks
  const fromBlock = latestBlock - 3000n;

  const logs = await client.getLogs({
    address: PORTAL_ADDRESS,
    fromBlock,
    toBlock: latestBlock,
  });

  // Filter for our token
  const tokenLower = targetToken.toLowerCase().slice(2);
  const tokenLogs = logs.filter(log => log.data.toLowerCase().includes(tokenLower));

  console.log(`\nFound ${tokenLogs.length} events for this token\n`);

  // Group by transaction
  const txGroups = new Map<string, typeof tokenLogs>();
  for (const log of tokenLogs) {
    const txHash = log.transactionHash;
    if (!txGroups.has(txHash)) {
      txGroups.set(txHash, []);
    }
    txGroups.get(txHash)!.push(log);
  }

  console.log(`Events grouped by ${txGroups.size} transactions:\n`);

  // Show first 3 transactions with their events
  let count = 0;
  for (const [txHash, logs] of txGroups) {
    if (count >= 3) break;
    count++;

    console.log(`Transaction: ${txHash}`);
    console.log(`  Block: ${logs[0].blockNumber}`);

    for (const log of logs) {
      const eventName = KNOWN_EVENTS[log.topics[0] || ''] || 'Unknown';
      console.log(`  Event: ${eventName}`);
      console.log(`    Topic0: ${log.topics[0]}`);
      console.log(`    Data length: ${log.data.length}`);

      // Decode based on data length
      const data = log.data.slice(2);

      if (data.length === 192) {
        // 3 params
        const p1 = '0x' + data.slice(24, 64);
        const p2 = BigInt('0x' + data.slice(64, 128)).toString();
        const p3 = '0x' + data.slice(152, 192);
        console.log(`    Params: token=${p1}, value=${p2}, addr=${p3}`);
      } else if (data.length === 128) {
        // 2 params
        const p1 = '0x' + data.slice(24, 64);
        const p2 = BigInt('0x' + data.slice(64, 128)).toString();
        console.log(`    Params: token=${p1}, value=${p2}`);
      } else if (data.length === 256) {
        // 4 params
        const p1 = '0x' + data.slice(24, 64);
        const p2 = BigInt('0x' + data.slice(64, 128)).toString();
        const p3 = BigInt('0x' + data.slice(128, 192)).toString();
        const p4 = BigInt('0x' + data.slice(192, 256)).toString();
        console.log(`    Params: ${p1}, ${p2}, ${p3}, ${p4}`);
      }
    }
    console.log();
  }

  // Count event types
  console.log('\n=== Event type distribution ===');
  const eventCounts = new Map<string, number>();
  for (const log of tokenLogs) {
    const topic = log.topics[0] || 'none';
    eventCounts.set(topic, (eventCounts.get(topic) || 0) + 1);
  }

  for (const [topic, count] of eventCounts) {
    const name = KNOWN_EVENTS[topic] || 'Unknown';
    console.log(`${name}: ${count}`);
  }
}

main().catch(console.error);
