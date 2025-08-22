const hre = require("hardhat");

async function main() {
  const streakPot = await hre.ethers.deployContract("StreakPot");
  await streakPot.waitForDeployment();
  console.log("StreakPot deployed to:", streakPot.target);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});