import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const testToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';

// Try different function signatures to get beneficiary
const possibleFunctions = [
  {
    name: 'getTaxInfo',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: 'taxRate', type: 'uint256' },
      { name: 'beneficiary', type: 'address' },
    ],
  },
  {
    name: 'tokenTax',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: 'taxRate', type: 'uint256' },
      { name: 'beneficiary', type: 'address' },
    ],
  },
  {
    name: 'taxInfo',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: 'taxRate', type: 'uint256' },
      { name: 'beneficiary', type: 'address' },
    ],
  },
  {
    name: 'getBeneficiary',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'beneficiary',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'tokenBeneficiary',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [{ name: '', type: 'address' }],
  },
  // Map-style storage
  {
    name: 'flapTokenTax',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: 'taxRate', type: 'uint256' },
      { name: 'beneficiary', type: 'address' },
    ],
  },
] as const;

async function main() {
  console.log(`Testing token: ${testToken}`);
  console.log(`Expected beneficiary: 0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250`);
  console.log();

  for (const func of possibleFunctions) {
    try {
      const result = await client.readContract({
        address: PORTAL_ADDRESS,
        abi: [func],
        functionName: func.name as any,
        args: [testToken as `0x${string}`],
      });
      console.log(`✓ ${func.name}:`, JSON.stringify(result, (_, v) => typeof v === 'bigint' ? v.toString() : v));
    } catch (e: any) {
      const msg = e.message || '';
      if (msg.includes('reverted') || msg.includes('not found')) {
        console.log(`✗ ${func.name}: function not found or reverted`);
      } else {
        console.log(`✗ ${func.name}: ${msg.slice(0, 100)}`);
      }
    }
  }
}

main().catch(console.error);
