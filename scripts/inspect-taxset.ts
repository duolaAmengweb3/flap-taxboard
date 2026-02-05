import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';

// The token from screenshot
const targetToken = '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';

async function main() {
  console.log(`Inspecting TaxSet event for token ${targetToken}\n`);

  const latestBlock = await client.getBlockNumber();
  const fromBlock = latestBlock - 3000n;

  // Get TaxSet events
  const logs = await client.getLogs({
    address: PORTAL as `0x${string}`,
    topics: [TAX_SET_TOPIC],
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} TaxSet events total\n`);

  // Find events for our token
  const tokenLower = targetToken.toLowerCase().slice(2);
  const tokenLogs = logs.filter(log => log.data.toLowerCase().includes(tokenLower));

  console.log(`Found ${tokenLogs.length} TaxSet events for target token\n`);

  for (const log of tokenLogs) {
    console.log('=== TaxSet Event ===');
    console.log(`Block: ${log.blockNumber}`);
    console.log(`TxHash: ${log.transactionHash}`);
    console.log(`Data: ${log.data}`);
    console.log();

    // Parse the data
    const data = log.data.slice(2);
    console.log('Parsed:');
    console.log(`  Slot 0 (0-64):   ${data.slice(0, 64)}`);
    console.log(`  Slot 1 (64-128): ${data.slice(64, 128)}`);
    console.log(`  Slot 2 (128-192):${data.slice(128, 192)}`);
    console.log();

    // Interpret
    const token = '0x' + data.slice(24, 64);
    const taxRate = BigInt('0x' + data.slice(64, 128));
    const beneficiary = '0x' + data.slice(152, 192);

    console.log('Interpreted:');
    console.log(`  Token: ${token}`);
    console.log(`  TaxRate: ${taxRate} (${Number(taxRate) / 100}%)`);
    console.log(`  Beneficiary: ${beneficiary}`);
  }

  // Also get the transaction receipt for the creation tx
  if (tokenLogs.length > 0) {
    const txHash = tokenLogs[0].transactionHash;
    console.log(`\n=== Checking all logs in creation transaction ${txHash} ===\n`);

    const receipt = await client.getTransactionReceipt({ hash: txHash });

    // Show all logs in this transaction from Portal
    const portalLogs = receipt.logs.filter(l => l.address.toLowerCase() === PORTAL.toLowerCase());
    console.log(`Found ${portalLogs.length} logs from Portal in this transaction\n`);

    for (let i = 0; i < portalLogs.length; i++) {
      const log = portalLogs[i];
      console.log(`Log ${i}:`);
      console.log(`  Topic0: ${log.topics[0]}`);
      console.log(`  Data length: ${log.data.length}`);

      // If it's TaxSet, show details
      if (log.topics[0] === TAX_SET_TOPIC) {
        const data = log.data.slice(2);
        const token = '0x' + data.slice(24, 64);
        const taxRate = BigInt('0x' + data.slice(64, 128));
        const beneficiary = '0x' + data.slice(152, 192);
        console.log(`  [TaxSet] token=${token}, rate=${taxRate}, beneficiary=${beneficiary}`);
      }
      console.log();
    }
  }
}

main().catch(console.error);
