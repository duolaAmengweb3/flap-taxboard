'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AddressStats, Token } from '@/lib/types';
import { formatAddress, formatBNB, getBscScanUrl, getFlapUrl } from '@/lib/utils';
import {
  Users,
  ExternalLink,
  Coins,
  TrendingUp,
  Search,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  Filter,
} from 'lucide-react';

interface AddressPanelProps {
  leaderboard: AddressStats[];
  tokens: Token[];
}

type SortField = 'tokenCount' | 'totalVolume';
type SortOrder = 'asc' | 'desc';

export function AddressPanel({ leaderboard, tokens }: AddressPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('tokenCount');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [expandedAddress, setExpandedAddress] = useState<string | null>(null);
  const [minTokenCount, setMinTokenCount] = useState<number>(1);

  // 创建 token 地址到 token 详情的映射
  const tokenMap = useMemo(() => {
    const map = new Map<string, Token>();
    (tokens || []).forEach((t) => map.set(t.address.toLowerCase(), t));
    return map;
  }, [tokens]);

  // 整体统计
  const stats = useMemo(() => {
    const totalAddresses = leaderboard.length;
    const totalTokens = leaderboard.reduce((sum, a) => sum + a.tokenCount, 0);
    const totalVolume = leaderboard.reduce(
      (sum, a) => sum + BigInt(a.totalVolume || '0'),
      BigInt(0)
    );
    const totalTax = leaderboard.reduce(
      (sum, a) => sum + BigInt(a.totalTaxReceived || '0'),
      BigInt(0)
    );
    const avgTokensPerAddress = totalAddresses > 0 ? totalTokens / totalAddresses : 0;

    return { totalAddresses, totalTokens, totalVolume, totalTax, avgTokensPerAddress };
  }, [leaderboard]);

  // 筛选和排序
  const filteredAndSorted = useMemo(() => {
    let result = [...leaderboard];

    // 搜索过滤
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter((a) => a.address.toLowerCase().includes(query));
    }

    // 最小代币数过滤
    if (minTokenCount > 1) {
      result = result.filter((a) => a.tokenCount >= minTokenCount);
    }

    // 排序
    result.sort((a, b) => {
      let aVal: number | bigint;
      let bVal: number | bigint;

      switch (sortField) {
        case 'tokenCount':
          aVal = a.tokenCount;
          bVal = b.tokenCount;
          break;
        case 'totalVolume':
          aVal = BigInt(a.totalVolume || '0');
          bVal = BigInt(b.totalVolume || '0');
          break;
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [leaderboard, searchQuery, sortField, sortOrder, minTokenCount]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const toggleExpand = (address: string) => {
    setExpandedAddress(expandedAddress === address ? null : address);
  };

  // 获取地址关联的代币详情
  const getAddressTokenDetails = (entry: AddressStats) => {
    return entry.tokens
      .map((addr) => tokenMap.get(addr.toLowerCase()))
      .filter((t): t is Token => t !== undefined);
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex-shrink-0 pb-2 space-y-3">
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          收税地址详情
        </CardTitle>

        {/* 统计摘要 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="bg-secondary/50 rounded p-2 text-center">
            <div className="font-bold text-blue-400">{stats.totalAddresses}</div>
            <div className="text-muted-foreground text-[10px] sm:text-xs">地址数</div>
          </div>
          <div className="bg-secondary/50 rounded p-2 text-center">
            <div className="font-bold text-purple-400">{stats.totalTokens}</div>
            <div className="text-muted-foreground text-[10px] sm:text-xs">关联代币</div>
          </div>
          <div className="bg-secondary/50 rounded p-2 text-center">
            <div className="font-bold text-green-400">{formatBNB(stats.totalVolume)}</div>
            <div className="text-muted-foreground text-[10px] sm:text-xs">总交易量</div>
          </div>
          <div className="bg-secondary/50 rounded p-2 text-center">
            <div className="font-bold text-yellow-400">{formatBNB(stats.totalTax)}</div>
            <div className="text-muted-foreground text-[10px] sm:text-xs">总税费</div>
          </div>
        </div>

        {/* 搜索框 */}
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="搜索地址..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-sm bg-secondary/50 border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* 筛选和排序 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-xs">
              <Filter className="h-3 w-3 flex-shrink-0" />
              <span className="hidden sm:inline">最少代币:</span>
              <select
                value={minTokenCount}
                onChange={(e) => setMinTokenCount(Number(e.target.value))}
                className="bg-secondary/50 border border-border rounded px-1.5 py-0.5 text-xs"
              >
                <option value={1}>1+</option>
                <option value={2}>2+</option>
                <option value={3}>3+</option>
                <option value={5}>5+</option>
                <option value={10}>10+</option>
              </select>
            </div>
            <span className="text-xs text-muted-foreground">
              {filteredAndSorted.length}/{leaderboard.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <ArrowUpDown className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
            <div className="flex gap-1 overflow-x-auto">
              <Button
                variant={sortField === 'tokenCount' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 px-2 text-xs whitespace-nowrap"
                onClick={() => handleSort('tokenCount')}
              >
                代币数{sortField === 'tokenCount' && (sortOrder === 'desc' ? '↓' : '↑')}
              </Button>
              <Button
                variant={sortField === 'totalVolume' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 px-2 text-xs whitespace-nowrap"
                onClick={() => handleSort('totalVolume')}
              >
                交易量{sortField === 'totalVolume' && (sortOrder === 'desc' ? '↓' : '↑')}
              </Button>
            </div>
          </div>
        </div>

      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-0">
        {filteredAndSorted.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
            {searchQuery ? '未找到匹配的地址' : '暂无数据'}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredAndSorted.map((entry) => {
              const isExpanded = expandedAddress === entry.address;
              const tokenDetails = isExpanded ? getAddressTokenDetails(entry) : [];

              return (
                <div key={entry.address} className="hover:bg-secondary/30 transition-colors">
                  {/* 地址行 */}
                  <div
                    className="p-3 cursor-pointer"
                    onClick={() => toggleExpand(entry.address)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        )}
                        <a
                          href={getBscScanUrl(entry.address)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium hover:text-primary flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {formatAddress(entry.address, 6)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <Badge variant="secondary" className="text-xs">
                          {entry.tokenCount} 代币
                        </Badge>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 mt-2 ml-6 text-xs">
                      <div className="flex items-center gap-1 text-yellow-400">
                        <Coins className="h-3 w-3" />
                        <span>{formatBNB(entry.totalTaxReceived)} 税费</span>
                      </div>
                      <div className="flex items-center gap-1 text-green-400">
                        <TrendingUp className="h-3 w-3" />
                        <span>{formatBNB(entry.totalVolume || '0')} 交易量</span>
                      </div>
                    </div>
                  </div>

                  {/* 展开的代币详情 */}
                  {isExpanded && (
                    <div className="px-3 pb-3 ml-6 space-y-2">
                      <div className="text-xs text-muted-foreground mb-2">
                        关联代币 ({entry.tokens.length}):
                      </div>
                      {tokenDetails.length > 0 ? (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {tokenDetails.map((token) => (
                            <div
                              key={token.address}
                              className="bg-secondary/50 rounded-lg p-2 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{token.symbol}</span>
                                  <span className="text-muted-foreground">{token.name}</span>
                                </div>
                                <a
                                  href={getFlapUrl(token.address)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline flex items-center gap-1"
                                >
                                  查看 <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-muted-foreground">
                                <span>税率: {(token.taxRate / 100).toFixed(2)}%</span>
                                <span>交易量: {formatBNB(token.totalVolume)} {token.quoteSymbol || 'BNB'}</span>
                                <span>税费: {formatBNB(token.totalTax)} {token.quoteSymbol || 'BNB'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {entry.tokens.map((tokenAddr) => (
                            <a
                              key={tokenAddr}
                              href={getFlapUrl(tokenAddr)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs bg-secondary px-2 py-1 rounded hover:bg-secondary/80"
                            >
                              {formatAddress(tokenAddr, 4)}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
