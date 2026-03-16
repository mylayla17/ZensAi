// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ZensAI Interface Definitions
 * @notice Interfaces for all ZensAI smart contracts
 * @author ZensAI Team
 */

// ============================================
// Escrow Interface
// ============================================

interface IEscrow {
    enum EscrowStatus {
        CREATED,
        FUNDED,
        COMPLETED,
        CANCELLED,
        REFUNDED,
        DISPUTED,
        RESOLVED
    }

    struct EscrowData {
        uint256 id;
        address buyer;
        address seller;
        uint256 amount;
        uint256 platformFee;
        uint256 createdAt;
        uint256 fundedAt;
        uint256 expiresAt;
        bytes32 agentId;
        EscrowStatus status;
        bool disputed;
        string metadata;
    }

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed buyer,
        address indexed seller,
        uint256 amount,
        bytes32 agentId,
        uint256 expiresAt
    );

    event EscrowFunded(uint256 indexed escrowId, address indexed buyer, uint256 amount);
    event EscrowCompleted(uint256 indexed escrowId, address indexed seller, uint256 amount, uint256 platformFee);
    event EscrowCancelled(uint256 indexed escrowId, address indexed buyer);
    event EscrowRefunded(uint256 indexed escrowId, address indexed buyer, uint256 amount);
    event DisputeOpened(uint256 indexed escrowId, address indexed initiator, string reason);
    event DisputeResolved(uint256 indexed escrowId, address indexed winner, uint256 buyerAmount, uint256 sellerAmount);

    function createEscrow(
        address _seller,
        uint256 _amount,
        uint256 _duration,
        bytes32 _agentId,
        string calldata _metadata
    ) external returns (uint256);

    function fundEscrow(uint256 _escrowId) external;
    function releaseEscrow(uint256 _escrowId) external;
    function cancelEscrow(uint256 _escrowId) external;
    function openDispute(uint256 _escrowId, string calldata _reason) external;
    function resolveDispute(uint256 _escrowId, address _winner, uint256 _buyerAmount, uint256 _sellerAmount) external;
    function getEscrow(uint256 _escrowId) external view returns (EscrowData memory);
}

// ============================================
// Reputation Interface
// ============================================

interface IReputation {
    struct UserReputation {
        uint256 totalRatings;
        uint256 totalScore;
        uint256 averageRating;
        uint256 totalTransactions;
        uint256 completedTransactions;
        uint256 disputedTransactions;
        uint256 disputesWon;
        uint256 trustScore;
        bool isVerified;
    }

    struct AgentReputation {
        bytes32 agentId;
        uint256 totalRatings;
        uint256 totalScore;
        uint256 averageRating;
        uint256 totalEarnings;
        uint256 totalJobs;
        uint256 completedJobs;
        uint256 trustScore;
        address owner;
        bool isActive;
    }

    struct Rating {
        uint256 id;
        address rater;
        address rated;
        bytes32 agentId;
        uint256 score;
        string review;
        uint256 timestamp;
        uint256 escrowId;
    }

    event RatingSubmitted(
        uint256 indexed ratingId,
        address indexed rater,
        address indexed rated,
        bytes32 agentId,
        uint256 score
    );

    event UserReputationUpdated(address indexed user, uint256 newAverage);
    event AgentReputationUpdated(bytes32 indexed agentId, uint256 newAverage);
    event UserVerified(address indexed user);
    event AgentRegistered(bytes32 indexed agentId, address indexed owner);

    function submitRating(
        address _rated,
        bytes32 _agentId,
        uint256 _score,
        string calldata _review,
        uint256 _escrowId
    ) external returns (uint256);

    function getUserReputation(address _user) external view returns (UserReputation memory);
    function getAgentReputation(bytes32 _agentId) external view returns (AgentReputation memory);
    function getRating(uint256 _ratingId) external view returns (Rating memory);
    function calculateTrustScore(address _user) external view returns (uint256);
}

// ============================================
// Multi-Sig Wallet Interface
// ============================================

interface IAgentMultiSig {
    struct Transaction {
        uint256 id;
        address to;
        uint256 value;
        bytes data;
        bool executed;
        uint256 confirmations;
        uint256 required;
        address proposer;
        uint256 timestamp;
        string description;
    }

    struct WalletConfig {
        address[] owners;
        uint256 required;
        uint256 dailyLimit;
        uint256 spentToday;
        uint256 lastResetDay;
    }

    event WalletCreated(address indexed wallet, address[] owners, uint256 required);
    event TransactionProposed(uint256 indexed txId, address indexed proposer, address to, uint256 value);
    event TransactionConfirmed(uint256 indexed txId, address indexed confirmer);
    event TransactionExecuted(uint256 indexed txId, address indexed executor, bool success);
    event TransactionCancelled(uint256 indexed txId);
    event OwnerAdded(address indexed wallet, address indexed owner);
    event OwnerRemoved(address indexed wallet, address indexed owner);
    event RequiredChanged(address indexed wallet, uint256 newRequired);

    function createWallet(
        address[] calldata _owners,
        uint256 _required,
        uint256 _dailyLimit
    ) external returns (address walletAddress);

    function proposeTransaction(
        address _wallet,
        address _to,
        uint256 _value,
        bytes calldata _data,
        string calldata _description
    ) external returns (uint256 txId);

    function confirmTransaction(address _wallet, uint256 _txId) external;
    function executeTransaction(address _wallet, uint256 _txId) external;
    function cancelTransaction(address _wallet, uint256 _txId) external;

    function getTransaction(address _wallet, uint256 _txId) external view returns (Transaction memory);
    function getWalletConfig(address _wallet) external view returns (WalletConfig memory);
    function isConfirmed(address _wallet, uint256 _txId, address _owner) external view returns (bool);
}

// ============================================
// P2P Messaging Interface (Off-chain hash storage)
// ============================================

interface IP2PMessaging {
    struct MessageRecord {
        bytes32 messageId;
        address sender;
        address recipient;
        bytes32 channelId;
        bytes32 contentHash;
        uint256 timestamp;
        uint8 messageType;
        bool encrypted;
    }

    struct Channel {
        bytes32 channelId;
        address creator;
        address[] members;
        uint8 channelType; // 0 = public, 1 = private, 2 = direct
        uint256 createdAt;
        uint256 messageCount;
    }

    event MessageStored(
        bytes32 indexed messageId,
        address indexed sender,
        bytes32 indexed channelId,
        bytes32 contentHash
    );

    event ChannelCreated(bytes32 indexed channelId, address indexed creator, uint8 channelType);
    event MemberAdded(bytes32 indexed channelId, address indexed member);
    event MemberRemoved(bytes32 indexed channelId, address indexed member);

    function storeMessage(
        bytes32 _channelId,
        address _recipient,
        bytes32 _contentHash,
        uint8 _messageType,
        bool _encrypted
    ) external returns (bytes32 messageId);

    function createChannel(
        bytes32 _channelId,
        uint8 _channelType,
        address[] calldata _initialMembers
    ) external;

    function addMember(bytes32 _channelId, address _member) external;
    function removeMember(bytes32 _channelId, address _member) external;

    function getMessage(bytes32 _messageId) external view returns (MessageRecord memory);
    function getChannel(bytes32 _channelId) external view returns (Channel memory);
    function isMember(bytes32 _channelId, address _user) external view returns (bool);
}
