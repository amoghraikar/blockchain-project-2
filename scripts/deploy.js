const { ethers } = require("hardhat");

async function main() {
  console.log("--------------------------------------------------");
  console.log("Deploying Decentralized Voting System Smart Contract...");
  console.log("--------------------------------------------------");

  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH");

  const proposalNames = [
    "Proposal Alpha: Quantum Ledger Security",
    "Proposal Beta: Zero-Knowledge Privacy Protocol",
    "Proposal Gamma: Cross-Chain Interoperability Hub",
    "Proposal Delta: On-Chain Treasury DAO"
  ];

  const proposalBytes32 = proposalNames.map(name => 
    ethers.encodeBytes32String(name.substring(0, 31))
  );

  const durationInMinutes = 1440; // 24 hours

  const VotingFactory = await ethers.getContractFactory("Voting");
  const voting = await VotingFactory.deploy(proposalBytes32, durationInMinutes);

  await voting.waitForDeployment();
  const contractAddress = await voting.getAddress();

  console.log("\n[SUCCESS] Contract deployed successfully!");
  console.log("Contract Address:", contractAddress);
  console.log("Chairperson Address:", await voting.chairperson());
  console.log("Voting Duration:", durationInMinutes, "minutes");
  console.log("\nInitialized Proposals:");

  for (let i = 0; i < proposalNames.length; i++) {
    console.log(`  [${i}] ${proposalNames[i]}`);
  }

  console.log("--------------------------------------------------");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Error deploying contract:", error);
    process.exit(1);
  });
