// 已知的 quote token 地址
export const KNOWN_QUOTE_TOKENS: Record<string, { symbol: string; decimals: number }> = {
  '0x55d398326f99059ff775485246999027b3197955': { symbol: 'USDT', decimals: 18 },
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c': { symbol: 'WBNB', decimals: 18 },
  '0xe9e7cea3dedca5984780bafc599bd69add087d56': { symbol: 'BUSD', decimals: 18 },
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': { symbol: 'USDC', decimals: 18 },
};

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

// Time range options
export type TimeRange = '1h' | '24h' | '7d' | 'all';

// Tax rate range options
export type TaxRateRange = '0-1' | '1-5' | '5-10' | '10+' | 'all';

// Sort options
export type SortOption = 'newest' | 'volume' | 'tax';

// Leaderboard sort options
export type LeaderboardSort = 'tax' | 'tokens';
