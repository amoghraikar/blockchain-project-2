/**
 * DAO Governance Interface (Swiss/Linear Minimalist UX)
 */

const ACCOUNTS = [
  { address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266", label: "0xf39F...2266 (Chairperson)" },
  { address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", label: "0x7099...79C8 (Voter A)" },
  { address: "0x3C44CdD05a569563714619301D12668700071B26", label: "0x3C44...1B26 (Voter B)" },
  { address: "0x90F79bf6EB2c4f8080653020366430B01557823B", label: "0x90F7...823B (Voter C)" },
  { address: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65", label: "0x15d3...6A65 (Voter D)" },
];

class GovernanceState {
  constructor() {
    this.chairperson = ACCOUNTS[0].address;
    this.proposals = [
      { id: 0, name: "Proposal Alpha: Quantum Ledger Security", voteCount: 1 },
      { id: 1, name: "Proposal Beta: Zero-Knowledge Privacy Protocol", voteCount: 2 },
      { id: 2, name: "Proposal Gamma: Cross-Chain Interoperability Hub", voteCount: 1 },
      { id: 3, name: "Proposal Delta: On-Chain Treasury DAO", voteCount: 0 }
    ];

    this.voters = {
      [ACCOUNTS[0].address]: { weight: 1, voted: true, delegate: null, vote: 1 },
      [ACCOUNTS[1].address]: { weight: 1, voted: true, delegate: null, vote: 1 },
      [ACCOUNTS[2].address]: { weight: 1, voted: true, delegate: null, vote: 0 },
      [ACCOUNTS[3].address]: { weight: 1, voted: false, delegate: null, vote: null },
      [ACCOUNTS[4].address]: { weight: 0, voted: false, delegate: null, vote: null }
    };

    this.activeAccount = ACCOUNTS[0].address;
    this.votingEndTime = Date.now() + 24 * 60 * 60 * 1000;
  }

  getVoter(addr) {
    if (!this.voters[addr]) {
      this.voters[addr] = { weight: 0, voted: false, delegate: null, vote: null };
    }
    return this.voters[addr];
  }

  giveRightToVote(addr) {
    const voter = this.getVoter(addr);
    if (voter.voted) throw new Error("Voter already voted or delegated.");
    if (voter.weight > 0) throw new Error("Voter already has voting rights.");

    voter.weight = 1;
    return true;
  }

  vote(proposalId) {
    const sender = this.getVoter(this.activeAccount);
    if (sender.weight === 0) throw new Error("Has no right to vote.");
    if (sender.voted) throw new Error("Already voted.");
    if (proposalId < 0 || proposalId >= this.proposals.length) throw new Error("Invalid proposal index.");

    sender.voted = true;
    sender.vote = proposalId;
    this.proposals[proposalId].voteCount += sender.weight;
    return true;
  }

  delegate(toAddr) {
    const sender = this.getVoter(this.activeAccount);
    if (sender.weight === 0) throw new Error("Has no right to vote.");
    if (sender.voted) throw new Error("You already voted.");
    if (toAddr.toLowerCase() === this.activeAccount.toLowerCase()) throw new Error("Self-delegation is disallowed.");

    let currTo = toAddr;
    while (this.voters[currTo] && this.voters[currTo].delegate) {
      currTo = this.voters[currTo].delegate;
      if (currTo.toLowerCase() === this.activeAccount.toLowerCase()) {
        throw new Error("Found loop in delegation (A -> B -> A).");
      }
    }

    const delegatee = this.getVoter(currTo);
    if (delegatee.weight === 0) throw new Error("Delegate has no right to vote.");

    sender.voted = true;
    sender.delegate = currTo;

    if (delegatee.voted) {
      this.proposals[delegatee.vote].voteCount += sender.weight;
    } else {
      delegatee.weight += sender.weight;
    }
    return true;
  }

  getWinningProposal() {
    let maxVotes = -1;
    let winner = this.proposals[0];
    for (const p of this.proposals) {
      if (p.voteCount > maxVotes) {
        maxVotes = p.voteCount;
        winner = p;
      }
    }
    return winner;
  }

  getTotalVotes() {
    return this.proposals.reduce((sum, p) => sum + p.voteCount, 0);
  }
}

const governanceApp = {
  state: new GovernanceState(),

  init() {
    this.populateAccountsDropdown();
    this.bindEvents();
    this.render();
    this.startTimer();
  },

  populateAccountsDropdown() {
    const select = document.getElementById("accountSelect");
    select.innerHTML = "";
    ACCOUNTS.forEach((acc) => {
      const opt = document.createElement("option");
      opt.value = acc.address;
      opt.textContent = acc.label;
      select.appendChild(opt);
    });
    select.value = this.state.activeAccount;
  },

  bindEvents() {
    // Account change
    document.getElementById("accountSelect").addEventListener("change", (e) => {
      this.state.activeAccount = e.target.value;
      this.log(`Signer switched to ${this.shortAddr(e.target.value)}`, "info");
      this.render();
    });

    // Tab switching
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));

        btn.classList.add("active");
        const tabId = btn.getAttribute("data-tab");
        document.getElementById(`tab-${tabId}`).classList.add("active");
      });
    });

    // Chairperson Grant Form
    document.getElementById("grantForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("voterInput");
      const addr = input.value.trim();

      try {
        if (this.state.activeAccount.toLowerCase() !== this.state.chairperson.toLowerCase()) {
          throw new Error("Only chairperson can perform this action.");
        }
        this.state.giveRightToVote(addr);
        this.log(`giveRightToVote: Authorized ${this.shortAddr(addr)} with weight = 1`, "success");
        input.value = "";
        this.render();
      } catch (err) {
        this.log(`Reverted: ${err.message}`, "error");
      }
    });

    // Preset Buttons
    document.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-preset");
        const map = { addr1: ACCOUNTS[1].address, addr2: ACCOUNTS[2].address, addr3: ACCOUNTS[3].address };
        document.getElementById("voterInput").value = map[key];
      });
    });

    // Delegation Form
    document.getElementById("delegationForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const toAddr = document.getElementById("delegateSelect").value;

      try {
        this.state.delegate(toAddr);
        this.log(`VoteDelegated: ${this.shortAddr(this.state.activeAccount)} -> ${this.shortAddr(toAddr)}`, "success");
        this.render();
      } catch (err) {
        this.log(`Delegation Reverted: ${err.message}`, "error");
      }
    });

    // Clear Audit Logs
    document.getElementById("clearAuditLogs").addEventListener("click", () => {
      document.getElementById("auditTerminal").innerHTML = "";
    });
  },

  render() {
    const active = this.state.getVoter(this.state.activeAccount);
    const isChair = this.state.activeAccount.toLowerCase() === this.state.chairperson.toLowerCase();

    // Summary Bar
    document.getElementById("roleBadge").textContent = isChair ? "Chairperson" : "Voter";
    document.getElementById("adminTag").style.display = isChair ? "inline-block" : "none";
    document.getElementById("chairpersonTabBtn").style.display = isChair ? "flex" : "none";

    document.getElementById("weightDisplay").textContent = `${active.weight} Vote${active.weight !== 1 ? "s" : ""}`;
    document.getElementById("votedStatusDisplay").textContent = active.voted ? (active.delegate ? "Delegated" : "Voted") : (active.weight > 0 ? "Eligible" : "Unauthorized");

    // Leading Proposal Banner
    const winner = this.state.getWinningProposal();
    const totalVotes = this.state.getTotalVotes();
    document.getElementById("leadingTitle").textContent = winner.name;
    const pct = totalVotes > 0 ? ((winner.voteCount / totalVotes) * 100).toFixed(1) : "0.0";
    document.getElementById("leadingSubtitle").textContent = `Leading with ${winner.voteCount} vote${winner.voteCount !== 1 ? "s" : ""} (${pct}% of cast votes)`;
    document.getElementById("leadingVoteCount").textContent = winner.voteCount;

    // Render Proposals List
    const proposalsContainer = document.getElementById("proposalsList");
    proposalsContainer.innerHTML = "";

    this.state.proposals.forEach((p) => {
      const row = document.createElement("div");
      row.className = "proposal-row";
      const pPct = totalVotes > 0 ? ((p.voteCount / totalVotes) * 100).toFixed(1) : "0.0";

      row.innerHTML = `
        <div class="row-info">
          <h4>${p.name}</h4>
          <div class="row-meta">Proposal Index #${p.id}</div>
        </div>
        <div class="vote-bar-wrapper">
          <div class="vote-stats">
            <span>${p.voteCount} Votes</span>
            <span>${pPct}%</span>
          </div>
          <div class="vote-bar-outer">
            <div class="vote-bar-inner" style="width: ${pPct}%;"></div>
          </div>
        </div>
        <div class="text-right">
          <button class="btn ${active.voted || active.weight === 0 ? "btn-ghost" : "btn-black"} btn-sm"
                  ${active.voted || active.weight === 0 ? "disabled" : ""}
                  onclick="governanceApp.castVote(${p.id})">
            ${active.voted ? (active.vote === p.id ? "✓ Voted" : "Cast") : (active.weight > 0 ? "Vote" : "Unauthorized")}
          </button>
        </div>
      `;
      proposalsContainer.appendChild(row);
    });

    // Render Delegate Select
    const delegateSelect = document.getElementById("delegateSelect");
    delegateSelect.innerHTML = "";
    Object.keys(this.state.voters).forEach((addr) => {
      if (addr.toLowerCase() !== this.state.activeAccount.toLowerCase()) {
        const opt = document.createElement("option");
        opt.value = addr;
        const v = this.state.voters[addr];
        opt.textContent = `${this.shortAddr(addr)} — Weight: ${v.weight} ${v.voted ? "(Voted)" : ""}`;
        delegateSelect.appendChild(opt);
      }
    });

    const confirmDelegateBtn = document.getElementById("confirmDelegateBtn");
    confirmDelegateBtn.disabled = active.voted || active.weight === 0;

    // Render Voter Table
    const tableBody = document.getElementById("voterTableBody");
    tableBody.innerHTML = "";
    Object.keys(this.state.voters).forEach((addr) => {
      const v = this.state.voters[addr];
      const tr = document.createElement("tr");
      let statusText = "Eligible";
      if (v.voted) {
        statusText = v.delegate ? "Delegated" : `Voted P#${v.vote}`;
      } else if (v.weight === 0) {
        statusText = "Unauthorized";
      }

      tr.innerHTML = `
        <td>${this.shortAddr(addr)} ${addr.toLowerCase() === this.state.chairperson.toLowerCase() ? "(Chair)" : ""}</td>
        <td>${v.weight}</td>
        <td>${statusText}</td>
        <td>${v.delegate ? this.shortAddr(v.delegate) : "—"}</td>
      `;
      tableBody.appendChild(tr);
    });
  },

  castVote(proposalId) {
    try {
      this.state.vote(proposalId);
      const prop = this.state.proposals[proposalId];
      this.log(`VoteCast: ${this.shortAddr(this.state.activeAccount)} voted for "${prop.name}"`, "success");
      this.render();
    } catch (err) {
      this.log(`Vote Reverted: ${err.message}`, "error");
    }
  },

  log(msg, type = "info") {
    const term = document.getElementById("auditTerminal");
    const now = new Date();
    const timeStr = now.toTimeString().split(" ")[0];
    const line = document.createElement("div");
    line.className = `term-line ${type}`;
    line.textContent = `[${timeStr}] ${msg}`;
    term.appendChild(line);
    term.scrollTop = term.scrollHeight;
  },

  startTimer() {
    setInterval(() => {
      const diff = this.state.votingEndTime - Date.now();
      if (diff <= 0) {
        document.getElementById("countdownClock").textContent = "00:00:00 (CLOSED)";
      } else {
        const hrs = String(Math.floor(diff / (1000 * 60 * 60))).padStart(2, '0');
        const mins = String(Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))).padStart(2, '0');
        const secs = String(Math.floor((diff % (1000 * 60)) / 1000)).padStart(2, '0');
        document.getElementById("countdownClock").textContent = `${hrs}:${mins}:${secs}`;
      }
    }, 1000);
  },

  shortAddr(addr) {
    if (!addr) return "";
    return `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}`;
  }
};

window.addEventListener("DOMContentLoaded", () => {
  governanceApp.init();
});
