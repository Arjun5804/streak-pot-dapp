const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("StreakPot local demo", function () {
  it("runs a full streak flow", async function () {
    const [owner, alice, bob, charlie] = await ethers.getSigners();
    const Streak = await ethers.getContractFactory("StreakPot");
    const s = await Streak.deploy();
    await s.waitForDeployment();

    const now = (await ethers.provider.getBlock('latest')).timestamp;
    const dayDuration = 30; // 30 seconds per "day" for demo
    const numDays = 3;
    const stake = ethers.parseEther("0.01"); // Correct Ethers v6 syntax

    // create challenge starts in 3 seconds
    const startTime = now + 3;
    await s.createChallenge(startTime, dayDuration, numDays, stake);
    const id = 0;

    // alice, bob join before start
    await s.connect(alice).joinChallenge(id, { value: stake });
    await s.connect(bob).joinChallenge(id, { value: stake });
    await s.connect(charlie).joinChallenge(id, { value: stake });

    // advance time to day0
    await ethers.provider.send("evm_increaseTime", [5]);
    await ethers.provider.send("evm_mine");

    // day 0: alice and bob check-in; charlie misses
    await s.connect(alice).checkIn(id);
    await s.connect(bob).checkIn(id);

    // advance to day1
    await ethers.provider.send("evm_increaseTime", [dayDuration]);
    await ethers.provider.send("evm_mine");

    // day1: alice checks in, bob misses
    await s.connect(alice).checkIn(id);
     
    // Day 2: Alice remembers to check-in
    await ethers.provider.send("evm_increaseTime", [dayDuration]);
    await ethers.provider.send("evm_mine");
    await s.connect(alice).checkIn(id);

    // advance to after end
    await ethers.provider.send("evm_increaseTime", [dayDuration * 2]);
    await ethers.provider.send("evm_mine");

    // finalize
    await s.finalizeChallenge(id);

    // only alice should have pending withdraw > 0
    const pA = await s.pendingWithdrawals(alice.address);
    const pB = await s.pendingWithdrawals(bob.address);
    const pC = await s.pendingWithdrawals(charlie.address);

    const totalPot = stake * 3n; // Using BigInt for multiplication
    
    expect(pA).to.equal(totalPot);
    expect(pB).to.equal(0);
    expect(pC).to.equal(0);
  });
});