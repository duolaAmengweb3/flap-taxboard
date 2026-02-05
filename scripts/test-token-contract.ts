import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const testToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';

// Functions that might be on the token contract itself
const possibleFunctions = [
  {
    name: 'taxBeneficiary',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'beneficiary',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'vault',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'taxReceiver',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'feeRecipient',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'taxRate',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'owner',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
] as const;

async function main() {
  console.log(`Testing token contract: ${testToken}`);
  console.log(`Expected beneficiary: 0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250`);
  console.log();

  for (const func of possibleFunctions) {
    try {
      const result = await client.readContract({
        address: testToken as `0x${string}`,
        abi: [func],
        functionName: func.name as any,
        args: [],
      });
      console.log(`✓ ${func.name}:`, JSON.stringify(result, (_, v) => typeof v === 'bigint' ? v.toString() : v));
    } catch (e: any) {
      const msg = e.message || '';
      if (msg.includes('reverted') || msg.includes('not found') || msg.includes('execution reverted')) {
        console.log(`✗ ${func.name}: not found/reverted`);
      } else {
        console.log(`✗ ${func.name}: ${msg.slice(0, 100)}`);
      }
    }
  }
}

main().catch(console.error);
