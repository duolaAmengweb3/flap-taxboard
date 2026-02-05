// Portal contract address on BNB Chain
export const PORTAL_ADDRESS = '0xe2cE6ab80874Fa9Fa2aAE65D277Dd6B8e65C9De0' as const;

// 已知的 quote token 地址
export const KNOWN_QUOTE_TOKENS: Record<string, { symbol: string; decimals: number }> = {
  '0x55d398326f99059ff775485246999027b3197955': { symbol: 'USDT', decimals: 18 },
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c': { symbol: 'WBNB', decimals: 18 },
  '0xe9e7cea3dedca5984780bafc599bd69add087d56': { symbol: 'BUSD', decimals: 18 },
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { symbol: 'USDC', decimals: 18 },
};

// BNB 的标识（零地址或 WBNB）
export const BNB_QUOTE_TOKENS = new Set([
  '0x0000000000000000000000000000000000000000',
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c', // WBNB
]);

// Token information
export interface Token {
  address: string;
  name: string;
  symbol: string;
  creator: string;
  createdAt: number;
  taxRate: number;       // 0-10000 basis points
  beneficiary: string;   // Tax recipient address
  quoteToken: string;    // Quote token address (e.g., USDT, WBNB)
  quoteSymbol: string;   // Quote token symbol (e.g., 'USDT', 'BNB')
  totalVolume: string;   // Total trading volume (in quote token wei)
  totalTax: string;      // Total tax generated (in quote token wei)
}

// Address statistics for leaderboard
export interface AddressStats {
  address: string;
  tokenCount: number;        // Number of associated tokens
  totalTaxReceived: string;  // Cumulative tax received (BNB in wei)
  totalVolume: string;       // Total trading volume of associated tokens
  tokens: string[];          // Associated token addresses
  score: number;             // Weighted score for ranking
}

// Server -> Client messages
export type ServerMessage =
  | { type: 'token_created'; data: Token }
  | { type: 'token_traded'; data: { token: string; volume: string; tax: string; isBuy: boolean } }
  | { type: 'tax_set'; data: { token: string; taxRate: number; beneficiary: string } }
  | { type: 'snapshot'; data: { tokens: Token[]; leaderboard: AddressStats[] } }
  | { type: 'error'; data: { message: string } };

// Client -> Server messages
export type ClientMessage =
  | { type: 'subscribe'; filters?: FilterOptions }
  | { type: 'get_snapshot' };

// Filter options for the middle panel
export interface FilterOptions {
  taxRateMin?: number;      // Minimum tax rate (basis points)
  taxRateMax?: number;      // Maximum tax rate (basis points)
  createdAfter?: number;    // Unix timestamp
  createdBefore?: number;   // Unix timestamp
  minVolume?: string;       // Minimum volume in wei
  hasBeneficiary?: boolean; // Only tokens with beneficiary set
}

// Portal contract ABI (only the events we need)
// Note: All parameters are non-indexed based on actual contract events
export const PORTAL_ABI = [
  {
    type: 'event',
    name: 'TokenCreated',
    inputs: [
      { name: 'ts', type: 'uint256', indexed: false },
      { name: 'creator', type: 'address', indexed: false },
      { name: 'nonce', type: 'uint256', indexed: false },
      { name: 'token', type: 'address', indexed: false },
      { name: 'name', type: 'string', indexed: false },
      { name: 'symbol', type: 'string', indexed: false },
      { name: 'metaUri', type: 'string', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'TokenBought',
    inputs: [
      { name: 'ts', type: 'uint256', indexed: false },
      { name: 'token', type: 'address', indexed: false },
      { name: 'buyer', type: 'address', indexed: false },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'eth', type: 'uint256', indexed: false },
      { name: 'fee', type: 'uint256', indexed: false },
      { name: 'postPrice', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'TokenSold',
    inputs: [
      { name: 'ts', type: 'uint256', indexed: false },
      { name: 'token', type: 'address', indexed: false },
      { name: 'seller', type: 'address', indexed: false },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'eth', type: 'uint256', indexed: false },
      { name: 'fee', type: 'uint256', indexed: false },
      { name: 'postPrice', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'FlapTokenTaxSet',
    inputs: [
      { name: 'token', type: 'address', indexed: false },
      { name: 'taxRate', type: 'uint256', indexed: false },
      { name: 'beneficiary', type: 'address', indexed: false },
    ],
  },
] as const;
