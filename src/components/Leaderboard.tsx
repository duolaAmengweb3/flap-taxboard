'use client';

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { AddressStats } from '@/lib/types';
import { formatAddress, formatBNB, getBscScanUrl, getFlapUrl } from '@/lib/utils';
import { Trophy, ExternalLink, Coins, TrendingUp } from 'lucide-react';

interface LeaderboardProps {
  leaderboard: AddressStats[];
}

export function Leaderboard({ leaderboard }: LeaderboardProps) {
  // 按税费收入排序的排行榜
  const rankedList = useMemo(() => {
    return [...leaderboard]
      .sort((a, b) => {
        const aTax = BigInt(a.totalTaxReceived || '0');
        const bTax = BigInt(b.totalTaxReceived || '0');
        if (bTax > aTax) return 1;
        if (bTax < aTax) return -1;
        return 0;
      })
      .slice(0, 20);
  }, [leaderboard]);

  const getRankIcon = (index: number) => {
    if (index === 0) return '🥇';
    if (index === 1) return '🥈';
    if (index === 2) return '🥉';
    return `${index + 1}`;
  };

  const getRankColor = (index: number) => {
    if (index === 0) return 'text-yellow-400';
    if (index === 1) return 'text-gray-300';
    if (index === 2) return 'text-amber-600';
    return 'text-muted-foreground';
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex-shrink-0 pb-2">
        <CardTitle className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-yellow-400" />
          税费排行榜
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          按累计收取税费排名
        </p>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-0">
        {rankedList.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
            暂无数据
          </div>
        ) : (
          <div className="divide-y divide-border">
            {rankedList.map((entry, index) => (
              <div
                key={entry.address}
                className={`p-3 hover:bg-secondary/50 transition-colors ${
                  index < 3 ? 'bg-secondary/20' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className={`w-6 sm:w-8 text-center font-bold ${getRankColor(index)}`}>
                      {getRankIcon(index)}
                    </div>
                    <div className="min-w-0">
                      <a
                        href={getBscScanUrl(entry.address)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium hover:text-primary flex items-center gap-1"
                      >
                        <span className="truncate">{formatAddress(entry.address, 6)}</span>
                        <ExternalLink className="h-3 w-3 flex-shrink-0" />
                      </a>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="secondary" className="text-xs">
                          {entry.tokenCount} 代币
                        </Badge>
                      </div>
                    </div>
                  </div>

                  {/* 税费收入 - 主要显示 (可能是 BNB 或 USDT 混合) */}
                  <div className="text-right flex-shrink-0">
                    <div className="text-sm sm:text-base font-bold text-yellow-400">
                      {formatBNB(entry.totalTaxReceived)}
                    </div>
                    <div className="text-[10px] sm:text-xs text-muted-foreground">税费</div>
                  </div>
                </div>

                {/* 详细数据 */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 ml-8 sm:ml-11 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" />
                    <span>{formatBNB(entry.totalVolume || '0')} 交易量</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Coins className="h-3 w-3" />
                    <span>
                      {entry.tokenCount > 0
                        ? `${(Number(entry.totalTaxReceived || 0) / 1e18 / entry.tokenCount).toFixed(4)} 均值/代币`
                        : '0'}
                    </span>
                  </div>
                </div>

                {/* 关联代币列表 */}
                {entry.tokens.length > 0 && (
                  <div className="mt-2 ml-8 sm:ml-11">
                    <div className="flex flex-wrap gap-1">
                      {entry.tokens.slice(0, 4).map((token) => (
                        <a
                          key={token}
                          href={getFlapUrl(token)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs bg-secondary px-2 py-0.5 rounded hover:bg-secondary/80"
                        >
                          {formatAddress(token, 3)}
                        </a>
                      ))}
                      {entry.tokens.length > 4 && (
                        <span className="text-xs text-muted-foreground px-2 py-0.5">
                          +{entry.tokens.length - 4}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
