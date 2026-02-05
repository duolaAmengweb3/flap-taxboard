import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const testToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';
const expectedBeneficiary = '0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250'.toLowerCase();

// The suspected tax set event signature
const SUSPECTED_TAX_SET_SIG = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';

async function main() {
  console.log(`Searching for events related to token: ${testToken}`);
  console.log(`Expected beneficiary: ${expectedBeneficiary}`);
  console.log();

  const latestBlock = await client.getBlockNumber();
  console.log(`Latest block: ${latestBlock}`);

  // Search in larger ranges
  const ranges = [
    [latestBlock - 5000n, latestBlock],
    [latestBlock - 10000n, latestBlock - 5000n],
    [latestBlock - 20000n, latestBlock - 10000n],
  ];

  for (const [fromBlock, toBlock] of ranges) {
    console.log(`\nSearching blocks ${fromBlock} to ${toBlock}...`);

    try {
      const logs = await client.getLogs({
        address: PORTAL_ADDRESS,
        fromBlock,
        toBlock,
      });

      console.log(`Found ${logs.length} total logs`);

      // Find logs for our specific token
      const tokenLogs = logs.filter(log => {
        const data = log.data.toLowerCase();
        return data.includes(testToken.slice(2).toLowerCase());
      });

      console.log(`Found ${tokenLogs.length} logs for target token`);

      for (const log of tokenLogs) {
        console.log(`  Signature: ${log.topics[0]}`);

        // If it's the suspected tax set event
        if (log.topics[0] === SUSPECTED_TAX_SET_SIG) {
          const data = log.data.slice(2);
          const token = '0x' + data.slice(24, 64);
          const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
          const beneficiary = '0x' + data.slice(152, 192);

          console.log(`    Token: ${token}`);
          console.log(`    TaxRate: ${taxRate} (${taxRate / 100}%)`);
          console.log(`    Beneficiary: ${beneficiary}`);

          if (beneficiary.toLowerCase() === expectedBeneficiary) {
            console.log(`    ✓ FOUND EXPECTED BENEFICIARY!`);
          }
        }
      }

      // Also check for the expected beneficiary in any log
      const beneficiaryLogs = logs.filter(log => {
        const data = log.data.toLowerCase();
        return data.includes(expectedBeneficiary.slice(2).toLowerCase());
      });

      if (beneficiaryLogs.length > 0) {
        console.log(`\nFound ${beneficiaryLogs.length} logs containing expected beneficiary:`);
        for (const log of beneficiaryLogs.slice(0, 3)) {
          console.log(`  Signature: ${log.topics[0]}`);
          console.log(`  Data: ${log.data.slice(0, 200)}...`);
        }
      }

    } catch (e: any) {
      console.log(`Error: ${e.message?.slice(0, 100)}`);
    }
  }
}

main().catch(console.error);
