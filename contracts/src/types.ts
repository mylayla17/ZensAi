/**
 * ZensAI Contract Types for Frontend Integration
 * Generated for Tether Hackathon WDK Edition 1
 */

// ============================================
// Escrow Contract Types
// ============================================

export enum EscrowStatus {
  CREATED = 0,
  FUNDED = 1,
  COMPLETED = 2,
  CANCELLED = 3,
  REFUNDED = 4,
  DISPUTED = 5,
  RESOLVED = 6,
}

export interface EscrowData {
  id: bigint;
  buyer: string;
  seller: string;
  amount: bigint;
  platformFee: bigint;
  createdAt: bigint;
  fundedAt: bigint;
  expiresAt: bigint;
  agentId: string;
  status: EscrowStatus;
  metadata: string;
}

export interface UserStats {
  totalAsBuyer: bigint;
  totalAsSeller: bigint;
  completed: bigint;
  disputed: bigint;
  volume: bigint;
}

export interface AgentStats {
  totalEscrows: bigint;
  completed: bigint;
  earnings: bigint;
}

// ============================================
// Reputation Contract Types
// ============================================

export interface UserReputation {
  totalRatings: bigint;
  totalScore: bigint;
  averageRating: bigint;  // Scaled by 100
  trustScore: bigint;     // 0-1000
  completedEscrows: bigint;
  disputedEscrows: bigint;
  disputesWon: bigint;
}

export interface AgentReputation {
  agentId: string;
  owner: string;
  totalRatings: bigint;
  totalScore: bigint;
  averageRating: bigint;
  totalEarnings: bigint;
  completedTasks: bigint;
}

export interface Rating {
  id: bigint;
  rater: string;
  targetUser: string;
  targetAgent: string;
  score: number;
  review: string;
  createdAt: bigint;
  escrowId: bigint;
  verified: boolean;
}

// ============================================
// Contract Configuration
// ============================================

export interface ContractAddresses {
  escrow: string;
  reputation: string;
  usdt: string;
}

export const CHAIN_CONFIG: Record<number, ContractAddresses> = {
  // Polygon Amoy Testnet
  80002: {
    escrow: '', // Fill after deployment
    reputation: '', // Fill after deployment
    usdt: '0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6',
  },
  // Arbitrum Sepolia Testnet
  421614: {
    escrow: '', // Fill after deployment
    reputation: '', // Fill after deployment
    usdt: '0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4',
  },
  // Ethereum Sepolia
  11155111: {
    escrow: '', // Fill after deployment
    reputation: '', // Fill after deployment
    usdt: '0x7169D38820dfd117C3FA1f22a697dBA58d90BA06',
  },
};

// ============================================
// Helper Functions
// ============================================

export function formatEscrowStatus(status: EscrowStatus): string {
  const statusMap: Record<EscrowStatus, string> = {
    [EscrowStatus.CREATED]: 'Created',
    [EscrowStatus.FUNDED]: 'Funded',
    [EscrowStatus.COMPLETED]: 'Completed',
    [EscrowStatus.CANCELLED]: 'Cancelled',
    [EscrowStatus.REFUNDED]: 'Refunded',
    [EscrowStatus.DISPUTED]: 'Disputed',
    [EscrowStatus.RESOLVED]: 'Resolved',
  };
  return statusMap[status] || 'Unknown';
}

export function formatUSDT(amount: bigint): string {
  return (Number(amount) / 1_000_000).toFixed(2);
}

export function parseUSDT(amount: string): bigint {
  return BigInt(Math.floor(parseFloat(amount) * 1_000_000));
}

export function formatRating(rating: bigint): string {
  return (Number(rating) / 100).toFixed(1);
}

export function calculateTrustLevel(trustScore: bigint): string {
  const score = Number(trustScore);
  if (score >= 800) return 'Excellent';
  if (score >= 600) return 'Good';
  if (score >= 400) return 'Average';
  if (score >= 200) return 'Below Average';
  return 'New';
}
