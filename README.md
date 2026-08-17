# Decentralized Voting System (Project 2)

An automated, transparent, and tamper-proof on-chain voting protocol implemented on Ethereum using Solidity, Hardhat, and a modern Web3 dashboard interface.

---

## 🏛️ Architectural Overview

### 1. Traditional vs. Decentralized Governance
- **Traditional Electronic Voting**: Relies on centralized servers and trusted third parties, introducing single points of failure, opacity, and vulnerability to database manipulation.
- **Decentralized Smart Contracts**: Leverages fault-tolerant nodes, the Ethereum Virtual Machine (EVM), and cryptographic hashing to replace trust with a fully verifiable, immutable public ledger.

### 2. Smart Contract Data Structures
- **`Voter` Struct**:
  - `uint256 weight`: Accumulated vote weight (granted by chairperson or delegated by peers).
  - `bool voted`: Flag preventing double voting or voting after delegating.
  - `address delegate`: Address to which voting weight was delegated.
  - `uint256 vote`: Proposal index voted for.
- **`Proposal` Struct**:
  - `bytes32 name`: Proposal title stored efficiently as 32-byte hash/string.
  - `uint256 voteCount`: Total accumulated votes.
- **Cryptographic Mapping Ledger**:
  - `mapping(address => Voter) public voters`: Provides $O(1)$ constant-time lookup of any voter state on-chain.

---

## 🔒 EVM Control Flow & Security Features

1. **Absolute Reverts (`require`)**:
   - Compares standard `if/else` branching (which continues execution and consumes gas) with `require()` statements that immediately stop execution, revert state changes, and refund remaining gas to the caller upon invalid operations.
2. **Checks-Effects-Interactions (CEI) Pattern**:
   - Strict ordering enforced: validate inputs -> update internal contract state (`sender.voted = true`) -> emit events & interact externally. Prevents reentrancy and race conditions.
3. **Delegation Loop Prevention**:
   - Traverses delegation chains with `while (voters[to].delegate != address(0))` and detects circular delegation ($A \to B \to A$), reverting immediately to prevent infinite gas loops.
4. **Timed Voting Window**:
   - Time-bound voting period governed by `votingStartTime` and `votingEndTime` with modifiers `onlyDuringVoting`.
5. **Algorithmic Efficiency ($O(n)$)**:
   - Dynamic dynamic tallying iterates through proposals array ($O(n)$ where $n$ is proposal count). Bounded proposal initialization ensures execution remains safely below block gas limits.

---

## 🧪 Automated Test Suite (23 Passing Tests)

The test suite in [`test/Voting.test.js`](file:///Users/zeus/Documents/decodelabs-blockchain-project-2/test/Voting.test.js) validates:
- **Deployment & Initialization**: Deployer set as chairperson with initial weight 1, proposals populated correctly.
- **Voter Authorization**: Chairperson granting rights; reverting non-chairperson or duplicate grants.
- **Direct Voting & Double-Voting Protection**: Casting votes, updating proposal counts, preventing double-voting.
- **Vote Delegation**: Transitive delegation ($A \to B \to C$), delegating to voted users, blocking self-delegation and circular loops ($A \to B \to A$).
- **Timed Windows**: Reverting votes cast outside the valid time window.
- **Dynamic Tallying**: Accurately calculating `winningProposal()` index and `winnerName()`.

To run tests:
```bash
npx hardhat test
```

---

## 🚀 Deployment

To deploy the smart contract to local or testnet network:
```bash
npx hardhat run scripts/deploy.js
```

---

## 🖥️ Web Interface

A modern glassmorphic dashboard (`index.html`, `styles.css`, `app.js`) is included.

Features:
- **Chairperson Control Panel**: Authorize new voters.
- **Delegation Interface**: Select delegates with real-time loop detection.
- **Live Proposals Grid**: Dynamic percentage progress bars for proposal votes.
- **Winner Announcement Card**: Live calculation of leading proposal.
- **On-Chain Event Log**: Real-time record of all protocol transactions.

To run locally:
```bash
# If port 8085 is in use, use another port such as 8086 or kill the process using port 8085
python3 -m http.server 8086
```
Then open `http://localhost:8086` in your browser (or `http://localhost:8085` if server is already running).

