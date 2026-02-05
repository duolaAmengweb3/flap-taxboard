import { createPublicClient, http, keccak256, toHex } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const targetToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';
const expectedBeneficiary = '0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250';

// Compute potential event signatures
const eventSignatures = [
  'BeneficiarySet(address,address)',
  'TokenBeneficiarySet(address,address)',
  'FlapTokenBeneficiarySet(address,address)',
  'SetBeneficiary(address,address)',
  'VaultSet(address,address)',
  'TaxReceiverSet(address,address)',
];

async function main() {
  console.log('=== Checking potential beneficiary event signatures ===\n');

  for (const sig of eventSignatures) {
    const hash = keccak256(toHex(sig));
    console.log(`${sig}: ${hash}`);
  }

  console.log('\n=== Searching for beneficiary address in recent logs ===\n');

  const latestBlock = await client.getBlockNumber();
  const fromBlock = latestBlock - 5000n;

  console.log(`Searching blocks ${fromBlock} to ${latestBlock}...`);

  const logs = await client.getLogs({
    address: PORTAL_ADDRESS,
    fromBlock,
    toBlock: latestBlock,
  });

  console.log(`Found ${logs.length} total logs\n`);

  // Search for the beneficiary address in any log
  const beneficiaryLower = expectedBeneficiary.toLowerCase().slice(2);

  const matchingLogs = logs.filter(log => {
    const dataLower = log.data.toLowerCase();
    for (const topic of log.topics) {
      if (topic && topic.toLowerCase().includes(beneficiaryLower)) return true;
    }
    return dataLower.includes(beneficiaryLower);
  });

  console.log(`Found ${matchingLogs.length} logs containing beneficiary address ${expectedBeneficiary}\n`);

  for (const log of matchingLogs.slice(0, 10)) {
    console.log(`Block: ${log.blockNumber}`);
    console.log(`TxHash: ${log.transactionHash}`);
    console.log(`Topic0: ${log.topics[0]}`);
    console.log(`Data: ${log.data.slice(0, 200)}...`);
    console.log('---');
  }

  // Also check for the target token to see all its events
  console.log(`\n=== All unique event signatures for token ${targetToken} ===\n`);

  const tokenLower = targetToken.toLowerCase().slice(2);
  const tokenLogs = logs.filter(log => log.data.toLowerCase().includes(tokenLower));

  const uniqueTopics = new Set(tokenLogs.map(l => l.topics[0]));
  console.log('Unique topic0 values:');
  for (const topic of uniqueTopics) {
    console.log(topic);
  }
}

main().catch(console.error);
