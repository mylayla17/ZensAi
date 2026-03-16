/**
 * Hybrid Escrow Service
 * 
 * Combines database operations with blockchain interactions
 * for a seamless hybrid approach.
 */

import { prisma } from '@/lib/db';
import { ethers } from 'ethers';
import { ESCROW_ABI } from '@/lib/contracts/abis';
import { getEscrowAddress, getUSDTAddress, DEFAULT_CHAIN_ID, CHAIN_IDS } from '@/lib/contracts/addresses';

// ============================================
// Types
// ============================================

interface CreateEscrowInput {
  buyerId: string;
  sellerId: string;
  amount: number; // USDT amount
  chain: string;
  agentId?: string;
  duration?: number; // days
  metadata?: string;
}

interface EscrowWithBlockchain {
  id: string;
  buyer: { id: string; name?: string; walletAddress?: string };
  seller: { id: string; name?: string; walletAddress?: string };
  amount: number;
  chain: string;
  status: string;
  agentId?: string;
  escrowAddress?: string;
  txHashDeposit?: string;
  txHashRelease?: string;
  blockchainId?: number; // On-chain escrow ID
  expiresAt: Date;
  createdAt: Date;
}

// ============================================
// Configuration
// ============================================

const CHAIN_CONFIG: Record<string, { chainId: number; rpcUrl: string; usdtAddress: string }> = {
  polygon: {
    chainId: CHAIN_IDS.POLYGON_AMOY,
    rpcUrl: process.env.POLYGON_RPC || 'https://rpc-amoy.polygon.technology',
    usdtAddress: '0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6',
  },
  arbitrum: {
    chainId: CHAIN_IDS.ARBITRUM_SEPOLIA,
    rpcUrl: process.env.ARBITRUM_RPC || 'https://sepolia-rollup.arbitrum.io/rpc',
    usdtAddress: '0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4',
  },
};

// ============================================
// Provider Management
// ============================================

function getProvider(chain: string): ethers.JsonRpcProvider | null {
  const config = CHAIN_CONFIG[chain.toLowerCase()];
  if (!config) return null;
  return new ethers.JsonRpcProvider(config.rpcUrl);
}

function getEscrowContract(chain: string): ethers.Contract | null {
  const provider = getProvider(chain);
  if (!provider) return null;

  const config = CHAIN_CONFIG[chain.toLowerCase()];
  const escrowAddress = getEscrowAddress(config.chainId);
  
  if (!escrowAddress || escrowAddress === '0x0000000000000000000000000000000000000000') {
    return null;
  }

  return new ethers.Contract(escrowAddress, ESCROW_ABI, provider);
}

// ============================================
// Database + Blockchain Hybrid Functions
// ============================================

/**
 * Create escrow in both database and prepare for blockchain
 */
