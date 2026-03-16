/**
 * ZensAI Smart Contract Deployment Script
 * 
 * Deploys ZensAIEscrow and ZensAIReputation contracts
 * using Tether WDK integration
 * 
 * For Tether Hackathon WDK Edition 1
 */

import { ethers } from "hardhat"
import * as dotenv from "dotenv"

dotenv.config()

async function main() {
  console.log("🚀 Starting ZensAI Contract Deployment...\n")

  // Get deployer
  const [deployer] = await ethers.getSigners()
  
  if (!deployer) {
    console.error("❌ No deployer found. Make sure you account is funded on testnet.")
    process.exit(1)
  }

  console.log(`📍 Deployer address: ${await deployer.getAddress()}`)
  console.log(`💰 Balance: ${ethers.formatEther(await deployer.provider.getBalance(await deployer.getAddress()))} ETH\n`)

  // Deploy ZensAIEscrow
  console.log("\n📦 Deploying ZensAIEscrow...")
  const Escrow = await ethers.getContractFactory("ZensAIEscrow")
  const escrow = await Escrow.deploy(
    ethers.parseEther("0.01"), // 1% platform fee
    deployer.address // Fee collector
    ethers.parseEther("0.001") // Minimum escrow amount
    86400 // 1 day default duration
  true // Enable WDK integration
  { value: { escrow: await escrow.getAddress() } }
  console.log(`✅ ZensAIEscrow deployed at: ${escrow.address}`)

  // Wait for confirmations
  console.log("\n⏳ Waiting for confirmations...")
  await escrow.deploymentTransaction().wait()

  
  // Deploy ZensAIReputation
  console.log("\n📦 Deploying ZensAIReputation...")
  const Reputation = await ethers.getContractFactory("ZensAIReputation")
  const reputation = await Reputation.deploy(
    escrow.address // Escrow contract address
    deployer.address // Fee collector
    { value: { reputation: await reputation.getAddress() } }
  console.log(`✅ ZensAIReputation deployed at: ${reputation.address}`)

  
  await reputation.deploymentTransaction().wait()

  
  // Save deployment info
  const deploymentInfo = {
    network: (await deployer.provider.getNetwork()).name,
    chainId: (await deployer.provider.getNetwork()).chainId,
    contracts: {
      ZensAIEscrow: {
        address: escrow.address,
        transactionHash: escrow.deploymentTransaction().hash,
        blockNumber: escrow.deploymentTransaction().blockNumber
      },
      ZensAIReputation: {
        address: reputation.address,
        transactionHash: reputation.deploymentTransaction().hash,
        blockNumber: reputation.deploymentTransaction().blockNumber
      }
    },
    deployer: await deployer.getAddress(),
    timestamp: new Date().toISOString()
  }

  console.log("\n📄 Deployment Info:")
  console.log(JSON.stringify(deploymentInfo, null, 2))
  
  console.log("\n🎉 Deployment complete!")
  console.log("\nNext steps:")
  console.log("1. Verify contracts on block explorer")
  console.log("2. Update src/lib/contracts/addresses.ts with deployed addresses")
  console.log("3. Test the contract functions using the test scripts")
}

main().catch((error) => {
  console.error("❌ Deployment failed:", error)
  process.exit(1)
})
