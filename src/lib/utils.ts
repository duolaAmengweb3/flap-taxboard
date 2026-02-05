import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Format address for display (0x1234...5678)
export function formatAddress(address: string, chars = 4): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

// Format wei to readable number with decimals
export function formatBNB(wei: string | bigint, decimals = 4): string {
  const value = typeof wei === 'string' ? BigInt(wei || '0') : wei;
  const bnb = Number(value) / 1e18;

  if (bnb === 0) return '0';
  if (bnb < 0.0001) return '<0.0001';
  if (bnb < 1) return bnb.toFixed(decimals);
  if (bnb < 1000) return bnb.toFixed(2);
  if (bnb < 1000000) return `${(bnb / 1000).toFixed(2)}K`;
  return `${(bnb / 1000000).toFixed(2)}M`;
}

// Format amount with quote token symbol
export function formatAmount(wei: string | bigint, quoteSymbol = 'BNB'): string {
  const formatted = formatBNB(wei);
  return `${formatted} ${quoteSymbol}`;
}

// Format amount without symbol (for inline display)
export function formatAmountValue(wei: string | bigint): string {
  return formatBNB(wei);
}

// Format tax rate from basis points (100 = 1%)
export function formatTaxRate(basisPoints: number): string {
  const percent = basisPoints / 100;
  if (percent === 0) return '0%';
  if (percent < 0.01) return '<0.01%';
  return `${percent.toFixed(2)}%`;
}

// Format timestamp to relative time
export function formatRelativeTime(timestamp: number): string {
  const now = Math.floor(Date.now() / 1000);
  const diff = now - timestamp;

  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}天前`;
  return new Date(timestamp * 1000).toLocaleDateString('zh-CN');
}

// Format timestamp to date string
export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString();
}

// Get BscScan URL for address
export function getBscScanUrl(address: string, type: 'address' | 'token' = 'address'): string {
  return `https://bscscan.com/${type}/${address}`;
}

// Get Flap URL for token
export function getFlapUrl(tokenAddress: string): string {
  return `https://flap.sh/bsc/${tokenAddress}`;
}

// Get time range in seconds
export function getTimeRangeSeconds(range: '1h' | '24h' | '7d' | 'all'): number | undefined {
  switch (range) {
    case '1h':
      return 3600;
    case '24h':
      return 86400;
    case '7d':
      return 604800;
    case 'all':
      return undefined;
  }
}

// Get tax rate range in basis points
export function getTaxRateRange(range: '0-1' | '1-5' | '5-10' | '10+' | 'all'): { min?: number; max?: number } {
  switch (range) {
    case '0-1':
      return { min: 0, max: 100 };
    case '1-5':
      return { min: 100, max: 500 };
    case '5-10':
      return { min: 500, max: 1000 };
    case '10+':
      return { min: 1000 };
    case 'all':
      return {};
  }
}

// Check if address is zero address
export function isZeroAddress(address: string): boolean {
  return !address || address === '0x0000000000000000000000000000000000000000';
}
