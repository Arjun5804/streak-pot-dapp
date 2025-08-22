"use client";

import { useEffect, useState } from "react";
import { ethers } from "ethers";
import { getProvider, getContract } from "../../lib/contract";
import ChallengeCard from "../../components/ChallengeCard";

export default function Home() {
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [contract, setContract] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [pendingWithdrawal, setPendingWithdrawal] = useState("0");
  const [loading, setLoading] = useState(false);

  async function connectWallet() {
    try {
      const provider = await getProvider();
      const s = await provider.getSigner();
      const addr = await s.getAddress();
      const c = await getContract(s);
      setSigner(s);
      setAccount(addr);
      setContract(c);
    } catch (err) {
      console.error(err);
      alert("Failed to connect wallet.");
    }
  }
  
  useEffect(() => {
      if(contract && account) {
          loadChallenges();
          checkPendingWithdrawals();
      }
  }, [contract, account]);

  async function createChallengeHandler(e) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.target);
    try {
      const dayDuration = Number(form.get("dayDuration"));
      const numDays = Number(form.get("numDays"));
      const stake = ethers.parseEther(form.get("stake") || "0");
      const startDelay = Number(form.get("startDelay")) || 5;

      const startTime = Math.floor(Date.now() / 1000) + startDelay;
      const tx = await contract.createChallenge(startTime, dayDuration, numDays, stake);
      await tx.wait();
      alert("Challenge created! Refreshing list...");
      loadChallenges();
    } catch (err) {
      console.error(err);
      alert(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function checkPendingWithdrawals() {
      if(!contract || !account) return;
      const amount = await contract.pendingWithdrawals(account);
      setPendingWithdrawal(ethers.formatEther(amount));
  }
  
  async function withdraw() {
    setLoading(true);
    try {
        const tx = await contract.withdraw();
        await tx.wait();
        alert("Withdrawal successful!");
        checkPendingWithdrawals();
    } catch(err) {
        console.error(err);
        alert(`Error: ${err.message}`);
    } finally {
        setLoading(false);
    }
  }

  async function loadChallenges() {
    if(!contract) return;
    const arr = [];
    const nextId = await contract.nextChallengeId();
    for (let i = 0; i < nextId; i++) {
      try {
        const info = await contract.getChallengeBasic(i);
        const [creator, stake, startTime, dayDuration, numDays, finalized, participantsCount] = info;
        arr.push({ id: i, creator, stake, startTime, dayDuration, numDays, finalized, participantsCount });
      } catch (e) {
        console.error(`Could not fetch challenge ${i}`, e);
        break;
      }
    }
    setChallenges(arr.reverse()); // Show newest first
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans">
      <nav className="flex justify-between items-center p-4 border-b border-gray-700">
        <h1 className="text-2xl font-bold text-indigo-400">StreakPot</h1>
        {!account ? (
          <button onClick={connectWallet} className="bg-indigo-500 hover:bg-indigo-600 px-4 py-2 rounded-lg font-semibold">
            Connect Wallet
          </button>
        ) : (
          <div className="flex items-center space-x-4">
             {parseFloat(pendingWithdrawal) > 0 && (
                <div className="flex items-center space-x-2">
                    <span className="font-mono bg-green-900/50 text-green-300 px-3 py-1 rounded">
                        {pendingWithdrawal} ETH to withdraw
                    </span>
                    <button onClick={withdraw} disabled={loading} className="bg-green-500 hover:bg-green-600 px-4 py-2 rounded-lg font-semibold disabled:opacity-50">
                        {loading ? "Withdrawing..." : "Withdraw"}
                    </button>
                </div>
             )}
            <div className="text-sm font-mono bg-gray-800 px-3 py-2 rounded-lg">{`${account.slice(0,6)}...${account.slice(-4)}`}</div>
          </div>
        )}
      </nav>

      <main className="p-8 max-w-7xl mx-auto">
        {!account ? (
          <div className="text-center mt-32">
            <h2 className="text-4xl font-bold">Incentivize consistent behavior with blockchain fairness.</h2>
            <p className="mt-4 text-gray-400">Connect your wallet to create or join a challenge.</p>
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="md:col-span-1 bg-gray-800 p-6 rounded-xl border border-gray-700">
                <h2 className="text-xl font-bold mb-4">Create New Challenge</h2>
                <form onSubmit={createChallengeHandler} className="space-y-4">
                  <input required name="stake" placeholder="Stake (ETH) e.g. 0.01" className="w-full bg-gray-900 p-2 rounded border border-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <input required name="dayDuration" placeholder="Day Duration (seconds) e.g. 30" className="w-full bg-gray-900 p-2 rounded border border-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <input required name="numDays" placeholder="Number of Days e.g. 3" className="w-full bg-gray-900 p-2 rounded border border-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <input name="startDelay" placeholder="Start Delay (secs, optional)" className="w-full bg-gray-900 p-2 rounded border border-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <button type="submit" disabled={loading} className="w-full bg-indigo-500 hover:bg-indigo-600 py-2 rounded-lg font-semibold disabled:opacity-50">
                    {loading ? "Creating..." : "Create Challenge"}
                  </button>
                </form>
              </div>

              <div className="md:col-span-2">
                 <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-bold">Available Challenges</h2>
                    <button onClick={loadChallenges} className="text-indigo-400 hover:text-indigo-300">Refresh List</button>
                 </div>
                <div className="space-y-4">
                  {challenges.map((c) => (
                    <ChallengeCard key={c.id} challenge={c} contract={contract} account={account} setLoading={setLoading} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}