# ZensAI Smart Contracts - Deployment Guide

## 🚀 Quick Deployment

### 1. Install Dependencies

```bash
cd contracts
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
nano .env
```

Required environment variables:
- `PRIVATE_KEY` - Your wallet private key (without 0x prefix)
- `POLYGONSCAN_API_KEY` - For contract verification on Polygon
- `ARBISCAN_API_KEY` - For contract verification on Arbitrum

### 3. Get Testnet Tokens

**Polygon Amoy:**
- Faucet: https://faucet.polygon.technology/
- Select "Amoy" network
- Enter your wallet address

**Arbitrum Sepolia:**
- Faucet: https://faucet.quicknode.com/arbitrum/sepolia
- Or use: https://www.alchemy.com/faucets/arbitrum-sepolia

### 4. Deploy Contracts

```bash
# Deploy to Polygon Amoy (recommended)
npm run deploy:polygon

# Or deploy to Arbitrum Sepolia
npm run deploy:arbitrum
```

### 5. Verify Contracts (Optional)

After deployment, verify on block explorer:

```bash
# For Polygon Amoy
npx hardhat verify --network polygonAmoy <ESCROW_ADDRESS> <USDT_ADDRESS> <CHAIN_ID> <FEE_RECIPIENT> <ARBITRATOR>

npx hardhat verify --network polygonAmoy <REPUTATION_ADDRESS> <ESCROW_ADDRESS>
```

## 📋 Post-Deployment Steps

### 1. Update Contract Addresses

After deployment, update the following files:

**Frontend (`src/lib/contracts.ts`):**
```typescript
export const CONTRACTS = {
  80002: { // Polygon Amoy
    escrow: '0x...', // Your deployed address
    reputation: '0x...', // Your deployed address
    usdt: '0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6',
  },
};
```

### 2. Test the Contracts

Use the block explorer to test:
- Polygon Amoy: https://amoy.polygonscan.com
- Arbitrum Sepolia: https://sepolia.arbiscan.io

### 3. Get Test USDT

For testing, you need test USDT:
- Polygon Amoy USDT: `0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6`
- Mint or request from faucet

## 🔧 Contract Functions

### Escrow Contract

```typescript
// Create escrow
await escrow.createEscrow(
  sellerAddress,       // address
  amountInUSDT,        // uint256 (6 decimals)
  durationInSeconds,   // uint256 (min 1 hour, max 30 days)
  agentId,             // bytes32 (use ethers.zeroPadBytes32("0x") for none)
  metadata             // string (IPFS hash or JSON)
);

// Fund escrow (buyer must approve USDT first)
await usdt.approve(escrowAddress, amount);
await escrow.fundEscrow(escrowId);

// Release escrow (buyer only)
await escrow.releaseEscrow(escrowId);

// Open dispute
await escrow.openDispute(escrowId, "Dispute reason");

// Resolve dispute (arbitrator only)
await escrow.resolveDispute(escrowId, winnerAddress, buyerPercent);
```

### Reputation Contract

```typescript
// Rate user
await reputation.rateUser(
  targetAddress,
  score,        // 1-5
  "Review text",
  escrowId      // 0 for non-verified review
);

// Rate agent
await reputation.rateAgent(
  agentId,
  score,        // 1-5
  "Review text",
  escrowId
);

// Get reputation
const rep = await reputation.getUserReputation(userAddress);
console.log("Trust Score:", rep.trustScore); // 0-1000
console.log("Average Rating:", rep.averageRating / 100); // e.g., 450 = 4.50
```

## ⚠️ Security Checklist

Before mainnet deployment:

- [ ] Change arbitrator to multi-sig or DAO
- [ ] Set different fee recipient from deployer
- [ ] Test all functions on testnet
- [ ] Get contract audit
- [ ] Set up monitoring for events
- [ ] Create emergency pause procedure
- [ ] Document all admin functions

## 📊 Gas Estimates

| Function | Estimated Gas |
|----------|--------------|
| createEscrow | ~80,000 |
| fundEscrow | ~65,000 |
| releaseEscrow | ~75,000 |
| openDispute | ~50,000 |
| resolveDispute | ~80,000 |
| rateUser | ~80,000 |
| rateAgent | ~80,000 |

## 🐛 Troubleshooting

### "Insufficient funds"
- Get more test ETH/MATIC from faucets

### "Transfer failed"
- Check USDT approval: `await usdt.allowance(yourAddress, escrowAddress)`
- Approve if needed: `await usdt.approve(escrowAddress, amount)`

### "Invalid duration"
- Min: 3600 seconds (1 hour)
- Max: 2592000 seconds (30 days)

### "Rating too soon"
- Wait 24 hours between ratings for same target

## 📞 Support

- GitHub Issues: [zensai-contracts/issues]
- Discord: [ZensAI Community]
- Email: support@zensai.io

---

Built for **Tether Hackathon WDK Edition 1 - Galáctica** 🚀
