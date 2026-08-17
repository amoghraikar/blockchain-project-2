const { expect } = require("chai");
const { ethers, network } = require("hardhat");

describe("Decentralized Voting Contract", function () {
  let Voting;
  let votingContract;
  let owner;
  let addr1;
  let addr2;
  let addr3;
  let addr4;

  const proposalNamesStrings = ["Proposal Alpha", "Proposal Beta", "Proposal Gamma"];
  const proposalNamesBytes32 = proposalNamesStrings.map((name) =>
    ethers.encodeBytes32String(name)
  );
  const DURATION_MINUTES = 60; // 1 hour

  beforeEach(async function () {
    [owner, addr1, addr2, addr3, addr4] = await ethers.getSigners();
    Voting = await ethers.getContractFactory("Voting");
    votingContract = await Voting.deploy(proposalNamesBytes32, DURATION_MINUTES);
    await votingContract.waitForDeployment();
  });

  describe("Deployment & Initialization", function () {
    it("Should set the deployer as chairperson", async function () {
      expect(await votingContract.chairperson()).to.equal(owner.address);
    });

    it("Should initialize chairperson with weight 1", async function () {
      const chairpersonVoter = await votingContract.voters(owner.address);
      expect(chairpersonVoter.weight).to.equal(1n);
    });

    it("Should initialize proposals correctly", async function () {
      const count = await votingContract.getProposalsCount();
      expect(count).to.equal(3n);

      const p0 = await votingContract.proposals(0);
      expect(ethers.decodeBytes32String(p0.name)).to.equal("Proposal Alpha");
      expect(p0.voteCount).to.equal(0n);
    });

    it("Should set active voting window timestamps", async function () {
      const startTime = await votingContract.votingStartTime();
      const endTime = await votingContract.votingEndTime();
      expect(endTime).to.be.greaterThan(startTime);
    });

    it("Should revert if initialized with empty proposals or zero duration", async function () {
      await expect(Voting.deploy([], DURATION_MINUTES)).to.be.revertedWith(
        "At least one proposal is required."
      );
      await expect(
        Voting.deploy(proposalNamesBytes32, 0)
      ).to.be.revertedWith("Voting duration must be greater than 0.");
    });
  });

  describe("Voter Authorization (giveRightToVote)", function () {
    it("Should allow chairperson to grant voting right to an address", async function () {
      await expect(votingContract.giveRightToVote(addr1.address))
        .to.emit(votingContract, "VoterRightGranted")
        .withArgs(addr1.address);

      const voter = await votingContract.voters(addr1.address);
      expect(voter.weight).to.equal(1n);
      expect(voter.voted).to.be.false;
    });

    it("Should revert if non-chairperson attempts to grant voting right", async function () {
      await expect(
        votingContract.connect(addr1).giveRightToVote(addr2.address)
      ).to.be.revertedWith("Only chairperson can perform this action.");
    });

    it("Should revert if granting right to an address that already has voting rights", async function () {
      await votingContract.giveRightToVote(addr1.address);
      await expect(
        votingContract.giveRightToVote(addr1.address)
      ).to.be.revertedWith("Voter already has voting rights.");
    });

    it("Should revert if granting right to an address that already voted", async function () {
      await votingContract.giveRightToVote(addr1.address);
      await votingContract.connect(addr1).vote(0);
      await expect(
        votingContract.giveRightToVote(addr1.address)
      ).to.be.revertedWith("The voter already voted or delegated.");
    });
  });

  describe("Direct Voting & Double-Voting Prevention", function () {
    beforeEach(async function () {
      await votingContract.giveRightToVote(addr1.address);
      await votingContract.giveRightToVote(addr2.address);
    });

    it("Should allow authorized voter to cast vote and emit VoteCast event", async function () {
      await expect(votingContract.connect(addr1).vote(1))
        .to.emit(votingContract, "VoteCast")
        .withArgs(addr1.address, 1n, 1n);

      const p1 = await votingContract.proposals(1);
      expect(p1.voteCount).to.equal(1n);

      const voter = await votingContract.voters(addr1.address);
      expect(voter.voted).to.be.true;
      expect(voter.vote).to.equal(1n);
    });

    it("Should prevent unauthorized users from voting", async function () {
      await expect(
        votingContract.connect(addr3).vote(0)
      ).to.be.revertedWith("Has no right to vote.");
    });

    it("Should prevent double voting", async function () {
      await votingContract.connect(addr1).vote(0);
      await expect(
        votingContract.connect(addr1).vote(0)
      ).to.be.revertedWith("Already voted.");
    });

    it("Should revert on invalid proposal index", async function () {
      await expect(
        votingContract.connect(addr1).vote(99)
      ).to.be.revertedWith("Invalid proposal index.");
    });
  });

  describe("Vote Delegation", function () {
    beforeEach(async function () {
      await votingContract.giveRightToVote(addr1.address);
      await votingContract.giveRightToVote(addr2.address);
      await votingContract.giveRightToVote(addr3.address);
    });

    it("Should allow authorized voter to delegate vote to another authorized voter", async function () {
      await expect(votingContract.connect(addr1).delegate(addr2.address))
        .to.emit(votingContract, "VoteDelegated")
        .withArgs(addr1.address, addr2.address, 1n);

      const delegator = await votingContract.voters(addr1.address);
      expect(delegator.voted).to.be.true;
      expect(delegator.delegate).to.equal(addr2.address);

      const delegatee = await votingContract.voters(addr2.address);
      expect(delegatee.weight).to.equal(2n);
    });

    it("Should pass weight to proposal if delegatee has already voted", async function () {
      await votingContract.connect(addr2).vote(2);
      await votingContract.connect(addr1).delegate(addr2.address);

      const p2 = await votingContract.proposals(2);
      expect(p2.voteCount).to.equal(2n); // 1 from addr2 direct + 1 from addr1 delegated
    });

    it("Should support chained transitive delegation (A -> B -> C)", async function () {
      await votingContract.connect(addr1).delegate(addr2.address);
      await votingContract.connect(addr2).delegate(addr3.address);

      const addr3Voter = await votingContract.voters(addr3.address);
      expect(addr3Voter.weight).to.equal(3n); // 1 original + 1 from addr1 + 1 from addr2

      await votingContract.connect(addr3).vote(0);
      const p0 = await votingContract.proposals(0);
      expect(p0.voteCount).to.equal(3n);
    });

    it("Should revert on self-delegation", async function () {
      await expect(
        votingContract.connect(addr1).delegate(addr1.address)
      ).to.be.revertedWith("Self-delegation is disallowed.");
    });

    it("Should revert on circular delegation loop (A -> B -> A)", async function () {
      await votingContract.connect(addr1).delegate(addr2.address);
      await expect(
        votingContract.connect(addr2).delegate(addr1.address)
      ).to.be.revertedWith("Found loop in delegation.");
    });

    it("Should revert delegating to someone without voting rights", async function () {
      await expect(
        votingContract.connect(addr1).delegate(addr4.address)
      ).to.be.revertedWith("Delegate has no right to vote.");
    });

    it("Should revert if delegator already voted", async function () {
      await votingContract.connect(addr1).vote(0);
      await expect(
        votingContract.connect(addr1).delegate(addr2.address)
      ).to.be.revertedWith("You already voted.");
    });
  });

  describe("Timed Voting Window Enforcement", function () {
    it("Should revert votes after voting window closes", async function () {
      await votingContract.giveRightToVote(addr1.address);

      // Fast forward EVM time by 61 minutes
      await network.provider.send("evm_increaseTime", [61 * 60]);
      await network.provider.send("evm_mine");

      await expect(
        votingContract.connect(addr1).vote(0)
      ).to.be.revertedWith("Voting window has closed.");
    });
  });

  describe("Dynamic Tallying & Winning Proposal", function () {
    it("Should correctly compute the winning proposal index and name", async function () {
      await votingContract.giveRightToVote(addr1.address);
      await votingContract.giveRightToVote(addr2.address);
      await votingContract.giveRightToVote(addr3.address);

      // Vote counts:
      // Chairperson (weight 1) -> Proposal 1
      // addr1 (weight 1) -> Proposal 1
      // addr2 (weight 1) -> Proposal 0
      // addr3 (weight 1) -> Proposal 1
      await votingContract.vote(1);
      await votingContract.connect(addr1).vote(1);
      await votingContract.connect(addr2).vote(0);
      await votingContract.connect(addr3).vote(1);

      expect(await votingContract.winningProposal()).to.equal(1n);

      const winnerBytes32 = await votingContract.winnerName();
      expect(ethers.decodeBytes32String(winnerBytes32)).to.equal("Proposal Beta");
    });

    it("Should fetch all proposals in batch with getAllProposals()", async function () {
      await votingContract.vote(2);
      const [names, voteCounts] = await votingContract.getAllProposals();

      expect(names.length).to.equal(3);
      expect(ethers.decodeBytes32String(names[2])).to.equal("Proposal Gamma");
      expect(voteCounts[2]).to.equal(1n);
    });
  });
});
