import WebSocket from 'ws';
import { formatEther } from 'viem';

const WS_URL = 'wss://whogotpump.duckdns.org/ws';
const TARGET_ADDRESS = '0x5A0c1F73D39CCAFe275b5E6b3b9a731784A9d24C'.toLowerCase();

async function verify() {
  console.log('=== 通过 WebSocket 验证服务器数据 ===\n');
  console.log('目标地址:', TARGET_ADDRESS);
  console.log('WebSocket URL:', WS_URL);

  return new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(WS_URL);

    ws.on('open', () => {
      console.log('\n已连接到服务器');
      ws.send(JSON.stringify({ type: 'get_snapshot' }));
    });

    ws.on('message', (data: WebSocket.Data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === 'snapshot') {
          console.log('\n收到 snapshot 数据');
          console.log('代币总数:', message.data.tokens.length);
          console.log('排行榜条目:', message.data.leaderboard.length);

          // 找到目标地址
          const target = message.data.leaderboard.find(
            (entry: any) => entry.address.toLowerCase() === TARGET_ADDRESS
          );

          if (target) {
            console.log('\n=== 目标地址数据 ===');
            console.log('地址:', target.address);
            console.log('代币数量:', target.tokenCount);
            console.log('关联代币:', target.tokens);
            console.log('总交易量 (wei):', target.totalVolume);
            console.log('总交易量 (BNB):', formatEther(BigInt(target.totalVolume || '0')));
            console.log('总税费 (wei):', target.totalTaxReceived);
            console.log('总税费 (BNB):', formatEther(BigInt(target.totalTaxReceived || '0')));
            console.log('得分:', target.score);

            // 验证排名
            const rank = message.data.leaderboard.findIndex(
              (e: any) => e.address.toLowerCase() === TARGET_ADDRESS
            ) + 1;
            console.log('排名:', rank);

            // 如果有关联代币，显示代币详情
            if (target.tokens && target.tokens.length > 0) {
              console.log('\n=== 关联代币详情 ===');
              for (const tokenAddr of target.tokens) {
                const token = message.data.tokens.find((t: any) => t.address === tokenAddr);
                if (token) {
                  console.log(`\n代币: ${token.name} (${token.symbol})`);
                  console.log('  地址:', token.address);
                  console.log('  税率:', token.taxRate / 100, '%');
                  console.log('  beneficiary:', token.beneficiary);
                  console.log('  总交易量:', formatEther(BigInt(token.totalVolume || '0')), 'BNB');
                  console.log('  总税费:', formatEther(BigInt(token.totalTax || '0')), 'BNB');
                }
              }
            }
          } else {
            console.log('\n❌ 未找到目标地址');

            // 显示排行榜前 5
            console.log('\n排行榜前 5:');
            for (let i = 0; i < Math.min(5, message.data.leaderboard.length); i++) {
              const entry = message.data.leaderboard[i];
              console.log(`${i + 1}. ${entry.address}: ${formatEther(BigInt(entry.totalTaxReceived || '0'))} BNB (${entry.tokenCount} 代币)`);
            }
          }

          ws.close();
          resolve();
        }
      } catch (err) {
        console.error('解析消息失败:', err);
      }
    });

    ws.on('error', (err) => {
      console.error('WebSocket 错误:', err);
      reject(err);
    });

    ws.on('close', () => {
      console.log('\n连接已关闭');
    });

    // 超时
    setTimeout(() => {
      ws.close();
      reject(new Error('超时'));
    }, 30000);
  });
}

verify().catch(console.error);
