import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// Test token address from user's screenshot
const testToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';

// ABI as JSON format
const ABI = [
  {
    name: 'getTokenV7',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [
      {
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
      },
    ],
  },
] as const;

async function main() {
  console.log(`Testing token: ${testToken}`);
  console.log(`Portal: ${PORTAL_ADDRESS}`);

  // Try getTokenV7
  try {
    const result = await client.readContract({
      address: PORTAL_ADDRESS,
      abi: ABI,
      functionName: 'getTokenV7',
      args: [testToken as `0x${string}`],
    });
    console.log('\ngetTokenV7 result:');
    console.log(JSON.stringify(result, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2));

    // @ts-ignore
    const taxRate = result.taxRate;
    console.log(`\nTax Rate: ${taxRate} (${Number(taxRate) / 100}%)`);
  } catch (e: any) {
    console.log('getTokenV7 failed:', e.message?.slice(0, 300));
  }
}

main().catch(console.error);
