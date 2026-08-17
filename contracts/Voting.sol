// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title Decentralized Voting System
 * @notice Implements automated, transparent, and tamper-proof on-chain voting
 * with voter authorization, delegation, double-voting prevention, and dynamic tallying.
 */
contract Voting {

    struct Voter {
        uint256 weight; // weight is accumulated by delegation or initialized by chairperson
        bool voted;     // if true, that person already voted or delegated
        address delegate; // person delegated to
        uint256 vote;   // index of the voted proposal
    }

    struct Proposal {
        bytes32 name;   // short name (up to 32 bytes)
        uint256 voteCount; // accumulated votes
    }

    address public chairperson;
    mapping(address => Voter) public voters;
    Proposal[] public proposals;

    uint256 public votingStartTime;
    uint256 public votingEndTime;

    // Events
    event VoterRightGranted(address indexed voter);
    event VoteDelegated(address indexed delegator, address indexed delegatee, uint256 weight);
    event VoteCast(address indexed voter, uint256 indexed proposalIndex, uint256 weight);
    event VotingWindowExtended(uint256 newEndTime);

    // Modifiers
    modifier onlyChairperson() {
        require(msg.sender == chairperson, "Only chairperson can perform this action.");
        _;
    }

    modifier onlyDuringVoting() {
        require(block.timestamp >= votingStartTime, "Voting has not started yet.");
        require(block.timestamp <= votingEndTime, "Voting window has closed.");
        _;
    }

    /**
     * @dev Create a new voting session with a list of proposal names and a duration in minutes.
     * @param proposalNames Array of proposal names stored as bytes32.
     * @param durationInMinutes Duration of the voting window in minutes.
     */
    constructor(bytes32[] memory proposalNames, uint256 durationInMinutes) {
        require(proposalNames.length > 0, "At least one proposal is required.");
        require(durationInMinutes > 0, "Voting duration must be greater than 0.");

        chairperson = msg.sender;
        voters[chairperson].weight = 1;

        for (uint256 i = 0; i < proposalNames.length; i++) {
            require(proposalNames[i] != bytes32(0), "Proposal name cannot be empty.");
            proposals.push(Proposal({
                name: proposalNames[i],
                voteCount: 0
            }));
        }

        votingStartTime = block.timestamp;
        votingEndTime = block.timestamp + (durationInMinutes * 1 minutes);
    }

    /**
     * @notice Chairperson grants `voter` the right to vote.
     * @param voter Address of the voter to authorize.
     */
    function giveRightToVote(address voter) external onlyChairperson {
        require(block.timestamp <= votingEndTime, "Voting window has closed.");
        require(!voters[voter].voted, "The voter already voted or delegated.");
        require(voters[voter].weight == 0, "Voter already has voting rights.");

        voters[voter].weight = 1;
        emit VoterRightGranted(voter);
    }

    /**
     * @notice Delegate your vote to the address `to`.
     * @param to Address to delegate vote to.
     */
    function delegate(address to) external onlyDuringVoting {
        Voter storage sender = voters[msg.sender];
        require(sender.weight > 0, "Has no right to vote.");
        require(!sender.voted, "You already voted.");
        require(to != msg.sender, "Self-delegation is disallowed.");

        // Forward delegation loop detection (prevents infinite loops A -> B -> A)
        while (voters[to].delegate != address(0)) {
            to = voters[to].delegate;
            require(to != msg.sender, "Found loop in delegation.");
        }

        Voter storage delegate_ = voters[to];
        require(delegate_.weight >= 1, "Delegate has no right to vote.");

        // Checks-Effects: state change before interaction
        sender.voted = true;
        sender.delegate = to;

        if (delegate_.voted) {
            // If the delegate already voted, directly add to the proposal's votes
            proposals[delegate_.vote].voteCount += sender.weight;
        } else {
            // If the delegate has not voted yet, add to their weight
            delegate_.weight += sender.weight;
        }

        emit VoteDelegated(msg.sender, to, sender.weight);
    }

    /**
     * @notice Cast your vote (including weighted votes delegated to you) to proposal `proposal`.
     * @param proposal Index of the proposal in the proposals array.
     */
    function vote(uint256 proposal) external onlyDuringVoting {
        Voter storage sender = voters[msg.sender];
        require(sender.weight > 0, "Has no right to vote.");
        require(!sender.voted, "Already voted.");
        require(proposal < proposals.length, "Invalid proposal index.");

        // Checks-Effects: update state before logging event
        sender.voted = true;
        sender.vote = proposal;
        proposals[proposal].voteCount += sender.weight;

        emit VoteCast(msg.sender, proposal, sender.weight);
    }

    /**
     * @notice Computes the winning proposal taking all previous votes into account.
     * @return winningProposal_ Index of the winning proposal in proposals array.
     */
    function winningProposal() public view returns (uint256 winningProposal_) {
        uint256 winningVoteCount = 0;
        for (uint256 p = 0; p < proposals.length; p++) {
            if (proposals[p].voteCount > winningVoteCount) {
                winningVoteCount = proposals[p].voteCount;
                winningProposal_ = p;
            }
        }
    }

    /**
     * @notice Calls winningProposal() function to get the index of the winner and returns the name.
     * @return winnerName_ The name of the winning proposal.
     */
    function winnerName() public view returns (bytes32 winnerName_) {
        winnerName_ = proposals[winningProposal()].name;
    }

    /**
     * @notice Helper to get total number of proposals.
     */
    function getProposalsCount() external view returns (uint256) {
        return proposals.length;
    }

    /**
     * @notice Helper to fetch all proposals in a single call.
     */
    function getAllProposals() external view returns (bytes32[] memory names, uint256[] memory voteCounts) {
        names = new bytes32[](proposals.length);
        voteCounts = new uint256[](proposals.length);

        for (uint256 i = 0; i < proposals.length; i++) {
            names[i] = proposals[i].name;
            voteCounts[i] = proposals[i].voteCount;
        }
    }
}
