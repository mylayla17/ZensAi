// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title ZensAI Reputation System
 * @author ZensAI Team
 * @notice On-chain reputation for users and AI agents
 * @dev Links ratings to escrow for verified reviews
 * 
 * @custom:hackathon Tether WDK Edition 1 - Galáctica
 */
contract ZensAIReputation is Ownable, Pausable {

    // ============================================
    // Constants
    // ============================================

    uint256 public constant MIN_RATING = 1;
    uint256 public constant MAX_RATING = 5;
    uint256 public constant RATING_SCALE = 100;
    uint256 public constant RATING_COOLDOWN = 24 hours;

    // ============================================
    // State Variables
    // ============================================

    /// @notice Authorized escrow contract
    address public escrowContract;

    /// @notice Total ratings submitted
    uint256 public totalRatings;

    /// @notice User reputation data
    mapping(address => UserReputation) public userReputation;

    /// @notice Agent reputation data
    mapping(bytes32 => AgentReputation) public agentReputation;

    /// @notice Rating ID => Rating
    mapping(uint256 => Rating) public ratings;

    /// @notice Rating existence check
    mapping(uint256 => bool) public ratingExists;

    /// @notice Last rating time (user => target => timestamp)
    mapping(address => mapping(address => uint256)) public lastUserRating;

    /// @notice Last rating time (user => agentId => timestamp)
    mapping(address => mapping(bytes32 => uint256)) public lastAgentRating;

    // ============================================
    // Structs
    // ============================================

    struct UserReputation {
        uint256 totalRatings;
        uint256 totalScore;
        uint256 averageRating;  // Scaled by 100
        uint256 trustScore;      // 0-1000
        uint256 completedEscrows;
        uint256 disputedEscrows;
        uint256 disputesWon;
    }

    struct AgentReputation {
        bytes32 agentId;
        address owner;
        uint256 totalRatings;
        uint256 totalScore;
        uint256 averageRating;
        uint256 totalEarnings;
        uint256 completedTasks;
    }

    struct Rating {
        uint256 id;
        address rater;
        address targetUser;
        bytes32 targetAgent;
        uint8 score;
        string review;
        uint256 createdAt;
        uint256 escrowId;
        bool verified;
    }

    // ============================================
    // Events
    // ============================================

    event UserRated(
        uint256 indexed ratingId,
        address indexed rater,
        address indexed target,
        uint8 score,
        uint256 escrowId
    );

    event AgentRated(
        uint256 indexed ratingId,
        address indexed rater,
        bytes32 indexed agentId,
        uint8 score,
        uint256 escrowId
    );

    event ReputationUpdated(
        address indexed user,
        uint256 newAverage,
        uint256 trustScore
    );

    event AgentReputationUpdated(
        bytes32 indexed agentId,
        uint256 newAverage
    );

    event EscrowContractUpdated(address indexed newContract);

    // ============================================
    // Errors
    // ============================================

    error InvalidRating();
    error RatingTooSoon();
    error Unauthorized();
    error ZeroAddress();
    error NotFound();
    error AlreadyRated();

    // ============================================
    // Modifiers
    // ============================================

    modifier validScore(uint8 _score) {
        if (_score < MIN_RATING || _score > MAX_RATING) revert InvalidRating();
        _;
    }

    modifier onlyEscrow() {
        if (msg.sender != escrowContract) revert Unauthorized();
        _;
    }

    // ============================================
    // Constructor
    // ============================================

    constructor(address _escrowContract) Ownable(msg.sender) {
        if (_escrowContract == address(0)) revert ZeroAddress();
        escrowContract = _escrowContract;
    }

    // ============================================
    // External Functions
    // ============================================

    /**
     * @notice Rate a user after escrow completion
     * @param _target User to rate
     * @param _score Rating 1-5
     * @param _review Review text
     * @param _escrowId Associated escrow ID for verification
     */
    function rateUser(
        address _target,
        uint8 _score,
        string calldata _review,
        uint256 _escrowId
    ) external whenNotPaused validScore(_score) returns (uint256 ratingId) {
        if (_target == address(0)) revert ZeroAddress();
        if (_target == msg.sender) revert Unauthorized();

        // Check cooldown
        if (block.timestamp < lastUserRating[msg.sender][_target] + RATING_COOLDOWN) {
            revert RatingTooSoon();
        }

        ratingId = ++totalRatings;
        ratingExists[ratingId] = true;

        ratings[ratingId] = Rating({
            id: ratingId,
            rater: msg.sender,
            targetUser: _target,
            targetAgent: bytes32(0),
            score: _score,
            review: _review,
            createdAt: block.timestamp,
            escrowId: _escrowId,
            verified: _escrowId > 0
        });

        lastUserRating[msg.sender][_target] = block.timestamp;

        // Update reputation
        UserReputation storage rep = userReputation[_target];
        rep.totalRatings += 1;
        rep.totalScore += _score;
        rep.averageRating = (rep.totalScore * RATING_SCALE) / rep.totalRatings;
        rep.trustScore = _calculateTrustScore(_target);

        emit UserRated(ratingId, msg.sender, _target, _score, _escrowId);
        emit ReputationUpdated(_target, rep.averageRating, rep.trustScore);
    }

    /**
     * @notice Rate an agent after escrow completion
     * @param _agentId Agent to rate
     * @param _score Rating 1-5
     * @param _review Review text
     * @param _escrowId Associated escrow ID
     */
    function rateAgent(
        bytes32 _agentId,
        uint8 _score,
        string calldata _review,
        uint256 _escrowId
    ) external whenNotPaused validScore(_score) returns (uint256 ratingId) {
        if (_agentId == bytes32(0)) revert NotFound();

        // Check cooldown
        if (block.timestamp < lastAgentRating[msg.sender][_agentId] + RATING_COOLDOWN) {
            revert RatingTooSoon();
        }

        ratingId = ++totalRatings;
        ratingExists[ratingId] = true;

        ratings[ratingId] = Rating({
            id: ratingId,
            rater: msg.sender,
            targetUser: address(0),
            targetAgent: _agentId,
            score: _score,
            review: _review,
            createdAt: block.timestamp,
            escrowId: _escrowId,
            verified: _escrowId > 0
        });

        lastAgentRating[msg.sender][_agentId] = block.timestamp;

        // Update agent reputation
        AgentReputation storage agent = agentReputation[_agentId];
        agent.agentId = _agentId;
        agent.totalRatings += 1;
        agent.totalScore += _score;
        agent.averageRating = (agent.totalScore * RATING_SCALE) / agent.totalRatings;

        emit AgentRated(ratingId, msg.sender, _agentId, _score, _escrowId);
        emit AgentReputationUpdated(_agentId, agent.averageRating);
    }

    /**
     * @notice Update escrow stats (called by escrow contract)
     */
    function updateEscrowStats(
        address _user,
        bool _completed,
        bool _disputed,
        bool _won
    ) external onlyEscrow {
        UserReputation storage rep = userReputation[_user];

        if (_completed) rep.completedEscrows += 1;
        if (_disputed) rep.disputedEscrows += 1;
        if (_won) rep.disputesWon += 1;

        rep.trustScore = _calculateTrustScore(_user);

        emit ReputationUpdated(_user, rep.averageRating, rep.trustScore);
    }

    /**
     * @notice Update agent earnings (called by escrow contract)
     */
    function updateAgentEarnings(
        bytes32 _agentId,
        uint256 _earnings,
        bool _completed
    ) external onlyEscrow {
        AgentReputation storage agent = agentReputation[_agentId];
        agent.agentId = _agentId;
        agent.totalEarnings += _earnings;
        if (_completed) agent.completedTasks += 1;

        emit AgentReputationUpdated(_agentId, agent.averageRating);
    }

    /**
     * @notice Register agent owner
     */
    function registerAgent(bytes32 _agentId, address _owner) external {
        if (_agentId == bytes32(0) || _owner == address(0)) revert ZeroAddress();
        agentReputation[_agentId].agentId = _agentId;
        agentReputation[_agentId].owner = _owner;
    }

    // ============================================
    // View Functions
    // ============================================

    function getUserReputation(address _user) external view returns (UserReputation memory) {
        return userReputation[_user];
    }

    function getAgentReputation(bytes32 _agentId) external view returns (AgentReputation memory) {
        return agentReputation[_agentId];
    }

    function getRating(uint256 _id) external view returns (Rating memory) {
        if (!ratingExists[_id]) revert NotFound();
        return ratings[_id];
    }

    function canRateUser(address _rater, address _target) external view returns (bool) {
        return block.timestamp >= lastUserRating[_rater][_target] + RATING_COOLDOWN;
    }

    function canRateAgent(address _rater, bytes32 _agentId) external view returns (bool) {
        return block.timestamp >= lastAgentRating[_rater][_agentId] + RATING_COOLDOWN;
    }

    // ============================================
    // Internal Functions
    // ============================================

    function _calculateTrustScore(address _user) internal view returns (uint256) {
        UserReputation memory rep = userReputation[_user];

        // Default score
        if (rep.totalRatings == 0) return 500;

        // Rating component (0-500 points)
        uint256 ratingScore = (rep.averageRating * 500) / (5 * RATING_SCALE);

        // Completion bonus (0-250 points)
        uint256 completionBonus = 0;
        if (rep.completedEscrows >= 10) completionBonus = 250;
        else if (rep.completedEscrows >= 5) completionBonus = 200;
        else if (rep.completedEscrows >= 3) completionBonus = 150;
        else if (rep.completedEscrows >= 1) completionBonus = 100;

        // Dispute factor (reduces score)
        uint256 disputeFactor = 1000;
        if (rep.disputedEscrows > 0) {
            uint256 winRate = (rep.disputesWon * 1000) / rep.disputedEscrows;
            disputeFactor = 500 + (winRate / 2);
        }

        uint256 score = ratingScore + completionBonus;
        score = (score * disputeFactor) / 1000;

        return score > 1000 ? 1000 : score;
    }

    // ============================================
    // Admin Functions
    // ============================================

    function setEscrowContract(address _new) external onlyOwner {
        if (_new == address(0)) revert ZeroAddress();
        escrowContract = _new;
        emit EscrowContractUpdated(_new);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}
