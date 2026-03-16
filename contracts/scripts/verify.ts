/**
 * ZensAI Contract Verification Script
 * 
 * Verifies deployed contracts on block explorer
 * For Tether Hackathon WDK Edition 1
 */

import { ethers } from "hardhat"
import * as dotenv from "dotenv"

dotenv.config()

interface DeploymentInfo {
  escrowAddress: string
  reputationAddress: string
}

// Load deployment info
const DEPLOYMENT_FILE = "../deployments.json"

async function verifyContracts() {
  console.log("🔍 Starting contract verification...\n")

  // Load deployment info
  const fs = require("fs")
  if (!fs.existsSync(DEPLOYMENT_FILE)) {
    console.error("❌ No deployment file found. Run deploy.ts first.")
    process.exit(1)
  }

  const deploymentInfo: DeploymentInfo = JSON.parse(
    fs.readFileSync(DEPLOYMENT_FILE, "utf8")
  )

  // Get network info
  const network = process.env.NETWORK || "polygonAmoy"
  const apiKey = process.env.ETHERSCAN_API_KEY || process.env.ARBISCAN_API_KEY

  if (!apiKey) {
    console.error("❌ No Etherscan API key found. Set ETHERSCAN_API_KEY or ARBISCAN_API_KEY in .env")
    process.exit(1)
  }

  console.log(`📍 Network: ${network}`)
  console.log(`📍 Escrow Address: ${deploymentInfo.escrowAddress}`)
  console.log(`📍 Reputation Address: ${deploymentInfo.reputationAddress}`)

  // Verify contracts
  const contracts = [
    {
      name: "ZensAIEscrow",
      address: deploymentInfo.escrowAddress,
      constructorArguments: [
        ethers.parseEther("0.01"), // 1% platform fee
        ethers.ZeroAddress, // Fee collector (placeholder)
        ethers.parseEther("0.001"), // Minimum escrow
        86400, // 1 day duration
        true // WDK enabled
      ]
    },
    {
      name: "ZensAIReputation",
      address: deploymentInfo.reputationAddress,
      constructorArguments: [
        deploymentInfo.escrowAddress
      ]
    }
  ]

  for (const contract of contracts) {
    console.log(`\n🔍 Verifying ${contract.name}...`)
    
    try {
      // In a real scenario, you would use hardhat-etherscan plugin
      // For demo, we just show the verification command
      console.log(`\nTo verify on Etherscan:`)
      console.log(`https://${network === 'polygonAmoy' ? 'amoy.polygonscan' : 'sepolia.etherscan'}.io/verify?address=${contract.address}`)
      
      console.log("\nConstructor Arguments (ABI-encoded):")
      contract.constructorArguments.forEach((arg, i) => {
        console.log(`  ${i}: ${arg}`)
      })

      console.log("\nContract ABI:")
      console.log(`Available at: contracts/abis/${contract.name}.json`)
      
    } catch (error) {
      console.error(`❌ Verification info for ${contract.name} failed:`, error)
    }
  }

  console.log("\n✅ Verification information generated!")
  console.log("\nNext steps:")
  console.log("1. Visit the block explorer URLs above")
  console.log("2. Paste the constructor arguments")
  console.log("3. Click 'Verify' to verify your contract")
}

verifyContracts().catch((error) => {
  console.error("❌ Verification failed:", error)
  process.exit(1)
})
