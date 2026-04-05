async function main() {
  const CarbonCredit = await ethers.getContractFactory("CarbonCredit");
  const carbonCredit = await CarbonCredit.deploy();

  await carbonCredit.waitForDeployment();
  const address = await carbonCredit.getAddress();

  console.log("CarbonCredit deployed to:", address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