export async function createHybridEscrow(input: CreateEscrowInput): Promise<{
  success: boolean;
  escrow?: EscrowWithBlockchain;
  blockchainTx?: string;
  error?: string;
}> {
  try {
    // 1. Validate users
    const [buyer, seller] = await Promise.all([
      prisma.user.findUnique({ where: { id: input.buyerId } }),
      prisma.user.findUnique({ where: { id: input.sellerId } }),
    ]);

    if (!buyer || !seller) {
      return { success: false, error: 'Buyer or seller not found' };
    }

    if (!buyer.walletAddress || !seller.walletAddress) {
      return { success: false, error: 'Both users need wallet addresses' };
    }

    // 2. Calculate amounts
    const amountInSmallestUnit = BigInt(Math.floor(input.amount * 1e6)); // USDT has 6 decimals
    const platformFee = (amountInSmallestUnit * 100n) / 10000n; // 1%
    const duration = (input.duration || 7) * 24 * 60 * 60; // Convert days to seconds

    // 3. Create in database first
    const escrow = await prisma.escrow.create({
      data: {
        buyerId: input.buyerId,
        sellerId: input.sellerId,
        amount: input.amount,
        chain: input.chain as any,
        tokenSymbol: 'USDT',
        status: 'CREATED',
        agentId: input.agentId,
        expiresAt: new Date(Date.now() + duration * 1000),
        metadata: input.metadata,
      },
      include: {
        buyer: { select: { id: true, name: true, walletAddress: true } },
        seller: { select: { id: true, name: true, walletAddress: true } },
      },
    });

    // 4. Prepare blockchain transaction data
    // Note: Actual blockchain transaction happens from frontend
    const blockchainData = {
      seller: seller.walletAddress,
      amount: amountInSmallestUnit.toString(),
      duration: duration,
      agentId: input.agentId ? `0x${input.agentId.padStart(64, '0')}` : ethers.ZeroHash,
      metadata: input.metadata || '',
    };

    return {
      success: true,
      escrow: {
        id: escrow.id,
        buyer: escrow.buyer,
        seller: escrow.seller,
        amount: escrow.amount,
        chain: escrow.chain,
        status: escrow.status,
        agentId: escrow.agentId || undefined,
        expiresAt: escrow.expiresAt,
        createdAt: escrow.createdAt,
      },
      blockchainTx: JSON.stringify(blockchainData),
    };
  } catch (error: any) {
    console.error('Create escrow error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Update escrow after blockchain funding
 */
export async function confirmEscrowFunded(
  escrowId: string,
  txHash: string,
  blockchainEscrowId?: number
): Promise<{ success: boolean; error?: string }> {
  try {
    await prisma.escrow.update({
      where: { id: escrowId },
      data: {
        status: 'FUNDED',
        txHashDeposit: txHash,
        blockchainId: blockchainEscrowId,
      },
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Release escrow - update both database and blockchain
 */
export async function releaseHybridEscrow(
  escrowId: string,
  userId: string
): Promise<{ success: boolean; txHash?: string; error?: string }> {
  try {
    // 1. Get escrow from database
    const escrow = await prisma.escrow.findUnique({
      where: { id: escrowId },
      include: {
        buyer: { select: { id: true, walletAddress: true } },
        seller: { select: { id: true, walletAddress: true } },
      },
    });

    if (!escrow) {
      return { success: false, error: 'Escrow not found' };
    }

    if (escrow.buyerId !== userId) {
      return { success: false, error: 'Only buyer can release escrow' };
    }

    if (escrow.status !== 'FUNDED') {
      return { success: false, error: 'Escrow must be funded first' };
    }

    // 2. Update database status
    await prisma.escrow.update({
      where: { id: escrowId },
      data: { status: 'RELEASED' },
    });

    // 3. Update user stats
    await Promise.all([
      prisma.reputation.upsert({
        where: { userId: escrow.buyerId },
        create: { userId: escrow.buyerId, totalTransactions: 1, successfulTransactions: 1 },
        update: { totalTransactions: { increment: 1 }, successfulTransactions: { increment: 1 } },
      }),
      prisma.reputation.upsert({
        where: { userId: escrow.sellerId },
        create: { userId: escrow.sellerId, totalTransactions: 1, successfulTransactions: 1 },
        update: { totalTransactions: { increment: 1 }, successfulTransactions: { increment: 1 } },
      }),
    ]);

    // 4. Return blockchain release data for frontend
    return {
      success: true,
      txHash: escrow.txHashDeposit, // Return deposit tx for reference
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Sync escrow status from blockchain
 */
export async function syncEscrowFromBlockchain(
  escrowId: string,
  chain: string
): Promise<{ success: boolean; status?: string; error?: string }> {
  try {
    const escrow = await prisma.escrow.findUnique({
      where: { id: escrowId },
    });

    if (!escrow || !escrow.blockchainId) {
      return { success: false, error: 'Escrow not found or not on blockchain' };
    }

    // Get blockchain status
    const contract = getEscrowContract(chain);
    if (!contract) {
      return { success: false, error: 'Contract not available' };
    }

    const blockchainData = await contract.getEscrow(escrow.blockchainId);
    const blockchainStatus = Number(blockchainData.status);

    // Map blockchain status to database status
    const statusMap: Record<number, string> = {
      0: 'CREATED',
      1: 'FUNDED',
      2: 'RELEASED',
      3: 'CANCELLED',
      4: 'REFUNDED',
      5: 'DISPUTED',
      6: 'RESOLVED',
    };

    const newStatus = statusMap[blockchainStatus] || escrow.status;

    // Update database if status changed
    if (newStatus !== escrow.status) {
      await prisma.escrow.update({
        where: { id: escrowId },
        data: { status: newStatus as any },
      });
    }

    return { success: true, status: newStatus };
  } catch (error: any) {
    console.error('Sync error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get escrow statistics (hybrid)
 */
export async function getHybridStats(userId?: string): Promise<{
  totalEscrows: number;
  totalVolume: number;
  completedEscrows: number;
  activeEscrows: number;
  disputedEscrows: number;
}> {
  const where = userId
    ? { OR: [{ buyerId: userId }, { sellerId: userId }] }
    : {};

  const [total, completed, active, disputed, volumeResult] = await Promise.all([
    prisma.escrow.count({ where }),
    prisma.escrow.count({ where: { ...where, status: 'RELEASED' } }),
    prisma.escrow.count({ where: { ...where, status: { in: ['CREATED', 'FUNDED'] } } }),
    prisma.escrow.count({ where: { ...where, status: 'DISPUTED' } }),
    prisma.escrow.aggregate({
      where: { ...where, status: 'RELEASED' },
      _sum: { amount: true },
    }),
  ]);

  return {
    totalEscrows: total,
    totalVolume: volumeResult._sum.amount || 0,
    completedEscrows: completed,
    activeEscrows: active,
    disputedEscrows: disputed,
  };
}

/**
 * Get blockchain escrow events for an escrow
 */
export async function getBlockchainEvents(
  escrowId: string,
  chain: string
): Promise<any[]> {
  const escrow = await prisma.escrow.findUnique({
    where: { id: escrowId },
  });

  if (!escrow?.blockchainId) {
    return [];
  }

  const contract = getEscrowContract(chain);
  if (!contract) return [];

  try {
    // Query events for this escrow
    const filter = contract.filters.EscrowCreated(escrow.blockchainId);
    const events = await contract.queryFilter(filter);
    return events.map(e => ({
      event: e.eventName,
      data: e.args,
      blockNumber: e.blockNumber,
    }));
  } catch {
    return [];
  }
}
