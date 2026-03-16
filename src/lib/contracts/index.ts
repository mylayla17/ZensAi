/**
 * ZensAI Web3 Integration
 * 
 * Provides contract instances and helper functions
 * for interacting with smart contracts from the frontend.
 */

import { ethers, Contract, BrowserProvider, JsonRpcSigner } from 'ethers';
import { ESCROW_ABI, REPUTATION_ABI, ERC20_ABI } from './abis';
import {
  getEscrowAddress,
  getReputationAddress,
  getUSDTAddress,
  DEFAULT_CHAIN_ID,
  CHAIN_IDS,
  CHAIN_NAMES,
  RPC_URLS,
} from './addresses';

// ============================================
// Types
// ============================================

export type EscrowContract = Contract;
export type ReputationContract = Contract;
export type USDTContract = Contract;

export interface Contracts {
  escrow: EscrowContract | null;
  reputation: ReputationContract | null;
  usdt: USDTContract | null;
  chainId: number;
}

export interface WalletState {
  address: string | null;
  chainId: number | null;
  isConnected: boolean;
  isCorrectChain: boolean;
}

// ============================================
// Provider & Signer Management
// ============================================

let provider: BrowserProvider | null = null;
let signer: JsonRpcSigner | null = null;

/**
 * Initialize provider from window.ethereum
 */
export async function initProvider(): Promise<BrowserProvider | null> {
  if (typeof window === 'undefined' || !window.ethereum) {
    console.warn('No Ethereum provider found');
    return null;
  }

  provider = new BrowserProvider(window.ethereum as any);
  return provider;
}

/**
 * Get or create provider
 */
export function getProvider(): BrowserProvider | null {
  return provider;
}

/**
 * Get signer (requires wallet connection)
 */
export async function getSigner(): Promise<JsonRpcSigner | null> {
  if (!provider) {
    await initProvider();
  }
  if (!provider) return null;

  try {
    signer = await provider.getSigner();
    return signer;
  } catch {
    return null;
  }
}

// ============================================
// Contract Instances
// ============================================

/**
 * Get Escrow contract instance
 */
export async function getEscrowContract(chainId?: number): Promise<EscrowContract | null> {
  const signerOrProvider = await getSigner() || provider;
  if (!signerOrProvider) return null;

  const address = getEscrowAddress(chainId || DEFAULT_CHAIN_ID);
  if (!address || address === '0x0000000000000000000000000000000000000000') {
    return null;
  }

  return new Contract(address, ESCROW_ABI, signerOrProvider);
}

/**
 * Get Reputation contract instance
 */
export async function getReputationContract(chainId?: number): Promise<ReputationContract | null> {
  const signerOrProvider = await getSigner() || provider;
  if (!signerOrProvider) return null;

  const address = getReputationAddress(chainId || DEFAULT_CHAIN_ID);
  if (!address || address === '0x0000000000000000000000000000000000000000') {
    return null;
  }

  return new Contract(address, REPUTATION_ABI, signerOrProvider);
}

/**
 * Get USDT contract instance
 */
export async function getUSDTContract(chainId?: number): Promise<USDTContract | null> {
  const signerOrProvider = await getSigner() || provider;
  if (!signerOrProvider) return null;

  const address = getUSDTAddress(chainId || DEFAULT_CHAIN_ID);
  if (!address || address === '0x0000000000000000000000000000000000000000') {
    return null;
  }

  return new Contract(address, ERC20_ABI, signerOrProvider);
}

/**
 * Get all contract instances
 */
export async function getContracts(chainId?: number): Promise<Contracts> {
  const [escrow, reputation, usdt] = await Promise.all([
    getEscrowContract(chainId),
    getReputationContract(chainId),
    getUSDTContract(chainId),
  ]);

  return {
    escrow,
    reputation,
    usdt,
    chainId: chainId || DEFAULT_CHAIN_ID,
  };
}

// ============================================
// Wallet Connection
// ============================================

/**
 * Connect wallet
 */
export async function connectWallet(): Promise<WalletState> {
  if (!window.ethereum) {
    throw new Error('No Ethereum wallet found. Please install MetaMask.');
  }

  try {
    const accounts = await window.ethereum.request({
      method: 'eth_requestAccounts',
    });

    const chainIdHex = await window.ethereum.request({
      method: 'eth_chainId',
    });
    const chainId = parseInt(chainIdHex, 16);

    return {
      address: accounts[0],
      chainId,
      isConnected: true,
      isCorrectChain: chainId === DEFAULT_CHAIN_ID,
    };
  } catch (error: any) {
    throw new Error(error.message || 'Failed to connect wallet');
  }
}

/**
 * Switch to supported network
 */
export async function switchNetwork(chainId: number = DEFAULT_CHAIN_ID): Promise<boolean> {
  if (!window.ethereum) return false;

  const chainIdHex = `0x${chainId.toString(16)}`;

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainIdHex }],
    });
    return true;
  } catch (error: any) {
    // Chain not added, add it
    if (error.code === 4902) {
      return addNetwork(chainId);
    }
    throw error;
  }
}

/**
 * Add network to wallet
 */
