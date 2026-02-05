import { createPublicClient, http, parseAbi } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const TARGET_TOKEN = '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';
const EXPECTED_BENEFICIARY = '0xA8645F5C41D86514c18A787b9e162d0ddC122f74';

// 可能的 ABI - 尝试各种可能的函数名
const possibleFunctions = [
  'function beneficiary() view returns (address)',
  'function taxBeneficiary() view returns (address)',
  'function taxRecipient() view returns (address)',
  'function feeRecipient() view returns (address)',
  'function taxReceiver() view returns (address)',
  'function owner() view returns (address)',
  'function taxRate() view returns (uint256)',
  'function flapTokenTax() view returns (uint256 rate, address beneficiary)',
  'function getTax() view returns (uint256 rate, address beneficiary)',
  'function tax() view returns (uint256 rate, address beneficiary)',
];

async function main() {
  console.log(`=== Querying Token Contract ===`);
  console.log(`Token: ${TARGET_TOKEN}`);
  console.log(`Expected Beneficiary: ${EXPECTED_BENEFICIARY}\n`);

  // 尝试调用每个可能的函数
  for (const funcSig of possibleFunctions) {
    try {
      const abi = parseAbi([funcSig]);
      const funcName = funcSig.match(/function (\w+)/)?.[1];

      const result = await client.readContract({
        address: TARGET_TOKEN as `0x${string}`,
        abi,
        functionName: funcName!,
      });

      console.log(`✅ ${funcName}(): ${JSON.stringify(result)}`);
    } catch (e: any) {
      const funcName = funcSig.match(/function (\w+)/)?.[1];
      // console.log(`❌ ${funcName}(): ${e.message?.slice(0, 50)}...`);
    }
  }

  // 尝试直接读取存储槽
  console.log(`\n=== Reading Storage Slots ===\n`);

  // 尝试一些常见的存储槽位置
  const slotsToCheck = [
    { slot: 0, name: 'slot 0' },
    { slot: 1, name: 'slot 1' },
    { slot: 2, name: 'slot 2' },
    { slot: 3, name: 'slot 3' },
    { slot: 4, name: 'slot 4' },
    { slot: 5, name: 'slot 5' },
    { slot: 6, name: 'slot 6' },
    { slot: 7, name: 'slot 7' },
    { slot: 8, name: 'slot 8' },
    { slot: 9, name: 'slot 9' },
    { slot: 10, name: 'slot 10' },
    { slot: 50, name: 'slot 50 (maybe tax related)' },
    { slot: 100, name: 'slot 100' },
  ];

  const beneficiaryLower = EXPECTED_BENEFICIARY.toLowerCase().slice(2);

  for (const { slot, name } of slotsToCheck) {
    try {
      const value = await client.getStorageAt({
        address: TARGET_TOKEN as `0x${string}`,
        slot: `0x${slot.toString(16).padStart(64, '0')}` as `0x${string}`,
      });

      if (value && value !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
        const contains = value.toLowerCase().includes(beneficiaryLower);
        console.log(`${name}: ${value}${contains ? ' ⭐ CONTAINS BENEFICIARY!' : ''}`);
      }
    } catch (e) {
      // ignore
    }
  }

  // 特别检查：如果税收信息存在特定 slot
  console.log(`\n=== Checking Tax-related Slots ===\n`);

  // Flap 代币可能使用特定的存储布局
  // 通常 ERC20 标准的 slot 是固定的：
  // 0: name
  // 1: symbol
  // 2: decimals
  // 3: totalSupply
  // 4: balanceOf mapping
  // ...
  // taxRate 和 beneficiary 可能在后面的 slot

  // 读取更多 slot
  for (let i = 0; i <= 20; i++) {
    try {
      const value = await client.getStorageAt({
        address: TARGET_TOKEN as `0x${string}`,
        slot: `0x${i.toString(16).padStart(64, '0')}` as `0x${string}`,
      });

      if (value && value !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
        const contains = value.toLowerCase().includes(beneficiaryLower);
        // 检查是否看起来像地址（高位是零）
        const looksLikeAddress = value.startsWith('0x000000000000000000000000');
        if (looksLikeAddress) {
          const addr = '0x' + value.slice(26);
          console.log(`Slot ${i}: looks like address: ${addr}${contains ? ' ⭐ BENEFICIARY!' : ''}`);
        } else {
          console.log(`Slot ${i}: ${value}${contains ? ' ⭐ CONTAINS BENEFICIARY!' : ''}`);
        }
      }
    } catch (e) {
      // ignore
    }
  }
}

main().catch(console.error);
