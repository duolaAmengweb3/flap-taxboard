import { createPublicClient, http, parseAbi, formatUnits } from 'viem';
import { bsc } from 'viem/chains';

const client = createPublicClient({
  chain: bsc,
  transport: http('https://api.zan.top/node/v1/bsc/mainnet/77f416d5aad1442390728cc4b218e58f'),
});

const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0' as const;
const TOKEN_ADDRESS = '0x9214aa16944dd2a6de18514e511fe2d63dc97777' as const;

// 已知的 quote token 地址
const KNOWN_TOKENS: Record<string, { name: string; decimals: number }> = {
  '0x55d398326f99059ff775485246999027b3197955': { name: 'USDT', decimals: 18 },
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c': { name: 'WBNB', decimals: 18 },
  '0xe9e7cea3dedca5984780bafc599bd69add087d56': { name: 'BUSD', decimals: 18 },
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { name: 'USDC', decimals: 18 },
};

// Portal ABI - 使用正确的函数
const portalAbi = parseAbi([
  'function tokenQuote(address token) view returns (address)',
  'function tokenBeneficiary(address token) view returns (address)',
  'function tokenTaxRate(address token) view returns (uint256)',
]);

// ERC20 ABI
const erc20Abi = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
]);

async function check() {
  console.log('=== 检查代币的 Quote Token ===\n');
  console.log('代币地址:', TOKEN_ADDRESS);

  try {
    // 获取 quote token
    const quoteToken = await client.readContract({
      address: PORTAL_ADDRESS,
      abi: portalAbi,
      functionName: 'tokenQuote',
      args: [TOKEN_ADDRESS],
    });

    console.log('\nQuote Token 地址:', quoteToken);

    const knownToken = KNOWN_TOKENS[quoteToken.toLowerCase()];
    if (knownToken) {
      console.log('Quote Token 名称:', knownToken.name);
      console.log('Quote Token 精度:', knownToken.decimals);
    } else if (quoteToken !== '0x0000000000000000000000000000000000000000') {
      // 查询 ERC20 信息
      try {
        const [name, symbol, decimals] = await Promise.all([
          client.readContract({ address: quoteToken, abi: erc20Abi, functionName: 'name' }),
          client.readContract({ address: quoteToken, abi: erc20Abi, functionName: 'symbol' }),
          client.readContract({ address: quoteToken, abi: erc20Abi, functionName: 'decimals' }),
        ]);
        console.log('Quote Token 名称:', name);
        console.log('Quote Token Symbol:', symbol);
        console.log('Quote Token 精度:', decimals);
      } catch {
        console.log('无法获取 Quote Token 信息');
      }
    } else {
      console.log('Quote Token 是零地址（可能是 BNB）');
    }

    // 获取 beneficiary
    const beneficiary = await client.readContract({
      address: PORTAL_ADDRESS,
      abi: portalAbi,
      functionName: 'tokenBeneficiary',
      args: [TOKEN_ADDRESS],
    });
    console.log('\nBeneficiary:', beneficiary);

    // 获取税率
    const taxRate = await client.readContract({
      address: PORTAL_ADDRESS,
      abi: portalAbi,
      functionName: 'tokenTaxRate',
      args: [TOKEN_ADDRESS],
    });
    console.log('税率:', Number(taxRate) / 100, '%');

  } catch (err: any) {
    console.log('查询失败:', err.message);
  }
}

check().catch(console.error);
