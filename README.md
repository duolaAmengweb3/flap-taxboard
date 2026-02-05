# Flap TaxBoard

A real-time tax fee tracking dashboard for Flap protocol on BNB Chain.

## Features

- **Real-time Token Monitoring** - Listen to token creation events on Flap protocol
- **Tax Flow Tracking** - Track beneficiary addresses and their accumulated tax fees
- **Leaderboard** - Rank addresses by total tax revenue collected
- **Address Details** - View all tokens associated with each beneficiary
- **Persistent Storage** - SQLite database for data persistence
- **Mobile Responsive** - Works on all screen sizes

## Tech Stack

- Next.js 15 + React 19
- WebSocket for real-time updates
- viem for blockchain interaction
- SQLite (better-sqlite3) for storage
- Tailwind CSS

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm

### Installation

```bash
pnpm install
```

### Development

```bash
# Start the Next.js frontend
pnpm dev

# Start the backend server (in another terminal)
pnpm server:dev
```

### Production

```bash
pnpm build
pnpm start
pnpm server
```

## License

MIT
