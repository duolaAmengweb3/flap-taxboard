import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

// Token with known beneficiary
const tokenAddress = '0x59344cf8107379c4d4eca1b1e3638184f1497777';
const expectedBeneficiary = '0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250';

// Try various function names on the TOKEN contract
const funcs = [
  { name: 'beneficiary', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'taxBeneficiary', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'vault', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'feeRecipient', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'treasury', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'taxReceiver', inputs: [], outputs: [{ type: 'address' }] },
  { name: 'feeTo', inputs: [], outputs: [{ type: 'address' }] },
];

async function main() {
  console.log(`Token: ${tokenAddress}`);
  console.log(`Expected beneficiary: ${expectedBeneficiary}\n`);

  for (const func of funcs) {
    const abi = [{ type: 'function', stateMutability: 'view', ...func }];
    try {
      const result = await client.readContract({
        address: tokenAddress as `0x${string}`,
        abi: abi as any,
        functionName: func.name as any,
        args: [],
      });
      console.log(`✓ ${func.name}(): ${result}`);
      if (String(result).toLowerCase() === expectedBeneficiary.toLowerCase()) {
        console.log(`  ^ MATCH!`);
      }
    } catch {
      console.log(`✗ ${func.name}(): not found`);
    }
  }

  // Also try on Portal
  console.log('\n--- Portal contract ---');
  const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
  const portalFuncs = [
    { name: 'tokenBeneficiary', inputs: [{ type: 'address' }], outputs: [{ type: 'address' }] },
    { name: 'getBeneficiary', inputs: [{ type: 'address' }], outputs: [{ type: 'address' }] },
    { name: 'flapTokenTax', inputs: [{ type: 'address' }], outputs: [{ type: 'uint256' }, { type: 'address' }] },
  ];

  for (const func of portalFuncs) {
    const abi = [{ type: 'function', stateMutability: 'view', ...func }];
    try {
      const result = await client.readContract({
        address: PORTAL as `0x${string}`,
        abi: abi as any,
        functionName: func.name as any,
        args: [tokenAddress],
      });
      console.log(`✓ ${func.name}(token): ${JSON.stringify(result, (_, v) => typeof v === 'bigint' ? v.toString() : v)}`);
    } catch {
      console.log(`✗ ${func.name}(token): not found`);
    }
  }
}

main().catch(console.error);
