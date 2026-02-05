import { createPublicClient, http, keccak256, toHex } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

// Test various possible event signatures
const variations = [
  'FlapTokenTaxSet(address,uint256,address)',
  'TaxSet(address,uint256,address)',
  'TokenTaxSet(address,uint256,address)',
  'SetTax(address,uint256,address)',
  'TaxUpdated(address,uint256,address)',
  'TaxConfigured(address,uint256,address)',
  'TokenTaxConfigured(address,uint256,address)',
  'FlapTaxSet(address,uint256,address)',
  'TaxInfoSet(address,uint256,address)',
  'BeneficiarySet(address,uint256,address)',
  // Different order
  'TaxSet(address,address,uint256)',
  'FlapTokenTaxSet(address,address,uint256)',
  // Indexed variations
  'FlapTokenTaxSet(address indexed,uint256,address)',
  'TaxSet(address indexed,uint256,address)',
];

console.log('Checking event signatures:');
console.log('Target: 0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374');
console.log();

for (const sig of variations) {
  const hash = keccak256(toHex(sig));
  const match = hash === '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
  if (match) {
    console.log(`✓ MATCH: ${sig}`);
    console.log(`  Hash: ${hash}`);
  }
}

// Also try with tuple
const tupleVariations = [
  'TaxSet(address,(uint256,address))',
  'FlapTokenTaxSet(address,(uint256,address))',
];

for (const sig of tupleVariations) {
  const hash = keccak256(toHex(sig));
  const match = hash === '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
  if (match) {
    console.log(`✓ MATCH (tuple): ${sig}`);
    console.log(`  Hash: ${hash}`);
  }
}

console.log('\nComputed hashes:');
for (const sig of variations.slice(0, 5)) {
  console.log(`${sig}: ${keccak256(toHex(sig))}`);
}
