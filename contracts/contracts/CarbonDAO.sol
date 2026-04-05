// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title CarbonDAO
/// @notice DAO governance contract for disputed carbon credits with token-weighted voting.
contract CarbonDAO is ERC20, AccessControl {
    using SafeERC20 for IERC20;

    bytes32 public constant VERIFIER_REWARDER_ROLE = keccak256("VERIFIER_REWARDER_ROLE");

    uint256 public constant DISPUTE_STAKE = 10 ether;
    uint256 public constant VOTE_STAKE = 2 ether;
    uint256 public constant VOTING_WINDOW = 48 hours;
    uint256 public constant QUORUM_BPS = 1000; // 10%

    enum ProposalType {
        DISPUTE_CREDIT,
        BLACKLIST_WALLET,
        CHANGE_PARAMETER
    }

    enum ProposalStatus {
        OPEN,
        EXECUTED,
        REJECTED_NO_QUORUM
    }

    struct VoteReceipt {
        bool hasVoted;
        bool support;
        uint256 votePower;
        uint256 stake;
        bool rewardClaimed;
        string reasoning;
    }

    struct Proposal {
        uint256 id;
        ProposalType proposalType;
        uint256 creditId;
        string evidenceIpfsHash;
        address proposer;
        uint256 createdAt;
        uint256 votingEndsAt;
        ProposalStatus status;
        uint256 quorumRequired;
        uint256 forVotes;
        uint256 againstVotes;
        bool verdictFor;
        uint256 totalForStake;
        uint256 totalAgainstStake;
        uint256 rewardPool;
        string executionNote;
    }

    struct ProposalSummary {
        uint256 id;
        ProposalType proposalType;
        uint256 creditId;
        string evidenceIpfsHash;
        uint256 votingEndsAt;
        uint256 forVotes;
        uint256 againstVotes;
        uint256 quorumRequired;
    }

    uint256 private _nextProposalId;
    mapping(uint256 => Proposal) private _proposals;
    mapping(uint256 => address[]) private _proposalVoters;
    mapping(uint256 => mapping(address => VoteReceipt)) private _voteReceipts;

    event DisputeRaised(
        uint256 indexed proposalId,
        address indexed proposer,
        uint256 indexed creditId,
        string evidenceIpfsHash
    );
    event VoteCast(
        uint256 indexed proposalId,
        address indexed voter,
        bool support,
        uint256 votePower,
        uint256 stake,
        string reasoning
    );
    event VerdictExecuted(
        uint256 indexed proposalId,
        bool verdictFor,
        ProposalStatus status,
        uint256 forVotes,
        uint256 againstVotes,
        uint256 rewardPool
    );
    event RewardClaimed(uint256 indexed proposalId, address indexed voter, uint256 reward);

    constructor(address admin) ERC20("CarbonShield Governance", "CSHIELD") {
        require(admin != address(0), "admin is zero");
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(VERIFIER_REWARDER_ROLE, admin);
        _nextProposalId = 1;
        _mint(admin, 1_000_000 ether);
    }

    /// @notice Mints CSHIELD rewards for accurate verification work.
    function rewardVerifier(address verifier, uint256 amount) external onlyRole(VERIFIER_REWARDER_ROLE) {
        require(verifier != address(0), "verifier is zero");
        require(amount > 0, "amount must be > 0");
        _mint(verifier, amount);
    }

    /// @notice Raises a credit dispute by staking 10 CSHIELD.
    function raiseDispute(uint256 creditId, string calldata evidence_ipfs_hash) external returns (uint256 proposalId) {
        require(bytes(evidence_ipfs_hash).length > 0, "evidence hash required");
        require(balanceOf(msg.sender) >= DISPUTE_STAKE, "insufficient CSHIELD for dispute stake");

        _transfer(msg.sender, address(this), DISPUTE_STAKE);

        proposalId = _nextProposalId;
        _nextProposalId += 1;

        Proposal storage proposal = _proposals[proposalId];
        proposal.id = proposalId;
        proposal.proposalType = ProposalType.DISPUTE_CREDIT;
        proposal.creditId = creditId;
        proposal.evidenceIpfsHash = evidence_ipfs_hash;
        proposal.proposer = msg.sender;
        proposal.createdAt = block.timestamp;
        proposal.votingEndsAt = block.timestamp + VOTING_WINDOW;
        proposal.status = ProposalStatus.OPEN;
        proposal.quorumRequired = (totalSupply() * QUORUM_BPS) / 10_000;
        proposal.rewardPool = DISPUTE_STAKE;

        emit DisputeRaised(proposalId, msg.sender, creditId, evidence_ipfs_hash);
    }

    /// @notice Casts a token-weighted vote on an open dispute proposal.
    function voteOnDispute(uint256 proposalId, bool vote, string calldata reasoning) external {
        Proposal storage proposal = _proposals[proposalId];
        require(proposal.id != 0, "proposal not found");
        require(proposal.proposalType == ProposalType.DISPUTE_CREDIT, "not dispute proposal");
        require(proposal.status == ProposalStatus.OPEN, "proposal not open");
        require(block.timestamp < proposal.votingEndsAt, "voting window ended");

        VoteReceipt storage receipt = _voteReceipts[proposalId][msg.sender];
        require(!receipt.hasVoted, "already voted");

        uint256 voterBalance = balanceOf(msg.sender);
        require(voterBalance > VOTE_STAKE, "insufficient CSHIELD for voting stake");

        _transfer(msg.sender, address(this), VOTE_STAKE);

        uint256 votePower = voterBalance;
        receipt.hasVoted = true;
        receipt.support = vote;
        receipt.votePower = votePower;
        receipt.stake = VOTE_STAKE;
        receipt.rewardClaimed = false;
        receipt.reasoning = reasoning;

        _proposalVoters[proposalId].push(msg.sender);

        if (vote) {
            proposal.forVotes += votePower;
            proposal.totalForStake += VOTE_STAKE;
        } else {
            proposal.againstVotes += votePower;
            proposal.totalAgainstStake += VOTE_STAKE;
        }

        emit VoteCast(proposalId, msg.sender, vote, votePower, VOTE_STAKE, reasoning);
    }

    /// @notice Executes the final verdict for a dispute after the voting window.
    function executeVerdict(uint256 proposalId) public {
        Proposal storage proposal = _proposals[proposalId];
        require(proposal.id != 0, "proposal not found");
        require(proposal.status == ProposalStatus.OPEN, "proposal already finalized");
        require(block.timestamp >= proposal.votingEndsAt, "voting still active");

        uint256 totalVotes = proposal.forVotes + proposal.againstVotes;
        if (totalVotes < proposal.quorumRequired) {
            proposal.status = ProposalStatus.REJECTED_NO_QUORUM;
            proposal.executionNote = "Quorum not met";
            emit VerdictExecuted(
                proposalId,
                false,
                proposal.status,
                proposal.forVotes,
                proposal.againstVotes,
                proposal.rewardPool
            );
            return;
        }

        proposal.status = ProposalStatus.EXECUTED;
        proposal.verdictFor = proposal.forVotes > proposal.againstVotes;

        uint256 losersStake = proposal.verdictFor ? proposal.totalAgainstStake : proposal.totalForStake;
        proposal.rewardPool += losersStake;
        proposal.executionNote = proposal.verdictFor ? "Dispute upheld" : "Dispute rejected";

        emit VerdictExecuted(
            proposalId,
            proposal.verdictFor,
            proposal.status,
            proposal.forVotes,
            proposal.againstVotes,
            proposal.rewardPool
        );
    }

    /// @notice Claims reward share for voters on the winning side.
    function claimReward(uint256 proposalId) external {
        Proposal storage proposal = _proposals[proposalId];
        require(proposal.id != 0, "proposal not found");
        require(proposal.status == ProposalStatus.EXECUTED, "proposal not executed");

        VoteReceipt storage receipt = _voteReceipts[proposalId][msg.sender];
        require(receipt.hasVoted, "no vote receipt");
        require(!receipt.rewardClaimed, "reward already claimed");
        require(receipt.support == proposal.verdictFor, "not on winning side");

        uint256 winningStakeTotal = proposal.verdictFor ? proposal.totalForStake : proposal.totalAgainstStake;
        require(winningStakeTotal > 0, "invalid winning stake");

        uint256 baseStakeReturn = receipt.stake;
        uint256 rewardShare = (proposal.rewardPool * receipt.stake) / winningStakeTotal;
        uint256 payout = baseStakeReturn + rewardShare;

        receipt.rewardClaimed = true;
        _transfer(address(this), msg.sender, payout);

        emit RewardClaimed(proposalId, msg.sender, payout);
    }

    /// @notice Returns all currently active dispute proposals.
    function getActiveDisputes() external view returns (ProposalSummary[] memory disputes) {
        uint256 activeCount = 0;
        uint256 proposalId;
        for (proposalId = 1; proposalId < _nextProposalId; proposalId++) {
            Proposal storage p = _proposals[proposalId];
            if (p.status == ProposalStatus.OPEN && block.timestamp < p.votingEndsAt) {
                activeCount += 1;
            }
        }

        disputes = new ProposalSummary[](activeCount);
        uint256 index = 0;
        for (proposalId = 1; proposalId < _nextProposalId; proposalId++) {
            Proposal storage p = _proposals[proposalId];
            if (p.status == ProposalStatus.OPEN && block.timestamp < p.votingEndsAt) {
                disputes[index] = ProposalSummary({
                    id: p.id,
                    proposalType: p.proposalType,
                    creditId: p.creditId,
                    evidenceIpfsHash: p.evidenceIpfsHash,
                    votingEndsAt: p.votingEndsAt,
                    forVotes: p.forVotes,
                    againstVotes: p.againstVotes,
                    quorumRequired: p.quorumRequired
                });
                index += 1;
            }
        }
    }

    /// @notice Returns proposal details and vote receipt for a user.
    function getProposalWithReceipt(
        uint256 proposalId,
        address voter
    ) external view returns (Proposal memory proposal, VoteReceipt memory receipt) {
        proposal = _proposals[proposalId];
        receipt = _voteReceipts[proposalId][voter];
    }
}