import { createPublicClient, http, keccak256, toHex, slice, hexToNumber } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const targetToken = '0x59344cf8107379c4d4eca1b1e3638184f1497777';
const expectedBeneficiary = '0xab7Cb222F45748b5d7A0Bf3F4e0bb21E15B20250';

// First, we need to find the creation transaction
// We can get this from the token's first transfer event or contract creation

async function main() {
  console.log(`Target token: ${targetToken}`);
  console.log(`Expected beneficiary: ${expectedBeneficiary}\n`);

  // Get the token's creation info from getTokenV7
  const tokenInfo = await client.readContract({
    address: PORTAL_ADDRESS,
    abi: [{
      name: 'getTokenV7',
      type: 'function',
      stateMutability: 'view',
      inputs: [{ name: 'token', type: 'address' }],
      outputs: [{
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
      }],
    }],
    functionName: 'getTokenV7',
    args: [targetToken as `0x${string}`],
  });

  console.log('Token Info from getTokenV7:');
  // @ts-ignore
  console.log(`  Token Version: ${tokenInfo.tokenVersion}`);
  // @ts-ignore
  console.log(`  Tax Rate: ${tokenInfo.taxRate} (${Number(tokenInfo.taxRate) / 100}%)`);
  // @ts-ignore
  console.log(`  Extension ID: ${tokenInfo.extensionID}`);

  // Get the token contract's code to confirm it exists
  const code = await client.getBytecode({ address: targetToken as `0x${string}` });
  console.log(`\nToken contract exists: ${code ? 'Yes' : 'No'}`);

  // Try to read storage slots for beneficiary
  // Common storage patterns for tax tokens
  console.log('\n=== Trying to read storage slots ===');

  // Try various slots that might contain the beneficiary
  for (let i = 0; i < 20; i++) {
    const slotHex = `0x${i.toString(16).padStart(64, '0')}` as `0x${string}`;
    try {
      const value = await client.getStorageAt({
        address: targetToken as `0x${string}`,
        slot: slotHex,
      });

      if (value && value !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
        // Check if this looks like an address
        const potentialAddress = '0x' + value.slice(26);
        console.log(`Slot ${i}: ${value}`);
        if (value.slice(2, 26) === '000000000000000000000000') {
          console.log(`  -> Potential address: ${potentialAddress}`);
          if (potentialAddress.toLowerCase() === expectedBeneficiary.toLowerCase()) {
            console.log(`  -> MATCH! This is the beneficiary!`);
          }
        }
      }
    } catch (e) {
      // Ignore errors
    }
  }

  // Also check the storage slot for mapping(address => TaxInfo)
  // keccak256(abi.encode(token, slot))
  console.log('\n=== Checking Portal storage for token tax info ===');

  for (let i = 0; i < 50; i++) {
    // Calculate mapping slot: keccak256(token . slot)
    const paddedToken = targetToken.toLowerCase().slice(2).padStart(64, '0');
    const paddedSlot = i.toString(16).padStart(64, '0');
    const mappingKey = keccak256(`0x${paddedToken}${paddedSlot}` as `0x${string}`);

    try {
      const value = await client.getStorageAt({
        address: PORTAL_ADDRESS,
        slot: mappingKey,
      });

      if (value && value !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
        console.log(`Mapping slot ${i}:`);
        console.log(`  Key: ${mappingKey}`);
        console.log(`  Value: ${value}`);

        // Also check the next slot (for struct members)
        const nextSlot = BigInt(mappingKey) + 1n;
        const nextSlotHex = `0x${nextSlot.toString(16).padStart(64, '0')}` as `0x${string}`;
        const nextValue = await client.getStorageAt({
          address: PORTAL_ADDRESS,
          slot: nextSlotHex,
        });
        if (nextValue && nextValue !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
          console.log(`  Next slot value: ${nextValue}`);
          const potentialAddress = '0x' + nextValue.slice(26);
          if (potentialAddress.toLowerCase() === expectedBeneficiary.toLowerCase()) {
            console.log(`  -> MATCH! Beneficiary found in Portal storage!`);
          }
        }
      }
    } catch (e) {
      // Ignore
    }
  }
}

main().catch(console.error);
