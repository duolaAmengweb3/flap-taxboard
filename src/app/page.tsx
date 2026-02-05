'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useWebSocket } from '@/hooks/useWebSocket';
import { TokenFeed } from '@/components/TokenFeed';
import { AddressPanel } from '@/components/AddressPanel';
import { Leaderboard } from '@/components/Leaderboard';
import { Coins, Users, Trophy } from 'lucide-react';

type MobileTab = 'tokens' | 'addresses' | 'leaderboard';

export default function Home() {
  const { tokens, leaderboard, isConnected, error } = useWebSocket();
  const [activeTab, setActiveTab] = useState<MobileTab>('tokens');

  return (
    <main className="h-screen flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="px-3 sm:px-4 py-2 sm:py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3">
              <Image
                src="/logo2.png"
                alt="蝴蝶税务局"
                width={40}
                height={40}
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg"
              />
              <div>
                <h1 className="text-base sm:text-xl font-bold">蝴蝶税务局</h1>
                <p className="text-[10px] sm:text-xs text-muted-foreground">
                  FlapTax
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              {error && (
                <span className="text-xs text-red-400 bg-red-400/10 px-2 py-1 rounded max-w-[100px] sm:max-w-[120px] truncate">
                  {error}
                </span>
              )}

              {/* Social Links */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <a
                  href="https://t.me/dsa885"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-md hover:bg-secondary/80 transition-colors text-muted-foreground hover:text-foreground"
                  title="Telegram"
                >
                  <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                  </svg>
                </a>
                <a
                  href="https://x.com/hunterweb303"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-md hover:bg-secondary/80 transition-colors text-muted-foreground hover:text-foreground"
                  title="X (Twitter)"
                >
                  <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                  </svg>
                </a>
              </div>

              {/* Connection Status */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div
                  className={`w-2 h-2 rounded-full ${
                    isConnected ? 'bg-green-500' : 'bg-red-500'
                  }`}
                />
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  {isConnected ? '已连接' : '已断开'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Desktop: Three Column Layout */}
      <div className="flex-1 overflow-hidden hidden lg:grid lg:grid-cols-3 gap-4 p-4">
        <div className="overflow-hidden">
          <TokenFeed tokens={tokens} isConnected={isConnected} />
        </div>
        <div className="overflow-hidden">
          <AddressPanel leaderboard={leaderboard} tokens={tokens} />
        </div>
        <div className="overflow-hidden">
          <Leaderboard leaderboard={leaderboard} />
        </div>
      </div>

      {/* Mobile: Tab Content */}
      <div className="flex-1 overflow-hidden lg:hidden p-3">
        {activeTab === 'tokens' && (
          <TokenFeed tokens={tokens} isConnected={isConnected} />
        )}
        {activeTab === 'addresses' && (
          <AddressPanel leaderboard={leaderboard} tokens={tokens} />
        )}
        {activeTab === 'leaderboard' && (
          <Leaderboard leaderboard={leaderboard} />
        )}
      </div>

      {/* Mobile: Bottom Tab Bar */}
      <nav className="flex-shrink-0 lg:hidden border-t border-border bg-card/95 backdrop-blur-sm">
        <div className="flex">
          <button
            onClick={() => setActiveTab('tokens')}
            className={`flex-1 flex flex-col items-center gap-1 py-3 px-2 transition-colors ${
              activeTab === 'tokens'
                ? 'text-primary bg-primary/10'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
            }`}
          >
            <Coins className="h-5 w-5" />
            <span className="text-xs font-medium">新代币</span>
          </button>
          <button
            onClick={() => setActiveTab('addresses')}
            className={`flex-1 flex flex-col items-center gap-1 py-3 px-2 transition-colors ${
              activeTab === 'addresses'
                ? 'text-primary bg-primary/10'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
            }`}
          >
            <Users className="h-5 w-5" />
            <span className="text-xs font-medium">地址详情</span>
          </button>
          <button
            onClick={() => setActiveTab('leaderboard')}
            className={`flex-1 flex flex-col items-center gap-1 py-3 px-2 transition-colors ${
              activeTab === 'leaderboard'
                ? 'text-primary bg-primary/10'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
            }`}
          >
            <Trophy className="h-5 w-5" />
            <span className="text-xs font-medium">排行榜</span>
          </button>
        </div>
      </nav>
    </main>
  );
}
