'use client';

import { memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Token } from '@/lib/types';
import {
  formatAddress,
  formatBNB,
  formatTaxRate,
  formatRelativeTime,
  getBscScanUrl,
  getFlapUrl,
  isZeroAddress,
} from '@/lib/utils';
import { ExternalLink, Coins, TrendingUp, User } from 'lucide-react';

interface TokenFeedProps {
  tokens: Token[];
  isConnected: boolean;
}

const TokenItem = memo(function TokenItem({ token }: { token: Token }) {
  const hasBeneficiary = !isZeroAddress(token.beneficiary);

  return (
    <div className="p-3 border-b border-border hover:bg-secondary/50 transition-colors animate-fade-in">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm truncate">{token.symbol}</span>
            <span className="text-muted-foreground text-xs truncate">{token.name}</span>
          </div>

          <a
            href={getFlapUrl(token.address)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mt-0.5"
          >
            {formatAddress(token.address)}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="flex flex-col items-end gap-1">
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(token.createdAt)}
          </span>
          {token.taxRate > 0 && (
            <Badge variant={token.taxRate >= 500 ? 'warning' : 'secondary'} className="text-xs">
              {formatTaxRate(token.taxRate)}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs">
        <div className="flex items-center gap-1 text-muted-foreground">
          <User className="h-3 w-3 flex-shrink-0" />
          <a
            href={getBscScanUrl(token.creator)}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground truncate"
          >
            {formatAddress(token.creator)}
          </a>
        </div>

        <div className="flex items-center gap-1 text-muted-foreground">
          <TrendingUp className="h-3 w-3 flex-shrink-0" />
          <span>{formatBNB(token.totalVolume)} {token.quoteSymbol || 'BNB'}</span>
        </div>

        <div className="flex items-center gap-1 text-muted-foreground">
          <Coins className="h-3 w-3 flex-shrink-0" />
          <span>{formatBNB(token.totalTax)} {token.quoteSymbol || 'BNB'}</span>
        </div>
      </div>

      {hasBeneficiary && (
        <div className="mt-2 text-xs">
          <span className="text-muted-foreground">税费接收: </span>
          <a
            href={getBscScanUrl(token.beneficiary)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-green-400 hover:text-green-300"
          >
            {formatAddress(token.beneficiary)}
          </a>
        </div>
      )}
    </div>
  );
});

export function TokenFeed({ tokens, isConnected }: TokenFeedProps) {
  // 只显示最新的 30 个代币
  const displayTokens = tokens.slice(0, 30);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex-shrink-0 pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-5 w-5" />
            新代币
          </CardTitle>
          <div className="flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                isConnected ? 'bg-green-500 animate-pulse-green' : 'bg-red-500'
              }`}
            />
            <span className="text-xs text-muted-foreground">
              {isConnected ? '实时' : '已断开'}
            </span>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          显示最新 {displayTokens.length} 个 (共 {tokens.length} 个)
        </p>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-0">
        {displayTokens.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
            {isConnected ? '等待新代币...' : '正在连接服务器...'}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {displayTokens.map((token) => (
              <TokenItem key={token.address} token={token} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