export async function addNetwork(chainId: number): Promise<boolean> {
  if (!window.ethereum) return false;

  const chainConfig: Record<number, any> = {
    [CHAIN_IDS.POLYGON_AMOY]: {
      chainId: `0x${chainId.toString(16)}`,
      chainName: 'Polygon Amoy',
      nativeCurrency: {
        name: 'MATIC',
        symbol: 'MATIC',
        decimals: 18,
      },
      rpcUrls: [RPC_URLS[chainId]],
      blockExplorerUrls: ['https://amoy.polygonscan.com'],
    },
    [CHAIN_IDS.ARBITRUM_SEPOLIA]: {
      chainId: `0x${chainId.toString(16)}`,
      chainName: 'Arbitrum Sepolia',
      nativeCurrency: {
        name: 'ETH',
        symbol: 'ETH',
        decimals: 18,
      },
      rpcUrls: [RPC_URLS[chainId]],
      blockExplorerUrls: ['https://sepolia.arbiscan.io'],
    },
  };

  const config = chainConfig[chainId];
  if (!config) return false;

  try {
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [config],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get current wallet state
 */
export async function getWalletState(): Promise<WalletState> {
  if (!window.ethereum) {
    return {
      address: null,
      chainId: null,
      isConnected: false,
      isCorrectChain: false,
    };
  }

  try {
    const accounts = await window.ethereum.request({
      method: 'eth_accounts',
    });

    const chainIdHex = await window.ethereum.request({
      method: 'eth_chainId',
    });
    const chainId = parseInt(chainIdHex, 16);

    return {
      address: accounts[0] || null,
      chainId,
      isConnected: accounts.length > 0,
      isCorrectChain: chainId === DEFAULT_CHAIN_ID,
    };
  } catch {
    return {
      address: null,
      chainId: null,
      isConnected: false,
      isCorrectChain: false,
    };
  }
}

// ============================================
// Contract Read Functions
// ============================================

/**
 * Get USDT balance
 */
export async function getUSDTBalance(address: string, chainId?: number): Promise<bigint> {
  const usdt = await getUSDTContract(chainId);
  if (!usdt) return 0n;

  try {
    const balance = await usdt.balanceOf(address);
    return balance;
  } catch {
    return 0n;
  }
}

/**
 * Get escrow details
 */
export async function getEscrowDetails(escrowId: number, chainId?: number) {
  const escrow = await getEscrowContract(chainId);
  if (!escrow) return null;

  try {
    const data = await escrow.getEscrow(escrowId);
    return {
      id: data.id.toString(),
      buyer: data.buyer,
      seller: data.seller,
      amount: data.amount.toString(),
      platformFee: data.platformFee.toString(),
      createdAt: Number(data.createdAt),
      fundedAt: Number(data.fundedAt),
      expiresAt: Number(data.expiresAt),
      agentId: data.agentId,
      status: Number(data.status),
      metadata: data.metadata,
    };
  } catch {
    return null;
  }
}

/**
 * Get user reputation
 */
export async function getUserReputation(address: string, chainId?: number) {
  const reputation = await getReputationContract(chainId);
  if (!reputation) return null;

  try {
    const data = await reputation.getUserReputation(address);
    return {
      totalRatings: Number(data.totalRatings),
      averageRating: Number(data.averageRating) / 100, // Scale by 100
      trustScore: Number(data.trustScore),
      completedEscrows: Number(data.completedEscrows),
      disputedEscrows: Number(data.disputedEscrows),
      disputesWon: Number(data.disputesWon),
    };
  } catch {
    return null;
  }
}

// ============================================
// Contract Write Functions
// ============================================

/**
 * Approve USDT for escrow contract
 */
export async function approveUSDT(amount: bigint, chainId?: number): Promise<string> {
  const usdt = await getUSDTContract(chainId);
  if (!usdt) throw new Error('USDT contract not available');

  const escrowAddress = getEscrowAddress(chainId || DEFAULT_CHAIN_ID);
  if (!escrowAddress) throw new Error('Escrow address not found');

  const tx = await usdt.approve(escrowAddress, amount);
  const receipt = await tx.wait();
  return receipt.hash;
}

/**
 * Create escrow
 */
export async function createEscrow(
  seller: string,
  amount: bigint,
  duration: number,
  agentId: string = '0x0000000000000000000000000000000000000000000000000000000000000000',
  metadata: string = '',
  chainId?: number
): Promise<{ escrowId: number; txHash: string }> {
  const escrow = await getEscrowContract(chainId);
  if (!escrow) throw new Error('Escrow contract not available');

  const tx = await escrow.createEscrow(seller, amount, duration, agentId, metadata);
  const receipt = await tx.wait();

  // Parse EscrowCreated event to get escrowId
  const event = receipt.logs.find((log: any) => {
    try {
      const parsed = escrow.interface.parseLog(log);
      return parsed?.name === 'EscrowCreated';
    } catch {
      return false;
    }
  });

  const escrowId = event ? escrow.interface.parseLog(event).args[0].toString() : '0';

  return {
    escrowId: parseInt(escrowId),
    txHash: receipt.hash,
  };
}

/**
 * Fund escrow
 */
export async function fundEscrow(escrowId: number, chainId?: number): Promise<string> {
  const escrow = await getEscrowContract(chainId);
  if (!escrow) throw new Error('Escrow contract not available');

  const tx = await escrow.fundEscrow(escrowId);
  const receipt = await tx.wait();
  return receipt.hash;
}

/**
 * Release escrow
 */
export async function releaseEscrow(escrowId: number, chainId?: number): Promise<string> {
  const escrow = await getEscrowContract(chainId);
  if (!escrow) throw new Error('Escrow contract not available');

  const tx = await escrow.releaseEscrow(escrowId);
  const receipt = await tx.wait();
  return receipt.hash;
}

/**
 * Open dispute
 */
export async function openDispute(escrowId: number, reason: string, chainId?: number): Promise<string> {
  const escrow = await getEscrowContract(chainId);
  if (!escrow) throw new Error('Escrow contract not available');

  const tx = await escrow.openDispute(escrowId, reason);
  const receipt = await tx.wait();
  return receipt.hash;
}

// ============================================
// TypeScript Declarations
// ============================================

declare global {
  interface Window {
    ethereum?: any;
  }
}
