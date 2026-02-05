import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';

// Token to check
const tokenAddress = process.argv[2] || '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';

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
  console.log(`Checking token: ${tokenAddress}`);
  console.log(`Portal: ${PORTAL_ADDRESS}\n`);

  try {
    const result = await client.readContract({
      address: PORTAL_ADDRESS,
      abi: ABI,
      functionName: 'getTokenV7',
      args: [tokenAddress as `0x${string}`],
    });

    // @ts-ignore
    const taxRate = Number(result.taxRate);
    // @ts-ignore
    const tokenVersion = Number(result.tokenVersion);
    // @ts-ignore
    const status = Number(result.status);

    console.log('Token Info:');
    console.log(`  Status: ${status}`);
    console.log(`  Token Version: ${tokenVersion}`);
    console.log(`  Tax Rate: ${taxRate} (${taxRate / 100}%)`);
    console.log(`  Is Tax Token: ${tokenVersion >= 4 ? 'Yes (V' + tokenVersion + ')' : 'No'}`);

    if (taxRate > 0) {
      console.log(`\n⚠️  Token has tax rate ${taxRate / 100}% but we captured rate=0`);
      console.log('   This might mean the tax was set AFTER token creation');
    }
  } catch (e: any) {
    console.error('Error:', e.message?.slice(0, 200));
  }
}

main().catch(console.error);
