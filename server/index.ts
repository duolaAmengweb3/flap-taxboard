import { DataStore } from './data-store';
import { ChainListener } from './chain-listener';
import { WSServer } from './ws-server';

const WS_PORT = Number(process.env.WS_PORT) || 3016;

async function main() {
  console.log('=== Flap Token Monitor Server ===');
  console.log(`Starting WebSocket server on port ${WS_PORT}...`);

  // Initialize data store
  const dataStore = new DataStore();
  console.log('[Main] Data store initialized');

  // Initialize WebSocket server
  const wsServer = new WSServer(WS_PORT, dataStore);

  // Initialize chain listener with event callbacks
  const chainListener = new ChainListener(dataStore, {
    onTokenCreated: (token) => {
      const fullToken = dataStore.getToken(token.address);
      if (fullToken) {
        wsServer.broadcastTokenCreated(fullToken);
      }
    },
    onTokenTraded: (data) => {
      wsServer.broadcastTokenTraded(data);
    },
    onTaxSet: (data) => {
      wsServer.broadcastTaxSet(data);
    },
  });

  // Start listening to chain events
  await chainListener.start();

  // Graceful shutdown
  const shutdown = () => {
    console.log('\n[Main] Shutting down...');
    chainListener.stop();
    wsServer.close();
    dataStore.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  console.log('[Main] Server is running. Press Ctrl+C to stop.');
}

main().catch((error) => {
  console.error('[Main] Fatal error:', error);
  process.exit(1);
});
