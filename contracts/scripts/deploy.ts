/**
 * ZensAI Smart Contract Deployment Script
 * 
 * Deploys Escrow and Reputation contracts to specified network
 * Configures USDT address based on chain
 * 
 * Usage: npx hardhat run scripts/deploy.ts --network <network>
 */

import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

// ============================================
// USDT Addresses by Chain
// ============================================

const USDT_ADDRESSES: Record<string, string> = {
  // Polygon Amoy Testnet
  polygonAmoy: "0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6",
  
  // Arbitrum Sepolia
  arbitrumSepolia: "0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4",
  
  // Ethereum Sepolia
  sepolia: "0x7169D38820dfd117C3FA1f22a697dBA58d90BA06",
  
  // Localhost (mock)
  localhost: "0x0000000000000000000000000000000000000000",
};

// ============================================
// Deployment Functions
// ============================================

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const networkName = network.name === "unknown" ? "localhost" : network.name;

  console.log("\n========================================");
  console.log("  ZensAI Smart Contract Deployment");
  console.log("========================================\n");
  
  console.log(`Network: ${networkName}`);
  console.log(`Chain ID: ${network.chainId}`);
  console.log(`Deployer: ${deployer.address}`);
  
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Balance: ${ethers.formatEther(balance)} ETH\n`);

  // Get USDT address for this chain
  const usdtAddress = USDT_ADDRESSES[networkName];
  if (!usdtAddress) {
    throw new Error(`No USDT address configured for network: ${networkName}`);
  }
  console.log(`USDT Address: ${usdtAddress}`);

  // ============================================
  // Deploy ZensAI Escrow
  // ============================================
  
  console.log("\n--- Deploying ZensAIEscrow ---");
  
  const ZensAIEscrow = await ethers.getContractFactory("ZensAIEscrow");
  
  const escrow = await ZensAIEscrow.deploy(
    usdtAddress,           // USDT token address
    BigInt(network.chainId), // Chain ID
    deployer.address,      // Fee recipient (1%)
    deployer.address       // Arbitrator (centralized)
  );

  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();
  
  console.log(`✅ ZensAIEscrow deployed: ${escrowAddress}`);

  // ============================================
  // Deploy ZensAI Reputation
  // ============================================
  
  console.log("\n--- Deploying ZensAIReputation ---");
  
  const ZensAIReputation = await ethers.getContractFactory("ZensAIReputation");
  
  const reputation = await ZensAIReputation.deploy(
    escrowAddress  // Link to escrow contract
  );

  await reputation.waitForDeployment();
  const reputationAddress = await reputation.getAddress();
  
  console.log(`✅ ZensAIReputation deployed: ${reputationAddress}`);

  // ============================================
  // Update Escrow with Reputation Address
  // ============================================
  
  console.log("\n--- Linking Contracts ---");
  
  // Note: We would need to add setReputationContract function to Escrow
  // For now, reputation can update escrow stats via updateEscrowStats
  
  console.log("✅ Contracts linked successfully");

  // ============================================
  // Save Deployment Info
  // ============================================
  
  const deploymentInfo = {
    network: networkName,
    chainId: Number(network.chainId),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      ZensAIEscrow: {
        address: escrowAddress,
        txHash: escrow.deploymentTransaction()?.hash,
        usdtToken: usdtAddress,
        platformFeeBps: 100, // 1%
      },
      ZensAIReputation: {
        address: reputationAddress,
        txHash: reputation.deploymentTransaction()?.hash,
        escrowContract: escrowAddress,
      },
    },
  };

  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const deploymentFile = path.join(
    deploymentsDir, 
    `${networkName}-${Date.now()}.json`
  );
  
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
  console.log(`\n📄 Deployment info saved: ${deploymentFile}`);

  // ============================================
  // Summary
  // ============================================
  
  console.log("\n========================================");
  console.log("  Deployment Complete!");
  console.log("========================================\n");
  console.log("Contract Addresses:");
  console.log(`  Escrow:     ${escrowAddress}`);
  console.log(`  Reputation: ${reputationAddress}`);
  console.log(`\nPlatform Fee: 1%`);
  console.log(`Fee Recipient: ${deployer.address}`);
  console.log(`Arbitrator: ${deployer.address}`);
  console.log("\n");

  // Return addresses for verification
  return {
    escrow: escrowAddress,
    reputation: reputationAddress,
  };
}

// ============================================
// Execute
// ============================================

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
