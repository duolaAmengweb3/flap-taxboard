import { createPublicClient, http, parseAbi, keccak256, encodePacked, toHex, pad } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://bsc-rpc.publicnode.com'),
});

const PORTAL = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0';
const TARGET_TOKEN = '0xce3b7fe308929c286ea3edb4ea5dc34d88457777';
const EXPECTED_BENEFICIARY = '0xA8645F5C41D86514c18A787b9e162d0ddC122f74';

// 尝试各种可能的 Portal 函数
const possiblePortalFunctions = [
  'function flapTokenTax(address token) view returns (uint256 rate, address beneficiary)',
  'function getTax(address token) view returns (uint256 rate, address beneficiary)',
  'function taxInfo(address token) view returns (uint256 rate, address beneficiary)',
  'function tokenTax(address token) view returns (uint256 rate, address beneficiary)',
  'function getTokenTax(address token) view returns (uint256 rate, address beneficiary)',
  'function beneficiary(address token) view returns (address)',
  'function tokenBeneficiary(address token) view returns (address)',
  'function getTaxBeneficiary(address token) view returns (address)',
];

async function main() {
  console.log(`=== Querying Portal Contract for Tax Info ===`);
  console.log(`Portal: ${PORTAL}`);
  console.log(`Token: ${TARGET_TOKEN}`);
  console.log(`Expected Beneficiary: ${EXPECTED_BENEFICIARY}\n`);

  // 尝试调用 Portal 函数
  console.log(`=== Trying Portal Functions ===\n`);

  for (const funcSig of possiblePortalFunctions) {
    try {
      const abi = parseAbi([funcSig]);
      const funcName = funcSig.match(/function (\w+)/)?.[1];

      const result = await client.readContract({
        address: PORTAL as `0x${string}`,
        abi,
        functionName: funcName!,
        args: [TARGET_TOKEN as `0x${string}`],
      });

      console.log(`✅ ${funcName}(token): ${JSON.stringify(result)}`);
    } catch (e: any) {
      const funcName = funcSig.match(/function (\w+)/)?.[1];
      // console.log(`❌ ${funcName}(): failed`);
    }
  }

  // 尝试使用 getTokenV7 的完整结构
  console.log(`\n=== Trying getTokenV7 with Different Return Types ===\n`);

  // 尝试带更多字段的 getTokenV7
  const getTokenV7Variants = [
    // 原始的 10 字段版本
    'function getTokenV7(address token) view returns (uint8 status, uint256 reserve, uint256 circulatingSupply, uint256 price, uint8 tokenVersion, uint16 taxRate, uint32 totalSupply, address creator, uint64 createTime, string uri)',
    // 可能有 beneficiary 的版本
    'function getTokenV7(address token) view returns (uint8 status, uint256 reserve, uint256 circulatingSupply, uint256 price, uint8 tokenVersion, uint16 taxRate, address beneficiary, uint32 totalSupply, address creator, uint64 createTime, string uri)',
    // 另一种可能
    'function getTokenV7(address token) view returns (uint8 status, uint256 reserve, uint256 circulatingSupply, uint256 price, uint8 tokenVersion, uint16 taxRate, uint32 totalSupply, address creator, uint64 createTime, string uri, address beneficiary)',
  ];

  for (let i = 0; i < getTokenV7Variants.length; i++) {
    try {
      const abi = parseAbi([getTokenV7Variants[i]]);
      const result = await client.readContract({
        address: PORTAL as `0x${string}`,
        abi,
        functionName: 'getTokenV7',
        args: [TARGET_TOKEN as `0x${string}`],
      });

      console.log(`Variant ${i + 1} worked:`);
      console.log(result);
    } catch (e: any) {
      // console.log(`Variant ${i + 1} failed: ${e.message?.slice(0, 80)}`);
    }
  }

  // 尝试读取 Portal 的存储槽 - 搜索 mapping
  console.log(`\n=== Searching Portal Storage for Token Mapping ===\n`);

  const beneficiaryLower = EXPECTED_BENEFICIARY.toLowerCase();

  // 在 Solidity 中, mapping(address => struct) 的存储位置是 keccak256(abi.encode(key, slot))
  // 我们需要找到正确的 slot

  for (let baseSlot = 0; baseSlot <= 50; baseSlot++) {
    // 计算 mapping slot
    const encodedKey = encodePacked(
      ['address', 'uint256'],
      [TARGET_TOKEN as `0x${string}`, BigInt(baseSlot)]
    );
    const slotHash = keccak256(
      pad(TARGET_TOKEN as `0x${string}`, { size: 32 }) +
        pad(toHex(BigInt(baseSlot)), { size: 32 }).slice(2) as `0x${string}`
    );

    // 读取这个 slot 和后续几个（因为 struct 会占用连续的 slot）
    for (let offset = 0; offset <= 3; offset++) {
      const slotToRead = BigInt(slotHash) + BigInt(offset);
      const slotHex = `0x${slotToRead.toString(16).padStart(64, '0')}` as `0x${string}`;

      try {
        const value = await client.getStorageAt({
          address: PORTAL as `0x${string}`,
          slot: slotHex,
        });

        if (value && value !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
          const valueStr = value.toLowerCase();
          const isBeneficiary = valueStr.includes(beneficiaryLower.slice(2));
          const isToken = valueStr.includes(TARGET_TOKEN.toLowerCase().slice(2));

          if (isBeneficiary) {
            console.log(`⭐ FOUND BENEFICIARY at baseSlot=${baseSlot}, offset=${offset}`);
            console.log(`  Value: ${value}`);
          } else if (!isToken && valueStr !== '0x0000000000000000000000000000000000000000000000000000000000000000') {
            // 看起来像地址的检查
            const looksLikeAddress = valueStr.startsWith('0x000000000000000000000000');
            if (looksLikeAddress) {
              const addr = '0x' + valueStr.slice(26);
              console.log(`baseSlot=${baseSlot}, offset=${offset}: address ${addr}`);
            }
          }
        }
      } catch (e) {
        // ignore
      }
    }
  }
}

main().catch(console.error);
