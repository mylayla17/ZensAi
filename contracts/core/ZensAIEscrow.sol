// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title ZensAI Escrow Contract
 * @author ZensAI Team
 * @notice Multi-chain USDT escrow for AI agent marketplace
 * @dev 1% platform fee, centralized arbitrator, hybrid approach
 * 
 * @custom:hackathon Tether WDK Edition 1 - Galáctica
 * @custom:tracks Agent Wallets, Lending Bots, DeFi Agents, Tipping Bots
 */
contract ZensAIEscrow is ReentrancyGuard, Pausable, Ownable {
    using SafeERC20 for IERC20;

    // ============================================
    // Constants
    // ============================================

    /// @notice Platform fee: 1% = 100 basis points
    uint256 public constant PLATFORM_FEE_BPS = 100;
    
    /// @notice Basis points denominator
    uint256 public constant BPS_DENOMINATOR = 10000;
    
    /// @notice Minimum escrow duration: 1 hour
    uint256 public constant MIN_ESCROW_DURATION = 1 hours;
    
    /// @notice Maximum escrow duration: 30 days
    uint256 public constant MAX_ESCROW_DURATION = 30 days;
    
    /// @notice Minimum escrow amount (1 USDT with 6 decimals)
    uint256 public constant MIN_ESCROW_AMOUNT = 1 * 10**6;

    // ============================================
    // State Variables
    // ============================================

    /// @notice USDT token contract (chain-specific at deployment)
    IERC20 public immutable usdtToken;
    
    /// @notice Chain identifier (1=Ethereum, 137=Polygon, 42161=Arbitrum, etc.)
    uint256 public immutable chainId;
    
    /// @notice Platform fee recipient
    address public feeRecipient;
    
    /// @notice Centralized arbitrator for dispute resolution
    address public arbitrator;
    
    /// @notice Total escrows created
    uint256 public totalEscrows;
    
    /// @notice Total USDT volume processed
    uint256 public totalVolume;
    
    /// @notice Total platform fees collected
    uint256 public totalFeesCollected;
    
    /// @notice Escrow ID => Escrow data
    mapping(uint256 => EscrowData) public escrows;
    
    /// @notice User address => Statistics
    mapping(address => UserStats) public userStats;
    
    /// @notice Agent ID => Statistics  
    mapping(bytes32 => AgentStats) public agentStats;

    // ============================================
    // Enums
    // ============================================

    enum EscrowStatus {
        CREATED,    // 0: Created, awaiting funding
        FUNDED,     // 1: Funded, service in progress
        COMPLETED,  // 2: Completed, funds released to seller
        CANCELLED,  // 3: Cancelled before funding
        REFUNDED,   // 4: Refunded to buyer
        DISPUTED,   // 5: Under dispute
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
        string metadata;
    }

    struct UserStats {
        uint256 totalAsBuyer;
        uint256 totalAsSeller;
        uint256 completed;
        uint256 disputed;
        uint256 volume;
    }

    struct AgentStats {
        uint256 totalEscrows;
        uint256 completed;
        uint256 earnings;
    }

    // ============================================
    // Events
    // ============================================

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed buyer,
        address indexed seller,
        uint256 amount,
        bytes32 agentId,
        uint256 expiresAt
    );

    event EscrowFunded(
        uint256 indexed escrowId,
        address indexed buyer,
        uint256 amount
    );

    event EscrowCompleted(
        uint256 indexed escrowId,
        address indexed seller,
        uint256 amount,
        uint256 fee
    );

    event EscrowCancelled(uint256 indexed escrowId, address indexed by);
    
    event EscrowRefunded(uint256 indexed escrowId, address indexed buyer, uint256 amount);
    
    event DisputeOpened(uint256 indexed escrowId, address indexed initiator, string reason);
    
    event DisputeResolved(
        uint256 indexed escrowId,
        address indexed winner,
        uint256 winnerAmount
    );

    event FeeRecipientUpdated(address oldRecipient, address newRecipient);
    event ArbitratorUpdated(address oldArbitrator, address newArbitrator);

    // ============================================
    // Errors
    // ============================================

    error EscrowNotFound();
    error InvalidAmount();
    error InvalidDuration();
    error Unauthorized();
    error ZeroAddress();
    error TransferFailed();
    error NotFunded();
    error AlreadyFunded();
    error Expired();
    error NotExpired();
    error NotDisputed();
    error InvalidStatus();

    // ============================================
    // Modifiers
    // ============================================

    modifier escrowExists(uint256 _id) {
        if (escrows[_id].id == 0) revert EscrowNotFound();
        _;
    }

    modifier onlyBuyer(uint256 _id) {
        if (msg.sender != escrows[_id].buyer) revert Unauthorized();
        _;
    }

    modifier onlyArbitrator() {
        if (msg.sender != arbitrator) revert Unauthorized();
        _;
    }

    // ============================================
    // Constructor
    // ============================================

    /**
     * @notice Deploy escrow contract
     * @param _usdtToken USDT token address for this chain
     * @param _chainId Blockchain chain ID
     * @param _feeRecipient Address to receive platform fees (1%)
     * @param _arbitrator Centralized arbitrator address
     */
    constructor(
        address _usdtToken,
        uint256 _chainId,
        address _feeRecipient,
        address _arbitrator
    ) Ownable(msg.sender) {
        if (_usdtToken == address(0) || _feeRecipient == address(0) || _arbitrator == address(0)) {
            revert ZeroAddress();
        }
        
        usdtToken = IERC20(_usdtToken);
        chainId = _chainId;
        feeRecipient = _feeRecipient;
        arbitrator = _arbitrator;
    }

    // ============================================
    // External Functions
    // ============================================

    /**
     * @notice Create a new escrow
     * @param _seller Seller address (service provider)
     * @param _amount USDT amount (6 decimals)
     * @param _duration Duration in seconds
     * @param _agentId Optional agent ID
     * @param _metadata IPFS hash or JSON metadata
     * @return escrowId The created escrow ID
     */
    function createEscrow(
        address _seller,
        uint256 _amount,
        uint256 _duration,
        bytes32 _agentId,
        string calldata _metadata
    ) external whenNotPaused returns (uint256 escrowId) {
        if (_seller == address(0)) revert ZeroAddress();
        if (_amount < MIN_ESCROW_AMOUNT) revert InvalidAmount();
        if (_duration < MIN_ESCROW_DURATION || _duration > MAX_ESCROW_DURATION) {
            revert InvalidDuration();
        }

        escrowId = ++totalEscrows;
        uint256 platformFee = (_amount * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;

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
            metadata: _metadata
        });

        emit EscrowCreated(
            escrowId,
            msg.sender,
            _seller,
            _amount,
            _agentId,
            block.timestamp + _duration
        );
    }

    /**
     * @notice Fund escrow with USDT
     * @param _escrowId Escrow ID to fund
     */
    function fundEscrow(uint256 _escrowId)
        external
        nonReentrant
        whenNotPaused
        escrowExists(_escrowId)
        onlyBuyer(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.CREATED) revert AlreadyFunded();
        if (block.timestamp > escrow.expiresAt) revert Expired();

        // Transfer USDT from buyer
        bool success = usdtToken.transferFrom(msg.sender, address(this), escrow.amount);
        if (!success) revert TransferFailed();

        escrow.status = EscrowStatus.FUNDED;
        escrow.fundedAt = block.timestamp;

        // Update stats
        userStats[msg.sender].totalAsBuyer += 1;
        userStats[escrow.seller].totalAsSeller += 1;
        totalVolume += escrow.amount;

        if (escrow.agentId != bytes32(0)) {
            agentStats[escrow.agentId].totalEscrows += 1;
        }

        emit EscrowFunded(_escrowId, msg.sender, escrow.amount);
    }

    /**
     * @notice Release escrow to seller (buyer confirms completion)
     * @param _escrowId Escrow ID to release
     */
    function releaseEscrow(uint256 _escrowId)
        external
        nonReentrant
        whenNotPaused
        escrowExists(_escrowId)
        onlyBuyer(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.FUNDED) revert NotFunded();

        escrow.status = EscrowStatus.COMPLETED;

        uint256 sellerAmount = escrow.amount - escrow.platformFee;

        // Pay seller
        bool success1 = usdtToken.transfer(escrow.seller, sellerAmount);
        if (!success1) revert TransferFailed();

        // Pay platform fee
        if (escrow.platformFee > 0) {
            bool success2 = usdtToken.transfer(feeRecipient, escrow.platformFee);
            if (!success2) revert TransferFailed();
            totalFeesCollected += escrow.platformFee;
        }

        // Update stats
        userStats[escrow.buyer].completed += 1;
        userStats[escrow.seller].completed += 1;
        userStats[escrow.seller].volume += sellerAmount;

        if (escrow.agentId != bytes32(0)) {
            agentStats[escrow.agentId].completed += 1;
            agentStats[escrow.agentId].earnings += sellerAmount;
        }

        emit EscrowCompleted(_escrowId, escrow.seller, sellerAmount, escrow.platformFee);
    }

    /**
     * @notice Cancel unfunded escrow
     * @param _escrowId Escrow ID
     */
    function cancelEscrow(uint256 _escrowId)
        external
        escrowExists(_escrowId)
        onlyBuyer(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.CREATED) revert InvalidStatus();

        escrow.status = EscrowStatus.CANCELLED;

        emit EscrowCancelled(_escrowId, msg.sender);
    }

    /**
     * @notice Open dispute
     * @param _escrowId Escrow ID
     * @param _reason Dispute reason
     */
    function openDispute(uint256 _escrowId, string calldata _reason)
        external
        nonReentrant
        escrowExists(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.FUNDED) revert NotFunded();
        if (msg.sender != escrow.buyer && msg.sender != escrow.seller) {
            revert Unauthorized();
        }

        escrow.status = EscrowStatus.DISPUTED;

        userStats[escrow.buyer].disputed += 1;
        userStats[escrow.seller].disputed += 1;

        emit DisputeOpened(_escrowId, msg.sender, _reason);
    }

    /**
     * @notice Resolve dispute (arbitrator only)
     * @param _escrowId Escrow ID
     * @param _winner Winner address (buyer for refund, seller for payment)
     * @param _buyerPercent Percentage to buyer (0-100)
     */
    function resolveDispute(
        uint256 _escrowId,
        address _winner,
        uint8 _buyerPercent
    ) external nonReentrant whenNotPaused escrowExists(_escrowId) onlyArbitrator {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.DISPUTED) revert NotDisputed();
        if (_buyerPercent > 100) revert InvalidAmount();

        escrow.status = EscrowStatus.RESOLVED;

        uint256 buyerAmount = (escrow.amount * _buyerPercent) / 100;
        uint256 sellerAmount = escrow.amount - buyerAmount;

        // Platform fee still applies on seller portion
        uint256 feeFromSeller = 0;
        if (sellerAmount > 0) {
            feeFromSeller = (sellerAmount * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
            sellerAmount -= feeFromSeller;
        }

        // Transfer amounts
        if (buyerAmount > 0) {
            bool success = usdtToken.transfer(escrow.buyer, buyerAmount);
            if (!success) revert TransferFailed();
        }

        if (sellerAmount > 0) {
            bool success = usdtToken.transfer(escrow.seller, sellerAmount);
            if (!success) revert TransferFailed();
        }

        if (feeFromSeller > 0) {
            bool success = usdtToken.transfer(feeRecipient, feeFromSeller);
            if (!success) revert TransferFailed();
            totalFeesCollected += feeFromSeller;
        }

        emit DisputeResolved(_escrowId, _winner, _winner == escrow.seller ? sellerAmount : buyerAmount);
    }

    /**
     * @notice Claim refund for expired escrow
     * @param _escrowId Escrow ID
     */
    function claimExpired(uint256 _escrowId)
        external
        nonReentrant
        escrowExists(_escrowId)
    {
        EscrowData storage escrow = escrows[_escrowId];

        if (escrow.status != EscrowStatus.FUNDED) revert NotFunded();
        if (block.timestamp <= escrow.expiresAt) revert NotExpired();

        escrow.status = EscrowStatus.REFUNDED;

        bool success = usdtToken.transfer(escrow.buyer, escrow.amount);
        if (!success) revert TransferFailed();

        emit EscrowRefunded(_escrowId, escrow.buyer, escrow.amount);
    }

    // ============================================
    // View Functions
    // ============================================

    function getEscrow(uint256 _id) external view returns (EscrowData memory) {
        return escrows[_id];
    }

    function getUserStats(address _user) external view returns (UserStats memory) {
        return userStats[_user];
    }

    function getAgentStats(bytes32 _agentId) external view returns (AgentStats memory) {
        return agentStats[_agentId];
    }

    function calculateFee(uint256 _amount) external pure returns (uint256) {
        return (_amount * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
    }

    // ============================================
    // Admin Functions
    // ============================================

    function setFeeRecipient(address _new) external onlyOwner {
        if (_new == address(0)) revert ZeroAddress();
        address old = feeRecipient;
        feeRecipient = _new;
        emit FeeRecipientUpdated(old, _new);
    }

    function setArbitrator(address _new) external onlyOwner {
        if (_new == address(0)) revert ZeroAddress();
        address old = arbitrator;
        arbitrator = _new;
        emit ArbitratorUpdated(old, _new);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function rescueTokens(address _token, uint256 _amount) external onlyOwner {
        IERC20(_token).safeTransfer(owner(), _amount);
    }
}
