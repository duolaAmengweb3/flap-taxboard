'use client';

import { useState, useCallback, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { FilterOptions, TimeRange, TaxRateRange, SortOption, Token } from '@/lib/types';
import { getTimeRangeSeconds, getTaxRateRange, formatBNB } from '@/lib/utils';
import { Filter, Clock, Percent, TrendingUp, BarChart3 } from 'lucide-react';

interface FilterPanelProps {
  tokens: Token[];
  onFilterChange: (filters: FilterOptions) => void;
}

const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: '1h', label: '1小时' },
  { value: '24h', label: '24小时' },
  { value: '7d', label: '7天' },
  { value: 'all', label: '全部' },
];

const TAX_RANGES: { value: TaxRateRange; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: '0-1', label: '0-1%' },
  { value: '1-5', label: '1-5%' },
  { value: '5-10', label: '5-10%' },
  { value: '10+', label: '>10%' },
];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'newest', label: '最新' },
  { value: 'volume', label: '交易量' },
  { value: 'tax', label: '税费' },
];

export function FilterPanel({ tokens, onFilterChange }: FilterPanelProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [taxRange, setTaxRange] = useState<TaxRateRange>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [hasBeneficiary, setHasBeneficiary] = useState<boolean | undefined>(undefined);

  const buildFilters = useCallback((): FilterOptions => {
    const filters: FilterOptions = {};

    // Time range
    const seconds = getTimeRangeSeconds(timeRange);
    if (seconds) {
      filters.createdAfter = Math.floor(Date.now() / 1000) - seconds;
    }

    // Tax rate range
    const taxRangeValues = getTaxRateRange(taxRange);
    if (taxRangeValues.min !== undefined) filters.taxRateMin = taxRangeValues.min;
    if (taxRangeValues.max !== undefined) filters.taxRateMax = taxRangeValues.max;

    // Beneficiary filter
    if (hasBeneficiary !== undefined) {
      filters.hasBeneficiary = hasBeneficiary;
    }

    return filters;
  }, [timeRange, taxRange, hasBeneficiary]);

  useEffect(() => {
    onFilterChange(buildFilters());
  }, [buildFilters, onFilterChange]);

  // Calculate stats from current tokens
  const stats = {
    totalTokens: tokens.length,
    withTax: tokens.filter((t) => t.taxRate > 0).length,
    withBeneficiary: tokens.filter(
      (t) => t.beneficiary && t.beneficiary !== '0x0000000000000000000000000000000000000000'
    ).length,
    totalVolume: tokens.reduce((sum, t) => sum + BigInt(t.totalVolume), BigInt(0)),
    totalTax: tokens.reduce((sum, t) => sum + BigInt(t.totalTax), BigInt(0)),
  };

  // Sort tokens for display
  const getSortedTokens = () => {
    const sorted = [...tokens];
    switch (sortBy) {
      case 'newest':
        sorted.sort((a, b) => b.createdAt - a.createdAt);
        break;
      case 'volume':
        sorted.sort((a, b) => Number(BigInt(b.totalVolume) - BigInt(a.totalVolume)));
        break;
      case 'tax':
        sorted.sort((a, b) => Number(BigInt(b.totalTax) - BigInt(a.totalTax)));
        break;
    }
    return sorted;
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex-shrink-0 pb-2">
        <CardTitle className="flex items-center gap-2">
          <Filter className="h-5 w-5" />
          筛选
        </CardTitle>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto space-y-6">
        {/* Stats Summary */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-2xl font-bold">{stats.totalTokens}</div>
            <div className="text-xs text-muted-foreground">代币总数</div>
          </div>
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-2xl font-bold">{stats.withBeneficiary}</div>
            <div className="text-xs text-muted-foreground">已设置税费</div>
          </div>
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-lg font-bold">{formatBNB(stats.totalVolume)}</div>
            <div className="text-xs text-muted-foreground">总交易量 (BNB)</div>
          </div>
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-lg font-bold">{formatBNB(stats.totalTax)}</div>
            <div className="text-xs text-muted-foreground">总税费 (BNB)</div>
          </div>
        </div>

        {/* Time Range Filter */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">时间范围</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {TIME_RANGES.map((option) => (
              <Button
                key={option.value}
                variant={timeRange === option.value ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTimeRange(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Tax Rate Filter */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Percent className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">税率范围</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {TAX_RANGES.map((option) => (
              <Button
                key={option.value}
                variant={taxRange === option.value ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTaxRange(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Beneficiary Filter */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">税费状态</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={hasBeneficiary === undefined ? 'default' : 'outline'}
              size="sm"
              onClick={() => setHasBeneficiary(undefined)}
            >
              全部
            </Button>
            <Button
              variant={hasBeneficiary === true ? 'default' : 'outline'}
              size="sm"
              onClick={() => setHasBeneficiary(true)}
            >
              已设置
            </Button>
            <Button
              variant={hasBeneficiary === false ? 'default' : 'outline'}
              size="sm"
              onClick={() => setHasBeneficiary(false)}
            >
              未设置
            </Button>
          </div>
        </div>

        {/* Sort Options */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">排序方式</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SORT_OPTIONS.map((option) => (
              <Button
                key={option.value}
                variant={sortBy === option.value ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSortBy(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Top Tokens by Volume */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">交易量 TOP5</span>
          </div>
          <div className="space-y-2">
            {getSortedTokens()
              .filter((t) => BigInt(t.totalVolume) > 0)
              .slice(0, 5)
              .map((token, index) => (
                <div
                  key={token.address}
                  className="flex items-center justify-between text-sm bg-secondary/30 rounded px-2 py-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">{index + 1}.</span>
                    <span className="font-medium">{token.symbol}</span>
                  </div>
                  <span className="text-muted-foreground">{formatBNB(token.totalVolume)} BNB</span>
                </div>
              ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
