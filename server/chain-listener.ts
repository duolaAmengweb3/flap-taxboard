import { createPublicClient, webSocket, http, decodeEventLog, type Log, type Hash } from 'viem';
import { bsc } from 'viem/chains';
import { PORTAL_ADDRESS, PORTAL_ABI } from './types';
import type { DataStore } from './data-store';

// BNB Chain WebSocket RPC endpoints
const WSS_ENDPOINTS = [
  'wss://api.zan.top/node/ws/v1/bsc/mainnet/77f416d5aad1442390728cc4b218e58f',
  'wss://bsc-rpc.publicnode.com',
];

// HTTP RPC for fallback queries (兜底查询用)
const HTTP_RPC = 'https://bsc-rpc.publicnode.com';

// 税相关事件 topic0
const TAX_SET_TOPIC = '0x6b3125ac92c93333dab20ade84015b8cde845176b110057b49a81768c0cda374';
const TAX_RATE_SET_TOPIC = '0x1546924f4680b1b2e093fd251c437c8781d81a21ed8ad1895e1f2c9b78db0cd0';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

// 已知的 quote token 地址 (不是 beneficiary)
const KNOWN_QUOTE_TOKENS = new Set([
  '0x55d398326f99059ff775485246999027b3197955', // USDT on BSC
  '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c', // WBNB
  '0xe9e7cea3dedca5984780bafc599bd69add087d56', // BUSD
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', // USDC
  '0x2170ed0880ac9a755fd29b2688956bd959f933f8', // ETH on BSC
]);

// 并发控制
const MAX_CONCURRENT_TX_FETCHES = 5;
const TX_FETCH_RETRY_DELAY = 1000; // 1 second
const TX_FETCH_MAX_RETRIES = 3;

export interface ChainListenerEvents {
  onTokenCreated: (token: {
    address: string;
    name: string;
    symbol: string;
    creator: string;
    createdAt: number;
  }) => void;
  onTokenTraded: (data: {
    token: string;
    volume: string;
    tax: string;
    isBuy: boolean;
  }) => void;
  onTaxSet: (data: {
    token: string;
    taxRate: number;
    beneficiary: string;
  }) => void;
}

// 待处理的 tx fetch 队列
interface PendingTxFetch {
  tokenAddress: string;
  txHash: Hash;
  creator: string;
  retryCount: number;
}

// 从 calldata 中提取 beneficiary 的辅助函数
function extractBeneficiaryFromCalldata(
  input: string,
  creator: string,
  portalAddress: string
): string | null {
  const data = input.slice(10); // 去掉 selector
  const excludeAddrs = new Set([
    portalAddress.toLowerCase(),
    ZERO_ADDRESS,
    creator.toLowerCase(),
    ...KNOWN_QUOTE_TOKENS, // 排除已知的 quote token
  ]);

  // 扫描 calldata 寻找有效地址
  // beneficiary 通常是 calldata 中最后一个地址参数
  const addresses: { index: number; addr: string }[] = [];

  for (let i = 0; i < data.length - 64; i += 64) {
    const chunk = data.slice(i, i + 64);

    // 检查是否是地址格式 (前24个字符是0，后40个是地址)
    if (chunk.startsWith('000000000000000000000000')) {
      const addr = '0x' + chunk.slice(24);
      const addrLower = addr.toLowerCase();
      const num = BigInt('0x' + chunk);

      // 排除已知地址、零地址、太小的数字、quote tokens
      if (!excludeAddrs.has(addrLower) && num > BigInt('0x1000000000000000000000000000000000000')) {
        addresses.push({ index: i / 64, addr: addrLower });
      }
    }
  }

  // 返回最后一个有效地址 (beneficiary 通常在 quoteToken 后面)
  return addresses.length > 0 ? addresses[addresses.length - 1].addr : null;
}

