'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import type { ServerMessage, ClientMessage, Token, AddressStats, FilterOptions } from '@/lib/types';

// WebSocket 后端地址（服务器）
const WS_BACKEND_URL = process.env.NEXT_PUBLIC_WS_URL || 'wss://whogotpump.duckdns.org/ws';

function getWsUrl() {
  if (typeof window === 'undefined') return 'ws://localhost:3016';
  const host = window.location.host;
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return 'ws://localhost:3016';
  }
  // 生产环境使用固定的后端地址
  return WS_BACKEND_URL;
}

const RECONNECT_DELAY = 3000;
const MAX_RECONNECT_ATTEMPTS = 10;

export interface UseWebSocketReturn {
  tokens: Token[];
  leaderboard: AddressStats[];
  isConnected: boolean;
  error: string | null;
  subscribe: (filters?: FilterOptions) => void;
  requestSnapshot: () => void;
}

export function useWebSocket(): UseWebSocketReturn {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [tokens, setTokens] = useState<Token[]>([]);
  const [leaderboard, setLeaderboard] = useState<AddressStats[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtersRef = useRef<FilterOptions | undefined>(undefined);

  const send = useCallback((message: ClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const subscribe = useCallback((filters?: FilterOptions) => {
    filtersRef.current = filters;
    send({ type: 'subscribe', filters });
  }, [send]);

  const requestSnapshot = useCallback(() => {
    send({ type: 'get_snapshot' });
  }, [send]);

  const handleMessage = useCallback((event: MessageEvent) => {
    try {
      const message: ServerMessage = JSON.parse(event.data);
      console.log('[useWebSocket] Received:', message.type);

      switch (message.type) {
        case 'snapshot':
          console.log('[useWebSocket] Snapshot received:', message.data.tokens.length, 'tokens');
          setTokens(message.data.tokens);
          setLeaderboard(message.data.leaderboard);
          break;

        case 'token_created':
          console.log('[useWebSocket] New token:', message.data.symbol);
          setTokens((prev) => [message.data, ...prev.slice(0, 999)]);
          break;

        case 'token_traded': {
          const tradedTokenAddr = message.data.token;
          const volumeDelta = BigInt(message.data.volume);
          const taxDelta = BigInt(message.data.tax);

          // 更新 tokens
          setTokens((prev) =>
            prev.map((token) =>
              token.address === tradedTokenAddr
                ? {
                    ...token,
                    totalVolume: (BigInt(token.totalVolume) + volumeDelta).toString(),
                    totalTax: (BigInt(token.totalTax) + taxDelta).toString(),
                  }
                : token
            )
          );

          // 更新 leaderboard - 找到该 token 对应的 beneficiary 并更新其统计
          setLeaderboard((prev) => {
            const updated = prev.map((entry) => {
              // 检查这个地址是否关联了被交易的代币
              if (entry.tokens.includes(tradedTokenAddr)) {
                const newVolume = (BigInt(entry.totalVolume || '0') + volumeDelta).toString();
                const newTax = (BigInt(entry.totalTaxReceived || '0') + taxDelta).toString();
                const volumeInBNB = Number(newVolume) / 1e18;
                const newScore = entry.tokenCount * 10 + volumeInBNB;
                return {
                  ...entry,
                  totalVolume: newVolume,
                  totalTaxReceived: newTax,
                  score: Math.round(newScore * 100) / 100,
                };
              }
              return entry;
            });
            // 重新按 score 排序
            return updated.sort((a, b) => (b.score || 0) - (a.score || 0));
          });
          break;
        }

        case 'tax_set': {
          const tokenAddr = message.data.token;
          const newBeneficiary = message.data.beneficiary.toLowerCase();
          const isValidBeneficiary = newBeneficiary &&
            newBeneficiary !== '0x0000000000000000000000000000000000000000' &&
            BigInt(newBeneficiary) >= BigInt('0x1000000000000000000000000000000000000');

          // 找到旧的 beneficiary
          let oldBeneficiary = '';
          setTokens((prev) => {
            const token = prev.find(t => t.address === tokenAddr);
            if (token) oldBeneficiary = token.beneficiary?.toLowerCase() || '';
            return prev.map((t) =>
              t.address === tokenAddr
                ? { ...t, taxRate: message.data.taxRate, beneficiary: message.data.beneficiary }
                : t
            );
          });

          // 更新 leaderboard
          if (isValidBeneficiary || oldBeneficiary) {
            setLeaderboard((prev) => {
              let updated = [...prev];

              // 从旧 beneficiary 移除 token
              if (oldBeneficiary && oldBeneficiary !== newBeneficiary) {
                updated = updated.map((entry) => {
                  if (entry.address === oldBeneficiary) {
                    const newTokens = entry.tokens.filter(t => t !== tokenAddr);
                    const newCount = newTokens.length;
                    if (newCount === 0) return null as any; // 标记删除
                    return { ...entry, tokens: newTokens, tokenCount: newCount };
                  }
                  return entry;
                }).filter(Boolean);
              }

              // 添加到新 beneficiary
              if (isValidBeneficiary) {
                const existingIdx = updated.findIndex(e => e.address === newBeneficiary);
                if (existingIdx >= 0) {
                  const entry = updated[existingIdx];
                  if (!entry.tokens.includes(tokenAddr)) {
                    updated[existingIdx] = {
                      ...entry,
                      tokens: [...entry.tokens, tokenAddr],
                      tokenCount: entry.tokenCount + 1,
                      score: (entry.tokenCount + 1) * 10 + Number(entry.totalVolume || 0) / 1e18,
                    };
                  }
                } else {
                  // 新地址
                  updated.push({
                    address: newBeneficiary,
                    tokenCount: 1,
                    totalTaxReceived: '0',
                    totalVolume: '0',
                    tokens: [tokenAddr],
                    score: 10,
                  });
                }
              }

              return updated.sort((a, b) => (b.score || 0) - (a.score || 0));
            });
          }
          break;
        }

        case 'error':
          setError(message.data.message);
          break;
      }
    } catch (err) {
      console.error('[useWebSocket] Failed to parse message:', err);
    }
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const wsUrl = getWsUrl();
      console.log('[useWebSocket] Connecting to', wsUrl);
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('[useWebSocket] Connected');
        setIsConnected(true);
        setError(null);
        reconnectAttemptsRef.current = 0;

        // Request initial snapshot
        ws.send(JSON.stringify({ type: 'get_snapshot' }));
      };

      ws.onclose = () => {
        console.log('[useWebSocket] Disconnected');
        setIsConnected(false);
        wsRef.current = null;

        // Attempt to reconnect
        if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttemptsRef.current++;
          console.log(`[useWebSocket] Reconnecting in ${RECONNECT_DELAY}ms (attempt ${reconnectAttemptsRef.current})`);
          reconnectTimeoutRef.current = setTimeout(connect, RECONNECT_DELAY);
        } else {
          setError('无法连接到服务器');
        }
      };

      ws.onerror = (err) => {
        console.error('[useWebSocket] Error:', err);
        setError('WebSocket 连接错误');
      };

      ws.onmessage = handleMessage;

      wsRef.current = ws;
    } catch (err) {
      console.error('[useWebSocket] Failed to create WebSocket:', err);
      setError('无法创建 WebSocket 连接');
    }
  }, [handleMessage]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return {
    tokens,
    leaderboard,
    isConnected,
    error,
    subscribe,
    requestSnapshot,
  };
}
