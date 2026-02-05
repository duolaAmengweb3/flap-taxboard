import { createPublicClient, http, encodeFunctionData, decodeFunctionResult } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const testToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';

// Mapping functions that might exist
const mappingFunctions = [
  // flapTokenTax(address) returns (uint256 taxRate, address beneficiary)
  {
    name: 'flapTokenTax',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: 'taxRate', type: 'uint256' },
      { name: 'beneficiary', type: 'address' },
    ],
  },
  // taxInfo(address) returns (uint256, address)
  {
    name: 'taxInfo',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: '', type: 'uint256' },
      { name: '', type: 'address' },
    ],
  },
  // tokenTaxInfo(address) returns (uint256, address)
  {
    name: 'tokenTaxInfo',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: '', type: 'uint256' },
      { name: '', type: 'address' },
    ],
  },
  // taxConfig(address) returns (uint256, address)
  {
    name: 'taxConfig',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      { name: '', type: 'uint256' },
      { name: '', type: 'address' },
    ],
  },
  // Try struct return
  {
    name: 'flapTokenTax',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'taxRate', type: 'uint256' },
          { name: 'beneficiary', type: 'address' },
        ],
      },
    ],
  },
];

async function main() {
  console.log(`Testing Portal: ${PORTAL_ADDRESS}`);
  console.log(`Token: ${testToken}`);
  console.log(`Expected beneficiary: 0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250`);
  console.log();

  for (const func of mappingFunctions) {
    const abi = [{ type: 'function', stateMutability: 'view', ...func }];
    try {
      const result = await client.readContract({
        address: PORTAL_ADDRESS,
        abi: abi as any,
        functionName: func.name as any,
        args: [testToken as `0x${string}`],
      });
      console.log(`✓ ${func.name}:`, JSON.stringify(result, (_, v) => typeof v === 'bigint' ? v.toString() : v));
    } catch (e: any) {
      const msg = e.message || '';
      if (msg.includes('reverted') || msg.includes('not found') || msg.includes('returned no data')) {
        console.log(`✗ ${func.name}: not found/no data`);
      } else {
        console.log(`✗ ${func.name}: ${msg.slice(0, 80)}`);
      }
    }
  }
}

main().catch(console.error);
