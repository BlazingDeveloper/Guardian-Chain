import { ethers } from "ethers";
import fs from "fs";
import path from "path";

async function main() {
  const provider = new ethers.JsonRpcProvider(
    "https://eth-sepolia.g.alchemy.com/v2/REMOVED"
  );

  const wallet = new ethers.Wallet("REMOVED", provider);

  console.log("Deploying with account:", wallet.address);

  // Load compiled contracts
  const cleanArtifact = JSON.parse(
    fs.readFileSync("./artifacts/contracts/CleanToken.sol/CleanToken.json")
  );

  const rugArtifact = JSON.parse(
    fs.readFileSync("./artifacts/contracts/RugToken.sol/RugToken.json")
  );

  const malArtifact = JSON.parse(
    fs.readFileSync("./artifacts/contracts/MaliciousContract.sol/MaliciousContract.json")
  );

  const CleanFactory = new ethers.ContractFactory(
    cleanArtifact.abi,
    cleanArtifact.bytecode,
    wallet
  );

  const clean = await CleanFactory.deploy();
  await clean.waitForDeployment();

  const RugFactory = new ethers.ContractFactory(
    rugArtifact.abi,
    rugArtifact.bytecode,
    wallet
  );

  const rug = await RugFactory.deploy();
  await rug.waitForDeployment();

  const MalFactory = new ethers.ContractFactory(
    malArtifact.abi,
    malArtifact.bytecode,
    wallet
  );

  const mal = await MalFactory.deploy();
  await mal.waitForDeployment();

  console.log("Clean:", await clean.getAddress());
  console.log("Rug:", await rug.getAddress());
  console.log("Malicious:", await mal.getAddress());
}

main().catch(console.error);