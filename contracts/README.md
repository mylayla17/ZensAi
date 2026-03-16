# ZensAI Smart Contracts

Smart contracts untuk ZensAI - Decentralized AI Agent Marketplace.

## 📋 Contracts Overview

| Contract | Purpose | Track |
|----------|---------|-------|
| **ZensAIEscrow** | Multi-chain USDT escrow dengan 1% fee | All Tracks |
| **ZensAIReputation** | On-chain reputation untuk users & agents | Marketplace |

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     ZensAI DApp                              │
│  (Next.js Frontend + Database for hybrid tracking)          │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ Web3 Calls
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  Smart Contracts Layer                       │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐      ┌─────────────────────────────┐   │
│  │  ZensAIEscrow   │◄────►│  ZensAIReputation          │   │
│  │                 │      │                             │   │
│  │ - Create/Fund   │      │ - Rate Users/Agents        │   │
│  │ - Release/Refund│      │ - Trust Score Calculation  │   │
│  │ - Dispute       │      │ - Verified Reviews         │   │
│  └─────────────────┘      └─────────────────────────────┘   │
│           │                                                │
│           ▼                                                 │
│  ┌─────────────────┐                                        │
│  │  USDT Token     │                                        │
│  │  (ERC-20)       │                                        │
│  └─────────────────┘                                        │
└─────────────────────────────────────────────────────────────┘
                              │
                              │ Deployed On
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              Multi-Chain Testnets                           │
├─────────────────────────────────────────────────────────────┤
│  Polygon Amoy │ Arbitrum Sepolia │ Ethereum Sepolia        │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or bun

### Installation

```bash
cd contracts
npm install
```

### Compile Contracts

```bash
npm run compile
```

### Deploy to Testnet

```bash
# Copy environment file
cp .env.example .env

# Edit .env with your keys
nano .env

# Deploy to Polygon Amoy (recommended for testing)
npm run deploy:polygon

# Or deploy to Arbitrum Sepolia
npm run deploy:arbitrum

# Or local test
npm run deploy:localhost
```

## 📝 Contract Details

### ZensAIEscrow

**Features:**
- ✅ Multi-chain USDT support
- ✅ 1% platform fee
- ✅ Time-locked escrow (1 hour - 30 days)
- ✅ Dispute resolution dengan arbitrator
- ✅ Auto-refund on expiry
- ✅ Platform stats tracking

**Key Functions:**
```solidity
// Create escrow
createEscrow(seller, amount, duration, agentId, metadata)

// Fund escrow
fundEscrow(escrowId)

// Release to seller
releaseEscrow(escrowId)

// Open dispute
openDispute(escrowId, reason)

// Resolve (arbitrator only)
resolveDispute(escrowId, winner, buyerPercent)
```

### ZensAIReputation

**Features:**
- ✅ 1-5 star ratings
- ✅ Verified purchase reviews (linked to escrow)
- ✅ Trust score calculation (0-1000)
- ✅ Agent ratings
- ✅ Anti-gaming cooldown (24h)

**Key Functions:**
```solidity
// Rate user
rateUser(target, score, review, escrowId)

// Rate agent
rateAgent(agentId, score, review, escrowId)

// Get reputation
getUserReputation(userAddress)
getAgentReputation(agentId)
```

## 🔧 Configuration

### Platform Fee
- Default: 1% (100 basis points)
- Maximum: 10%
- Collected on completed escrows

### Arbitrator
- Centralized for MVP
- Can be upgraded to DAO governance
- Resolves disputes within 7 days

### Supported Chains

| Chain | Testnet | USDT Address |
|-------|---------|--------------|
| Polygon | Amoy | `0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6` |
| Arbitrum | Sepolia | `0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4` |
| Ethereum | Sepolia | `0x7169D38820dfd117C3FA1f22a697dBA58d90BA06` |

## 🧪 Testing

```bash
# Run all tests
npm test

# Run with coverage
npx hardhat coverage
```

## 📦 Deployment Outputs

Deployment info disimpan di `deployments/` folder:

```json
{
  "network": "polygonAmoy",
  "chainId": 80002,
  "contracts": {
    "ZensAIEscrow": {
      "address": "0x...",
      "usdtToken": "0x..."
    },
    "ZensAIReputation": {
      "address": "0x..."
    }
  }
}
```

## 🔗 Integration dengan App

### Hybrid Approach

1. **Database (Prisma)** - Tracking & UI queries
2. **Smart Contract** - Settlement & verification

### Flow:
```
User Action → API creates DB record → Frontend calls contract
                                         ↓
Contract event emitted → API updates DB → UI refreshes
```

### Example Integration:

```typescript
// Frontend: Call smart contract
const escrow = new ethers.Contract(ESCROW_ADDRESS, ABI, signer);
await escrow.createEscrow(seller, amount, duration, agentId, metadata);

// Listen for events
escrow.on("EscrowCreated", (id, buyer, seller, amount) => {
  // Update local state
  fetchEscrows();
});
```

## 📄 License

MIT License - ZensAI Team

## 🏆 Hackathon

Built for **Tether Hackathon WDK Edition 1 - Galáctica**

- Track: Agent Wallets, Lending Bots, DeFi Agents, Tipping Bots
- Prize Pool: $12,000
