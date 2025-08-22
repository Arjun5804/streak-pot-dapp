import { ethers } from "ethers";
// IMPORTANT: Paste the ABI you copy from the backend here
import StreakABI from "./StreakABI.json";

export const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;

export async function getProvider() {
  if (!window.ethereum) throw new Error("Please install MetaMask");
  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  return provider;
}

export async function getContract(signerOrProvider) {
  return new ethers.Contract(CONTRACT_ADDRESS, StreakABI.abi, signerOrProvider);
}