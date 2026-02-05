import { createPublicClient, http, keccak256, toHex } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

async function main() {
  const portalAddress = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

  // Get recent blocks
  const latestBlock = await client.getBlockNumber();
  console.log('Latest block:', latestBlock);

  // Calculate event signatures
  const eventSigs = {
    TokenCreated: keccak256(toHex('TokenCreated(uint256,address,uint256,address,string,string,string)')),
    TokenBought: keccak256(toHex('TokenBought(uint256,address,address,uint256,uint256,uint256,uint256)')),
    TokenSold: keccak256(toHex('TokenSold(uint256,address,address,uint256,uint256,uint256,uint256)')),
    FlapTokenTaxSet: keccak256(toHex('FlapTokenTaxSet(address,uint256,address)')),
  };

  console.log('\nEvent signatures:');
  for (const [name, sig] of Object.entries(eventSigs)) {
    console.log(`${name}: ${sig}`);
  }

  // Get all events from Portal for recent blocks
  const logs = await client.getLogs({
    address: portalAddress as `0x${string}`,
    fromBlock: latestBlock - 500n,
    toBlock: latestBlock,
  });

  console.log(`\nFound ${logs.length} logs in recent 500 blocks`);

  // Count by event type
  const counts: Record<string, number> = {};
  const unknownSigs = new Set<string>();

  for (const log of logs) {
    const sig = log.topics[0];
    let matched = false;
    for (const [name, expectedSig] of Object.entries(eventSigs)) {
      if (sig === expectedSig) {
        counts[name] = (counts[name] || 0) + 1;
        matched = true;
      }
    }
    if (!matched && sig) {
      unknownSigs.add(sig);
    }
  }

  console.log('\nEvent counts:');
  for (const [name, count] of Object.entries(counts)) {
    console.log(`${name}: ${count}`);
  }

  console.log('\nUnknown event signatures:');
  for (const sig of unknownSigs) {
    console.log(sig);
  }

  // Check for FlapTokenTaxSet events
  const taxSetLogs = logs.filter(log => log.topics[0] === eventSigs.FlapTokenTaxSet);
  console.log(`\nFlapTokenTaxSet events: ${taxSetLogs.length}`);
  if (taxSetLogs.length > 0) {
    console.log('Sample FlapTokenTaxSet log:');
    console.log(JSON.stringify(taxSetLogs[0], (_, v) => typeof v === 'bigint' ? v.toString() : v, 2));
  }

  // Look for the suspected TaxSet event signature
  const suspectedTaxSetSig = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
  const taxLogs = logs.filter(l => l.topics[0] === suspectedTaxSetSig);
  console.log(`\n=== Suspected TaxSet events (${taxLogs.length} total) ===`);

  // Find events with non-zero beneficiary
  for (const log of taxLogs.slice(0, 20)) {
    const data = log.data.slice(2);
    const token = '0x' + data.slice(24, 64);
    const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
    const beneficiary = '0x' + data.slice(152, 192);

    if (beneficiary !== '0x0000000000000000000000000000000000000000') {
      console.log(`Token: ${token}, TaxRate: ${taxRate} (${taxRate/100}%), Beneficiary: ${beneficiary}`);
    }
  }

  // Also check all events for the specific token the user mentioned
  const targetToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777'.toLowerCase();
  console.log(`\n=== Events for token ${targetToken} ===`);
  for (const log of logs) {
    if (log.data.toLowerCase().includes(targetToken.slice(2))) {
      console.log(`Signature: ${log.topics[0]}`);
      console.log(`Data: ${log.data.slice(0, 200)}...`);
    }
  }

  // Calculate possible event signature variations
  console.log('\n=== Testing different event signatures ===');
  const variations = [
    'FlapTokenTaxSet(address,uint256,address)',
    'TaxSet(address,uint256,address)',
    'TokenTaxSet(address,uint256,address)',
    'SetTax(address,uint256,address)',
    'TaxUpdated(address,uint256,address)',
  ];
  for (const sig of variations) {
    const hash = keccak256(toHex(sig));
    const found = unknownSigs.has(hash);
    console.log(`${sig}: ${hash} ${found ? '✓ FOUND' : ''}`);
  }
}

main().catch(console.error);