export class ChainListener {
  private client: ReturnType<typeof createPublicClient> | null = null;
  private httpClient: ReturnType<typeof createPublicClient>;
  private dataStore: DataStore;
  private events: ChainListenerEvents;
  private unwatch: (() => void)[] = [];
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private currentEndpointIndex = 0;

  // 并发控制: 正在处理的 tx fetch
  private activeTxFetches = 0;
  private txFetchQueue: PendingTxFetch[] = [];

  constructor(dataStore: DataStore, events: ChainListenerEvents) {
    this.dataStore = dataStore;
    this.events = events;

    // HTTP client 用于兜底查询
    this.httpClient = createPublicClient({
      chain: bsc,
      transport: http(HTTP_RPC),
    });
  }

  async start() {
    await this.connect();
  }

  private async connect() {
    const endpoint = WSS_ENDPOINTS[this.currentEndpointIndex];
    console.log(`[ChainListener] Connecting to ${endpoint}...`);

    try {
      this.client = createPublicClient({
        chain: bsc,
        transport: webSocket(endpoint, {
          reconnect: {
            delay: 2000,
            attempts: 10,
          },
        }),
      });

      await this.setupEventWatchers();
      console.log('[ChainListener] Connected and watching events');
    } catch (error) {
      console.error('[ChainListener] Failed to connect:', error);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout) return;

    this.cleanup();
    this.currentEndpointIndex = (this.currentEndpointIndex + 1) % WSS_ENDPOINTS.length;

    console.log(`[ChainListener] Will reconnect in 5s to endpoint ${this.currentEndpointIndex}...`);
    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      this.connect();
    }, 5000);
  }

  private async setupEventWatchers() {
    if (!this.client) return;

    // Watch TokenCreated events
    const unwatchCreated = this.client.watchContractEvent({
      address: PORTAL_ADDRESS,
      abi: PORTAL_ABI,
      eventName: 'TokenCreated',
      onLogs: (logs) => {
        for (const log of logs) {
          try {
            this.handleTokenCreated(log);
          } catch (e) {
            console.error('[ChainListener] Error handling TokenCreated:', e);
          }
        }
      },
      onError: (error) => {
        if (!String(error).includes('SocketClosedError')) {
          console.error('[ChainListener] TokenCreated watch error:', error);
        }
      },
    });

    // Watch TokenBought events
    const unwatchBought = this.client.watchContractEvent({
      address: PORTAL_ADDRESS,
      abi: PORTAL_ABI,
      eventName: 'TokenBought',
      onLogs: (logs) => {
        for (const log of logs) {
          try {
            this.handleTokenTraded(log, true);
          } catch (e) {
            console.error('[ChainListener] Error handling TokenBought:', e);
          }
        }
      },
      onError: (error) => {
        if (!String(error).includes('SocketClosedError')) {
          console.error('[ChainListener] TokenBought watch error:', error);
        }
      },
    });

    // Watch TokenSold events
    const unwatchSold = this.client.watchContractEvent({
      address: PORTAL_ADDRESS,
      abi: PORTAL_ABI,
      eventName: 'TokenSold',
      onLogs: (logs) => {
        for (const log of logs) {
          try {
            this.handleTokenTraded(log, false);
          } catch (e) {
            console.error('[ChainListener] Error handling TokenSold:', e);
          }
        }
      },
      onError: (error) => {
        if (!String(error).includes('SocketClosedError')) {
          console.error('[ChainListener] TokenSold watch error:', error);
        }
      },
    });

    // 直接按 topic0 监听税相关事件
    const unwatchTaxEvents = this.client.watchEvent({
      address: PORTAL_ADDRESS,
      onLogs: (logs) => {
        for (const log of logs) {
          try {
            const logWithTopics = log as unknown as { topics: string[]; data: string };
            // TaxSet (token, rate, beneficiary)
            if (logWithTopics.topics[0] === TAX_SET_TOPIC) {
              this.handleTaxSetByTopic(logWithTopics);
            }
            // TaxRateSet (token, taxRate)
            else if (logWithTopics.topics[0] === TAX_RATE_SET_TOPIC) {
              this.handleTaxRateSetByTopic(logWithTopics);
            }
          } catch (e) {
            console.error('[ChainListener] Error handling tax event:', e);
          }
        }
      },
      onError: (error) => {
        if (!String(error).includes('SocketClosedError')) {
          console.error('[ChainListener] Tax event watch error:', error);
        }
      },
    });

    this.unwatch = [unwatchCreated, unwatchBought, unwatchSold, unwatchTaxEvents];
  }

  private handleTokenCreated(log: Log) {
    // Try to decode the event
    let args: any;
    try {
      const logData = log as unknown as { data: `0x${string}`; topics: [`0x${string}`, ...`0x${string}`[]] };
      const decoded = decodeEventLog({
        abi: PORTAL_ABI,
        data: logData.data,
        topics: logData.topics,
      });
      args = decoded.args;
    } catch {
      args = (log as any).args;
    }

    if (!args || !args.token || !args.creator) {
      console.warn('[ChainListener] TokenCreated: invalid args');
      return;
    }

    const tokenAddress = String(args.token).toLowerCase();
    const creator = String(args.creator).toLowerCase();
    const tokenData = {
      address: tokenAddress,
      name: String(args.name || ''),
      symbol: String(args.symbol || ''),
      creator,
      createdAt: Number(args.ts || Math.floor(Date.now() / 1000)),
      quoteToken: '',  // 将在 fetchTxAndExtractBeneficiary 中更新
      quoteSymbol: 'BNB',  // 默认值，将在 fetchTxAndExtractBeneficiary 中更新
    };

    console.log(`[ChainListener] TokenCreated: ${tokenData.symbol} (${tokenAddress})`);

    // Store in database (先存基础信息)
    const token = this.dataStore.createToken(tokenData);

    // 立刻获取创建交易来提取 beneficiary
    this.queueTxFetch({
      tokenAddress,
      txHash: log.transactionHash as Hash,
      creator,
      retryCount: 0,
    });

    // Emit event
    this.events.onTokenCreated(token);
  }

  /**
   * 将 tx fetch 请求加入队列
   */
  private queueTxFetch(request: PendingTxFetch) {
    this.txFetchQueue.push(request);
    this.processTxFetchQueue();
  }

  /**
   * 处理 tx fetch 队列 (并发控制)
   */
  private async processTxFetchQueue() {
    while (this.txFetchQueue.length > 0 && this.activeTxFetches < MAX_CONCURRENT_TX_FETCHES) {
      const request = this.txFetchQueue.shift();
      if (!request) break;

      this.activeTxFetches++;
      this.fetchTxAndExtractBeneficiary(request)
        .catch(e => console.error('[ChainListener] Tx fetch error:', e))
        .finally(() => {
          this.activeTxFetches--;
          this.processTxFetchQueue();
        });
    }
  }

  /**
   * 获取交易并提取 beneficiary
   */
  private async fetchTxAndExtractBeneficiary(request: PendingTxFetch) {
    const { tokenAddress, txHash, creator, retryCount } = request;

    try {
      const tx = await this.httpClient.getTransaction({ hash: txHash });

      if (!tx || !tx.input) {
        console.warn(`[ChainListener] Could not get transaction ${txHash}`);
        return;
      }

      // 从 calldata 提取 beneficiary
      const beneficiary = extractBeneficiaryFromCalldata(
        tx.input,
        creator,
        PORTAL_ADDRESS
      );

      // 获取 taxRate 和 quoteToken (from getTokenV7)
      const { taxRate, quoteToken } = await this.getTokenInfo(tokenAddress);

      // 更新 quote token
      if (quoteToken) {
        this.dataStore.updateTokenQuote(tokenAddress, quoteToken);
        console.log(`[ChainListener] Token ${tokenAddress} quote token: ${quoteToken}`);
      }

      if (beneficiary && beneficiary !== ZERO_ADDRESS) {
        console.log(`[ChainListener] ✓ Extracted beneficiary for ${tokenAddress}: ${beneficiary}`);

        // 更新数据库
        this.dataStore.updateTokenTax(tokenAddress, taxRate, beneficiary);

        // 触发事件
        this.events.onTaxSet({
          token: tokenAddress,
          taxRate,
          beneficiary,
        });
      } else {
        console.log(`[ChainListener] Token ${tokenAddress} has no beneficiary in calldata`);
      }
    } catch (e) {
      // 重试逻辑
      if (retryCount < TX_FETCH_MAX_RETRIES) {
        console.warn(`[ChainListener] Tx fetch failed for ${tokenAddress}, retrying (${retryCount + 1}/${TX_FETCH_MAX_RETRIES})...`);
        setTimeout(() => {
          this.queueTxFetch({
            ...request,
            retryCount: retryCount + 1,
          });
        }, TX_FETCH_RETRY_DELAY * Math.pow(2, retryCount)); // 指数退避
      } else {
        console.error(`[ChainListener] Tx fetch failed for ${tokenAddress} after ${TX_FETCH_MAX_RETRIES} retries`);
      }
    }
  }

  private handleTokenTraded(log: Log, isBuy: boolean) {
    // Try to decode the event
    let args: any;
    try {
      const logData = log as unknown as { data: `0x${string}`; topics: [`0x${string}`, ...`0x${string}`[]] };
      const decoded = decodeEventLog({
        abi: PORTAL_ABI,
        data: logData.data,
        topics: logData.topics,
      });
      args = decoded.args;
    } catch {
      args = (log as any).args;
    }

    if (!args || !args.token) {
      console.warn('[ChainListener] TokenTraded: invalid args');
      return;
    }

    const tokenAddress = String(args.token).toLowerCase();
    const volume = BigInt(args.eth || 0);
    const platformFee = BigInt(args.fee || 0);

    console.log(`[ChainListener] Token${isBuy ? 'Bought' : 'Sold'}: ${tokenAddress}, volume=${volume}, fee=${platformFee}`);

    // Update database
    this.dataStore.updateTokenVolume(tokenAddress, volume, platformFee);

    // 计算 beneficiary 实际收到的税费 (volume * taxRate / 10000)
    const token = this.dataStore.getToken(tokenAddress);
    const beneficiaryTax = token && token.taxRate > 0
      ? (volume * BigInt(token.taxRate)) / BigInt(10000)
      : BigInt(0);

    // Emit event - 发送正确的 beneficiary 税费，而不是平台手续费
    this.events.onTokenTraded({
      token: tokenAddress,
      volume: volume.toString(),
      tax: beneficiaryTax.toString(),
      isBuy,
    });
  }

  /**
   * 处理 TaxSet 事件 (作为备份，主要通过 calldata 获取 beneficiary)
   * log.data 结构: (address token, uint256 taxRate, address beneficiary)
   */
  private handleTaxSetByTopic(log: { topics: string[]; data: string }) {
    const data = log.data.slice(2); // 去掉 0x 前缀

    // 解析数据: 每个参数 32 bytes (64 hex chars)
    const token = '0x' + data.slice(24, 64);
    const taxRate = Number(BigInt('0x' + data.slice(64, 128)));
    const beneficiary = '0x' + data.slice(152, 192);

    const tokenLower = token.toLowerCase();
    const beneficiaryLower = beneficiary.toLowerCase();

    const hasValidBeneficiary = beneficiaryLower !== ZERO_ADDRESS;

    if (hasValidBeneficiary) {
      console.log(`[ChainListener] TaxSet: token=${tokenLower}, rate=${taxRate} (${taxRate / 100}%), beneficiary=${beneficiaryLower}`);

      // 更新数据库
      this.dataStore.updateTokenTax(tokenLower, taxRate, beneficiaryLower);

      // Emit event
      this.events.onTaxSet({
        token: tokenLower,
        taxRate,
        beneficiary: beneficiaryLower,
      });
    } else if (taxRate > 0) {
      // 只更新 taxRate，保留已有 beneficiary
      const existingToken = this.dataStore.getToken(tokenLower);
      const existingBeneficiary = existingToken?.beneficiary || '';
      this.dataStore.updateTokenTax(tokenLower, taxRate, existingBeneficiary);
    }
  }

  /**
   * 处理 TaxRateSet 事件 (address token, uint256 taxRate)
   */
  private handleTaxRateSetByTopic(log: { topics: string[]; data: string }) {
    const data = log.data.slice(2); // 去掉 0x 前缀

    const token = '0x' + data.slice(24, 64);
    const taxRate = Number(BigInt('0x' + data.slice(64, 128)));

    const tokenLower = token.toLowerCase();

    console.log(`[ChainListener] TaxRateSet: token=${tokenLower}, rate=${taxRate} (${taxRate / 100}%)`);

    // 保留 beneficiary
    const existingToken = this.dataStore.getToken(tokenLower);
    const beneficiary = existingToken?.beneficiary || '';

    // 更新税率
    this.dataStore.updateTokenTax(tokenLower, taxRate, beneficiary);

    // Emit event
    this.events.onTaxSet({
      token: tokenLower,
      taxRate,
      beneficiary,
    });
  }

  /**
   * 通过 getTokenV7 获取 taxRate 和 quoteTokenAddress
   */
  private async getTokenInfo(tokenAddress: string): Promise<{ taxRate: number; quoteToken: string }> {
    try {
      const result = await this.httpClient.readContract({
        address: PORTAL_ADDRESS,
        abi: [
          {
            name: 'getTokenV7',
            type: 'function',
            stateMutability: 'view',
            inputs: [{ name: 'token', type: 'address' }],
            outputs: [
              {
                name: 'state',
                type: 'tuple',
                components: [
                  { name: 'status', type: 'uint8' },
                  { name: 'reserve', type: 'uint256' },
                  { name: 'circulatingSupply', type: 'uint256' },
                  { name: 'price', type: 'uint256' },
                  { name: 'tokenVersion', type: 'uint256' },
                  { name: 'r', type: 'uint256' },
                  { name: 'h', type: 'uint256' },
                  { name: 'k', type: 'uint256' },
                  { name: 'dexSupplyThresh', type: 'uint256' },
                  { name: 'quoteTokenAddress', type: 'address' },
                  { name: 'nativeToQuoteSwapEnabled', type: 'bool' },
                  { name: 'extensionID', type: 'uint256' },
                  { name: 'taxRate', type: 'uint256' },
                  { name: 'pool', type: 'address' },
                  { name: 'progress', type: 'uint256' },
                  { name: 'lpFeeProfile', type: 'uint256' },
                  { name: 'dexId', type: 'uint256' },
                ],
              },
            ],
          },
        ],
        functionName: 'getTokenV7',
        args: [tokenAddress as `0x${string}`],
      });

      // @ts-ignore
      const taxRate = Number(result.taxRate || 0);
      // @ts-ignore
      const quoteToken = String(result.quoteTokenAddress || '').toLowerCase();

      return { taxRate, quoteToken };
    } catch {
      return { taxRate: 0, quoteToken: '' };
    }
  }

  // 保留旧函数兼容性
  private async getTokenTaxRate(tokenAddress: string): Promise<number> {
    const { taxRate } = await this.getTokenInfo(tokenAddress);
    return taxRate;
  }

  private cleanup() {
    // 清除 tx fetch 队列
    this.txFetchQueue = [];

    for (const unwatch of this.unwatch) {
      try {
        unwatch();
      } catch {
        // Ignore errors during cleanup
      }
    }
    this.unwatch = [];
  }

  stop() {
    console.log('[ChainListener] Stopping...');
    this.cleanup();
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }
}
