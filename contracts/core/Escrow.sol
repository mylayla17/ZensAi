// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title ZensAI Escrow Contract
 * @author ZensAI Team
 * @notice Decentralized escrow system for AI agent marketplace transactions
 * @dev This contract handles secure escrow for USDT payments between buyers and sellers
 * 
 * Features:
 * - Multi-chain USDT support (configured per deployment)
 * - Time-locked escrow with auto-expiry
 * - Dispute resolution mechanism
 * - Platform fee collection
 * - Reputation tracking integration
 */
contract Escrow is ReentrancyGuard, Ownable, Pausable {
    using SafeERC20 for IERC20;

    // ============================================
    // Constants
    // ============================================

    uint256 public constant MIN_ESCROW_DURATION = 1 hours;
    uint256 public constant MAX_ESCROW_DURATION = 30 days;
    uint256 public constant PLATFORM_FEE_BPS = 250; // 2.5%
    uint256 public constant MAX_PLATFORM_FEE_BPS = 1000; // 10%
    uint256 public constant BPS_DENOMINATOR = 10000;

    // ============================================
    // State Variables
    // ============================================

    /// @notice USDT token contract address
    IERC20 public immutable usdtToken;

    /// @notice Platform fee recipient
    address public feeRecipient;

    /// @notice Current platform fee in basis points
    uint256 public platformFeeBps;

    /// @notice Arbitrator address for dispute resolution
    address public arbitrator;

    /// @notice Total escrows created
    uint256 public totalEscrows;

    /// @notice Total volume in USDT
    uint256 public totalVolume;

    /// @notice Escrow ID => Escrow data
    mapping(uint256 => EscrowData) public escrows;

    /// @notice User address => User stats
    mapping(address => UserStats) public userStats;

    /// @notice Agent ID => Agent stats
    mapping(bytes32 => AgentStats) public agentStats;

    // ============================================
    // Enums
    // ============================================

    enum EscrowStatus {
        CREATED,    // 0: Escrow created, waiting for funding
        FUNDED,     // 1: Escrow funded, service in progress
        COMPLETED,  // 2: Service completed, funds released
        CANCELLED,  // 3: Escrow cancelled before funding
        REFUNDED,   // 4: Funds refunded to buyer
        DISPUTED,   // 5: Dispute opened
        RESOLVED    // 6: Dispute resolved
    }

    // ============================================
    // Structs
    // ============================================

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
        string metadata; // IPFS hash or JSON data
    }

    struct UserStats {
        uint256 totalEscrowsAsBuyer;
        uint256 totalEscrowsAsSeller;
        uint256 completedEscrows;
        uint256 disputedEscrows;
        uint256 disputesWon;
        uint256 totalVolume;
    }

    struct AgentStats {
        uint256 totalEscrows;
        uint256 completedEscrows;
        uint256 totalEarnings;
        uint256 averageRating;
    }

    // ============================================
    // Events
    // ============================================

    event EscrowCreated(
        uint256 indexed id,
        address indexed buyer,
        address indexed seller,
        uint256 amount,
        bytes32 agentId,
        uint256 expiresAt
    );

    event EscrowFunded(
        uint256 indexed id,
        address indexed buyer,
        uint256 amount
    );

    event EscrowCompleted(
        uint256 indexed id,
        address indexed seller,
        uint256 amount,
        uint256 platformFee
    );

    event EscrowCancelled(
        uint256 indexed id,
        address indexed buyer
    );

    event EscrowRefunded(
        uint256 indexed id,
        address indexed buyer,
        uint256 amount
    );

    event DisputeOpened(
        uint256 indexed id,
        address indexed initiator,
        string reason
    );

    event DisputeResolved(
        uint256 indexed id,
        address indexed winner,
        uint256 buyerAmount,
        uint256 sellerAmount
    );

    event PlatformFeeUpdated(uint256 oldFee, uint256 newFee);
    event FeeRecipientUpdated(address oldRecipient, address newRecipient);
    event ArbitratorUpdated(address oldArbitrator, address newArbitrator);

    // ============================================
    // Errors
    // ============================================

    error EscrowNotFound(uint256 id);
    error EscrowAlreadyFunded(uint256 id);
    error EscrowNotFunded(uint256 id);
    error EscrowExpired(uint256 id);
    error EscrowNotExpired(uint256 id);
    error InvalidAmount();
    error InvalidDuration();
    error NotBuyer();
    error NotSeller();
    error NotArbitrator();
    error TransferFailed();
    error InsufficientBalance();
    error InvalidAddress();

    // ============================================
    // Modifiers
    // ============================================

    modifier onlyBuyer(uint256 _escrowId) {
        if (escrows[_escrowId].buyer != msg.sender) revert NotBuyer();
        _;
    }

    modifier onlySeller(uint256 _escrowId) {
        if (escrows[_escrowId].seller != msg.sender) revert NotSeller();
        _;
    }

    modifier onlyArbitrator() {
        if (msg.sender != arbitrator) revert NotArbitrator();
        _;
    }

    modifier escrowExists(uint256 _escrowId) {
        if (escrows[_escrowId].id == 0) revert EscrowNotFound(_escrowId);
        _;
    }

    modifier notExpired(uint256 _escrowId) {
        if (block.timestamp > escrows[_escrowId].expiresAt) revert EscrowExpired(_escrowId);
        _;
    }

    // ============================================
    // Constructor
    // ============================================

    constructor(
        address _usdtToken,
        address _feeRecipient,
        address _arbitrator,
        uint256 _platformFeeBps
    ) Ownable(msg.sender) {
        if (_usdtToken == address(0)) revert InvalidAddress();
        if (_feeRecipient == address(0)) revert InvalidAddress();
        if (_arbitrator == address(0)) revert InvalidAddress();
        if (_platformFeeBps > MAX_PLATFORM_FEE_BPS) revert InvalidAmount();

        usdtToken = IERC20(_usdtToken);
        feeRecipient = _feeRecipient;
        arbitrator = _arbitrator;
        platformFeeBps = _platformFeeBps;
    }

    // ============================================
    // External Functions
    // ============================================

    /**
     * @notice Create a new escrow
     * @param _seller Seller address
     * @param _amount Amount in USDT (smallest unit)
     * @param _duration Duration in seconds
     * @param _agentId Optional agent ID (bytes32)
     * @param _metadata Optional metadata (IPFS hash or JSON)
     * @return escrowId The ID of the created escrow
     */
    function createEscrow(
        address _seller,
        uint256 _amount,
        uint256 _duration,
        bytes32 _agentId,
        string calldata _metadata
    ) external whenNotPaused returns (uint256) {
        if (_seller == address(0)) revert InvalidAddress();
        if (_amount == 0) revert InvalidAmount();
        if (_duration < MIN_ESCROW_DURATION || _duration > MAX_ESCROW_DURATION) {
            revert InvalidDuration();
        }

        totalEscrows++;
        uint256 escrowId = totalEscrows;

        uint256 platformFee = (_amount * platformFeeBps) / BPS_DENOMINATOR;

        escrows[escrowId] = EscrowData({
            id: escrowId,
            buyer: msg.sender,
            seller: _seller,
            amount: _amount,
            platformFee: platformFee,
            createdAt: block.timestamp,
            fundedAt: 0,
            expiresAt: block.timestamp + _duration,
            agentId: _agentId,
            status: EscrowStatus.CREATED,
            disputed: false,
            metadata: _metadata
        });

        // Update user stats
        userStats[msg.sender].totalEscrowsAsBuyer++;
        if (_agentId != bytes32(0)) {
            agentStats[_agentId].totalEscrows++;
        }

        emit EscrowCreated(
            escrowId,
            msg.sender,
            _seller,
            _amount,
            _agentId,
            block.timestamp + _duration
        );

        return escrowId;
    }

    /**
     * @notice Fund an escrow with USDT
     * @param _escrowId The escrow ID to fund
     */
    function fundEscrow(uint256 _escrowId)
        external
        nonReentrant
        whenNotPaused
        escrowExists(_escrowId)
        onlyBuyer(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.CREATED) {
            revert EscrowAlreadyFunded(_escrowId);
        }
        if (block.timestamp > escrow.expiresAt) {
            revert EscrowExpired(_escrowId);
        }

        // Transfer USDT from buyer to contract
        bool success = usdtToken.transferFrom(msg.sender, address(this), escrow.amount);
        if (!success) revert TransferFailed();

        escrow.status = EscrowStatus.FUNDED;
        escrow.fundedAt = block.timestamp;

        totalVolume += escrow.amount;
        userStats[msg.sender].totalVolume += escrow.amount;

        emit EscrowFunded(_escrowId, msg.sender, escrow.amount);
    }

    /**
     * @notice Release escrow funds to seller (buyer confirms completion)
     * @param _escrowId The escrow ID to release
     */
    function releaseEscrow(uint256 _escrowId)
        external
        nonReentrant
        whenNotPaused
        escrowExists(_escrowId)
        onlyBuyer(_escrowId)
        notExpired(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.FUNDED) {
            revert EscrowNotFunded(_escrowId);
        }

        escrow.status = EscrowStatus.COMPLETED;

        // Transfer funds to seller minus platform fee
        uint256 sellerAmount = escrow.amount - escrow.platformFee;
        bool success = usdtToken.transfer(escrow.seller, sellerAmount);
        if (!success) revert TransferFailed();

        // Transfer platform fee
        if (escrow.platformFee > 0) {
            success = usdtToken.transfer(feeRecipient, escrow.platformFee);
            if (!success) revert TransferFailed();
        }

        // Update stats
        userStats[escrow.buyer].completedEscrows++;
        userStats[escrow.seller].completedEscrows++;
        
        if (escrow.agentId != bytes32(0)) {
            agentStats[escrow.agentId].completedEscrows++;
            agentStats[escrow.agentId].totalEarnings += sellerAmount;
        }

        emit EscrowCompleted(_escrowId, escrow.seller, sellerAmount, escrow.platformFee);
    }

    /**
     * @notice Cancel an escrow (before funding or by seller)
     * @param _escrowId The escrow ID to cancel
     */
    function cancelEscrow(uint256 _escrowId)
        external
        nonReentrant
        whenNotPaused
        escrowExists(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        bool isBuyer = escrow.buyer == msg.sender;
        bool isSeller = escrow.seller == msg.sender;

        if (!isBuyer && !isSeller) {
            if (msg.sender != owner()) revert NotBuyer();
        }

        if (escrow.status == EscrowStatus.CREATED) {
            // No funds transferred yet
            escrow.status = EscrowStatus.CANCELLED;
            emit EscrowCancelled(_escrowId, escrow.buyer);
        } else if (escrow.status == EscrowStatus.FUNDED) {
            // Refund to buyer
            escrow.status = EscrowStatus.REFUNDED;
            bool success = usdtToken.transfer(escrow.buyer, escrow.amount);
            if (!success) revert TransferFailed();
            emit EscrowRefunded(_escrowId, escrow.buyer, escrow.amount);
        } else {
            revert("Cannot cancel in current state");
        }
    }

    /**
     * @notice Open a dispute
     * @param _escrowId The escrow ID
     * @param _reason Reason for the dispute
     */
    function openDispute(
        uint256 _escrowId,
        string calldata _reason
    ) external escrowExists(_escrowId) {
        EscrowData storage escrow = escrows[_escrowId];

        if (msg.sender != escrow.buyer && msg.sender != escrow.seller) {
            revert NotBuyer();
        }
        if (escrow.status != EscrowStatus.FUNDED) {
            revert EscrowNotFunded(_escrowId);
        }

        escrow.status = EscrowStatus.DISPUTED;
        escrow.disputed = true;

        userStats[escrow.buyer].disputedEscrows++;
        userStats[escrow.seller].disputedEscrows++;

        emit DisputeOpened(_escrowId, msg.sender, _reason);
    }

    /**
     * @notice Resolve a dispute (arbitrator only)
     * @param _escrowId The escrow ID
     * @param _buyerAmount Amount to refund to buyer
     * @param _sellerAmount Amount to release to seller
     */
    function resolveDispute(
        uint256 _escrowId,
        uint256 _buyerAmount,
        uint256 _sellerAmount
    ) external nonReentrant onlyArbitrator escrowExists(_escrowId) {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.DISPUTED) {
            revert("Escrow not disputed");
        }
        if (_buyerAmount + _sellerAmount != escrow.amount) {
            revert InvalidAmount();
        }

        escrow.status = EscrowStatus.RESOLVED;

        // Transfer to buyer
        if (_buyerAmount > 0) {
            bool success = usdtToken.transfer(escrow.buyer, _buyerAmount);
            if (!success) revert TransferFailed();
        }

        // Transfer to seller
        if (_sellerAmount > 0) {
            bool success = usdtToken.transfer(escrow.seller, _sellerAmount);
            if (!success) revert TransferFailed();
        }

        // Update dispute stats for winner
        if (_buyerAmount > _sellerAmount) {
            userStats[escrow.buyer].disputesWon++;
        } else if (_sellerAmount > _buyerAmount) {
            userStats[escrow.seller].disputesWon++;
        }

        emit DisputeResolved(_escrowId, _buyerAmount > _sellerAmount ? escrow.buyer : escrow.seller, _buyerAmount, _sellerAmount);
    }

    /**
     * @notice Claim refund for expired escrow
     * @param _escrowId The escrow ID
     */
    function claimExpired(uint256 _escrowId)
        external
        nonReentrant
        escrowExists(_escrowId)
    {
        Escrow storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.FUNDED) {
            revert EscrowNotFunded(_escrowId);
        }
        if (block.timestamp <= escrow.expiresAt) {
            revert EscrowNotExpired(_escrowId);
        }

        escrow.status = EscrowStatus.REFUNDED;
        bool success = usdtToken.transfer(escrow.buyer, escrow.amount);
        if (!success) revert TransferFailed();

        emit EscrowRefunded(_escrowId, escrow.buyer, escrow.amount);
    }

    // ============================================
    // View Functions
    // ============================================

    /**
     * @notice Get escrow details
     */
    function getEscrow(uint256 _escrowId) external view returns (EscrowData memory) {
        return escrows[_escrowId];
    }

    /**
     * @notice Get user statistics
     */
    function getUserStats(address _user) external view returns (UserStats memory) {
        return userStats[_user];
    }

    /**
     * @notice Get agent statistics
     */
    function getAgentStats(bytes32 _agentId) external view returns (AgentStats memory) {
        return agentStats[_agentId];
    }

    /**
     * @notice Calculate platform fee for an amount
     */
    function calculatePlatformFee(uint256 _amount) external view returns (uint256) {
        return (_amount * platformFeeBps) / BPS_DENOMINATOR;
    }

    /**
     * @notice Check if escrow is expired
     */
    function isExpired(uint256 _escrowId) external view returns (bool) {
        return block.timestamp > escrows[_escrowId].expiresAt;
    }

    // ============================================
    // Admin Functions
    // ============================================

    /**
     * @notice Update platform fee
     */
    function setPlatformFee(uint256 _newFeeBps) external onlyOwner {
        if (_newFeeBps > MAX_PLATFORM_FEE_BPS) revert InvalidAmount();
        uint256 oldFee = platformFeeBps;
        platformFeeBps = _newFeeBps;
        emit PlatformFeeUpdated(oldFee, _newFeeBps);
    }

    /**
     * @notice Update fee recipient
     */
    function setFeeRecipient(address _newRecipient) external onlyOwner {
        if (_newRecipient == address(0)) revert InvalidAddress();
        address oldRecipient = feeRecipient;
        feeRecipient = _newRecipient;
        emit FeeRecipientUpdated(oldRecipient, _newRecipient);
    }

    /**
     * @notice Update arbitrator
     */
    function setArbitrator(address _newArbitrator) external onlyOwner {
        if (_newArbitrator == address(0)) revert InvalidAddress();
        address oldArbitrator = arbitrator;
        arbitrator = _newArbitrator;
        emit ArbitratorUpdated(oldArbitrator, _newArbitrator);
    }

    /**
     * @notice Pause contract
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @notice Unpause contract
     */
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Rescue tokens (emergency)
     */
    function rescueTokens(IERC20 _token, uint256 _amount) external onlyOwner {
        bool success = _token.transfer(owner(), _amount);
        if (!success) revert TransferFailed();
    }
}
