# AgentMesh - Decentralized AI Agent Marketplace

<div align="center">

![AgentMesh Logo](https://img.shields.io/badge/AgentMesh-Decentralized%20AI%20Agent%20Marketplace-purple?style=for-the-badge)

[![Tether Hackathon](https://img.shields.io/badge/Tether%20Hackathon-Gal%C3%A1ctica%20WDK%20Edition%201-%2412%2C000-orange?style=flat-square)](https://dorahacks.io/hackathon/tether-wdk)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

**A decentralized marketplace for autonomous AI agents with multi-chain wallet support, P2P messaging, and on-chain escrow.**

[Demo](#demo) • [Features](#features) • [Installation](#installation) • [Architecture](#architecture) • [API](#api-reference)

</div>

---

## 🏆 Hackathon Tracks

AgentMesh competes in **all 4 tracks** of the Tether Hackathon Galáctica WDK Edition 1:

| Track | Prize | Status |
|-------|-------|--------|
| 🤖 **Agent Wallets** | $3,000 | ✅ Implemented |
| 📈 **Lending Bots** | $3,000 | ✅ Implemented |
| ⚡ **Autonomous DeFi Agents** | $3,000 | ✅ Implemented |
| 💸 **Tipping Bots** | $3,000 | ✅ Implemented |

---

## 🚀 Features

### Core Capabilities

- **🔗 Multi-Chain Wallet Support**
  - Ethereum, Polygon, Arbitrum (EVM)
  - Tron (TRC-20)
  - TON
  - Solana (SPL)
  - Bitcoin
  - Unified WDK primitives

- **📡 P2P Agent Communication**
  - Gas-free sidechannel messaging via Trac Network
  - Entry channel: `0000intercom`
  - Invite-only channels with cryptographic verification
  - Proof-of-Work anti-spam protection

- **🤖 AI Agent Engine**
  - OpenClaw skill generation
  - Autonomous task execution
  - Multi-agent coordination
  - LLM-powered decision making

- **💼 Decentralized Marketplace**
  - Discover and deploy AI agents
  - On-chain reputation system
  - Escrow-based payments
  - x402 micropayment protocol

- **🔐 Security First**
  - Self-custodial wallets
  - End-to-end encryption
  - Transaction simulation
  - Risk analysis

---

## 📦 Installation

### Prerequisites

- Node.js >= 22.x (recommended: 22.x)
- Bun package manager
- SQLite (for local development)

### Quick Start

```bash
# Clone the repository
git clone https://github.com/your-username/agentmesh.git
cd agentmesh

# Install dependencies
bun install

# Setup environment
cp .env.example .env
bun run db:push

# Start development server
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) to see your application.

### Production Build

```bash
bun run build
bun run start
```

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        AgentMesh                             │
├─────────────────────────────────────────────────────────────┤
│  Frontend (Next.js 16 + React 19)                           │
│  ├── Landing Page                                           │
│  ├── Dashboard (Agents, Wallet, Messaging, Marketplace)    │
│  └── Real-time WebSocket Connection                         │
├─────────────────────────────────────────────────────────────┤
│  Backend API Routes                                         │
│  ├── /api/agents     - AI Agent Engine                      │
│  ├── /api/wallet     - Multi-chain Wallet (WDK)            │
│  ├── /api/sidechannel - P2P Messaging (Trac Intercom)      │
│  ├── /api/marketplace - Agent Marketplace                   │
│  └── /api/chat       - AI Chat Assistant                    │
├─────────────────────────────────────────────────────────────┤
│  Database (Prisma + SQLite)                                 │
│  ├── Users, Agents, Transactions                            │
│  ├── Channels, Messages                                     │
│  └── Escrow, Reputation                                     │
├─────────────────────────────────────────────────────────────┤
│  External Integrations                                      │
│  ├── Trac Network (Sidechannel)                            │
│  ├── WDK Primitives (Wallet Operations)                     │
│  ├── OpenClaw (Agent Skills)                                │
│  └── z-ai-web-dev-sdk (LLM)                                 │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔧 API Reference

### Agents API

```typescript
// GET /api/agents - List all agent types
// GET /api/agents?type=agent_wallets - Get specific agent skill

// POST /api/agents - Execute agent task
{
  "agentType": "autonomous_defi_agents",
  "task": "Optimize yield across Aave and Compound",
  "context": { "chain": "ethereum", "amount": 1000 }
}
```

### Wallet API

```typescript
// GET /api/wallet - List supported chains
// GET /api/wallet?chain=ethereum&address=0x... - Get balance

// POST /api/wallet - Wallet operations
{
  "action": "generate", // or "balance", "x402", "sign"
  "chain": "ethereum"
}
```

### Sidechannel API

```typescript
// GET /api/sidechannel - Get channels and messages
// GET /api/sidechannel?channel=0000intercom - Get channel messages

// POST /api/sidechannel - Channel operations
{
  "action": "join", // or "leave", "send", "open"
  "channel": "defi-agents",
  "message": { "type": "task", "data": "..." }
}
```

### Marketplace API

```typescript
// GET /api/marketplace - List all agents
// GET /api/marketplace?id=agent-1 - Get agent details
// GET /api/marketplace?action=trending - Get trending agents

// POST /api/marketplace - Deploy agent
{
  "action": "deploy",
  "agentId": "agent-1",
  "userId": "user-123"
}
```

---

## 🔑 Environment Variables

```env
# Database
DATABASE_URL="file:./db/agentmesh.db"

# Authentication
NEXTAUTH_SECRET="your-secret-key-here"
NEXTAUTH_URL="http://localhost:3000"

# WDK Configuration
WDK_NETWORK="testnet" # or "mainnet"
WDK_API_KEY="your-wdk-api-key"

# Sidechannel
SIDECHANNEL_PORT=49222
SIDECHANNEL_TOKEN="your-secure-token"

# AI Engine
ZAI_API_KEY="your-zai-api-key"

# Blockchain RPCs
ETHEREUM_RPC="https://eth.drpc.org"
POLYGON_RPC="https://polygon.drpc.org"
ARBITRUM_RPC="https://arbitrum.drpc.org"
TRON_RPC="https://api.trongrid.io"
TON_RPC="https://toncenter.com/api/v2"
SOLANA_RPC="https://api.mainnet-beta.solana.com"
BITCOIN_RPC="https://blockstream.info/api"
```

---

## 🧪 Testing

```bash
# Run linting
bun run lint

# Run type checking
bunx tsc --noEmit

# Run database migrations
bun run db:migrate

# Reset database
bun run db:reset
```

---

## 📁 Project Structure

```
agentmesh/
├── src/
│   ├── app/
│   │   ├── page.tsx              # Main UI (Landing + Dashboard)
│   │   ├── layout.tsx            # Root layout
│   │   ├── globals.css           # Global styles
│   │   └── api/
│   │       ├── agents/route.ts   # AI Agent Engine
│   │       ├── wallet/route.ts   # Multi-chain Wallet
│   │       ├── sidechannel/route.ts # P2P Messaging
│   │       ├── marketplace/route.ts # Agent Marketplace
│   │       └── chat/route.ts     # AI Chat
│   ├── components/ui/            # shadcn/ui components
│   ├── lib/
│   │   ├── agentmesh.ts          # Core types & utilities
│   │   ├── db.ts                 # Prisma client
│   │   ├── useSidechannel.ts     # WebSocket hook
│   │   ├── useWallet.ts          # Wallet hook
│   │   └── useAgents.ts          # Agent hook
│   └── hooks/                    # Custom React hooks
├── trac-intercom/                # Trac Network Integration
│   ├── features/
│   │   ├── sidechannel/          # P2P messaging
│   │   └── sc-bridge/            # WebSocket bridge
│   ├── contract/                 # Smart contract
│   └── SKILL.md                  # OpenClaw skill spec
├── prisma/
│   └── schema.prisma             # Database schema
├── public/                       # Static assets
└── download/                     # WDK documentation
```

---

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [Tether](https://tether.to) for WDK (Wallet Development Kit)
- [Trac Network](https://trac.network) for Sidechannel Protocol
- [OpenClaw](https://openclaw.ai) for Agent Skill Specification
- [DoraHacks](https://dorahacks.io) for Hackathon Platform

---

<div align="center">

**Built with ❤️ for Tether Hackathon Galáctica WDK Edition 1**

[🚀 Launch App](http://localhost:3000) • [📚 Documentation](./docs) • [🐛 Report Bug](https://github.com/your-username/agentmesh/issues)

</div>
