/**
 * ZensAI Smart Contract ABIs
 * 
 * These are simplified ABIs containing only the functions
 * needed for frontend interaction.
 */

// ============================================
// ZensAIEscrow ABI
// ============================================

export const ESCROW_ABI = [
  // Read Functions
  "function usdtToken() view returns (address)",
  "function feeRecipient() view returns (address)",
  "function arbitrator() view returns (address)",
  "function totalEscrows() view returns (uint256)",
  "function totalVolume() view returns (uint256)",
  "function PLATFORM_FEE_BPS() view returns (uint256)",
  "function getEscrow(uint256 _escrowId) view returns (tuple(uint256 id, address buyer, address seller, uint256 amount, uint256 platformFee, uint256 createdAt, uint256 fundedAt, uint256 expiresAt, bytes32 agentId, uint8 status, string metadata))",
  "function getUserStats(address _user) view returns (tuple(uint256 totalAsBuyer, uint256 totalAsSeller, uint256 completed, uint256 disputed, uint256 volume))",
  "function getAgentStats(bytes32 _agentId) view returns (tuple(uint256 totalEscrows, uint256 completed, uint256 earnings))",
  "function calculateFee(uint256 _amount) view returns (uint256)",
  "function isExpired(uint256 _escrowId) view returns (bool)",
  
  // Write Functions
  "function createEscrow(address _seller, uint256 _amount, uint256 _duration, bytes32 _agentId, string _metadata) returns (uint256)",
  "function fundEscrow(uint256 _escrowId)",
  "function releaseEscrow(uint256 _escrowId)",
  "function cancelEscrow(uint256 _escrowId)",
  "function openDispute(uint256 _escrowId, string _reason)",
  "function resolveDispute(uint256 _escrowId, address _winner, uint8 _buyerPercent)",
  "function claimExpired(uint256 _escrowId)",
  
  // Events
  "event EscrowCreated(uint256 indexed escrowId, address indexed buyer, address indexed seller, uint256 amount, bytes32 agentId, uint256 expiresAt)",
  "event EscrowFunded(uint256 indexed escrowId, address indexed buyer, uint256 amount)",
  "event EscrowCompleted(uint256 indexed escrowId, address indexed seller, uint256 amount, uint256 fee)",
  "event EscrowCancelled(uint256 indexed escrowId, address indexed by)",
  "event EscrowRefunded(uint256 indexed escrowId, address indexed buyer, uint256 amount)",
  "event DisputeOpened(uint256 indexed escrowId, address indexed initiator, string reason)",
  "event DisputeResolved(uint256 indexed escrowId, address indexed winner, uint256 winnerAmount)",
] as const;

// ============================================
// ZensAIReputation ABI
// ============================================

export const REPUTATION_ABI = [
  // Read Functions
  "function escrowContract() view returns (address)",
  "function totalRatings() view returns (uint256)",
  "function getUserReputation(address _user) view returns (tuple(uint256 totalRatings, uint256 totalScore, uint256 averageRating, uint256 trustScore, uint256 completedEscrows, uint256 disputedEscrows, uint256 disputesWon))",
  "function getAgentReputation(bytes32 _agentId) view returns (tuple(bytes32 agentId, address owner, uint256 totalRatings, uint256 totalScore, uint256 averageRating, uint256 totalEarnings, uint256 completedTasks))",
  "function getRating(uint256 _id) view returns (tuple(uint256 id, address rater, address targetUser, bytes32 targetAgent, uint8 score, string review, uint256 createdAt, uint256 escrowId, bool verified))",
  "function canRateUser(address _rater, address _target) view returns (bool)",
  "function canRateAgent(address _rater, bytes32 _agentId) view returns (bool)",
  
  // Write Functions
  "function rateUser(address _target, uint8 _score, string _review, uint256 _escrowId) returns (uint256)",
  "function rateAgent(bytes32 _agentId, uint8 _score, string _review, uint256 _escrowId) returns (uint256)",
  "function registerAgent(bytes32 _agentId, address _owner)",
  
  // Events
  "event UserRated(uint256 indexed ratingId, address indexed rater, address indexed target, uint8 score, uint256 escrowId)",
  "event AgentRated(uint256 indexed ratingId, address indexed rater, bytes32 indexed agentId, uint8 score, uint256 escrowId)",
  "event ReputationUpdated(address indexed user, uint256 newAverage, uint256 trustScore)",
  "event AgentReputationUpdated(bytes32 indexed agentId, uint256 newAverage)",
] as const;

// ============================================
// ERC20 ABI (for USDT)
// ============================================

export const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function transferFrom(address from, address to, uint256 amount) returns (bool)",
  
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
] as const;

// ============================================
// Type Exports
// ============================================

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
  status: number; // 0=CREATED, 1=FUNDED, 2=COMPLETED, 3=CANCELLED, 4=REFUNDED, 5=DISPUTED, 6=RESOLVED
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

export interface UserReputation {
  totalRatings: bigint;
  totalScore: bigint;
  averageRating: bigint;
  trustScore: bigint;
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

// Status enum mapping
export const ESCROW_STATUS = {
  CREATED: 0,
  FUNDED: 1,
  COMPLETED: 2,
  CANCELLED: 3,
  REFUNDED: 4,
  DISPUTED: 5,
  RESOLVED: 6,
} as const;

export const ESCROW_STATUS_LABELS: Record<number, string> = {
  0: "Created",
  1: "Funded",
  2: "Completed",
  3: "Cancelled",
  4: "Refunded",
  5: "Disputed",
  6: "Resolved",
};
