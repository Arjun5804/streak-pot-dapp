import { useState, useEffect } from 'react';
import { ethers } from 'ethers';

export default function ChallengeCard({ challenge, contract, account, setLoading }) {
    const [participantInfo, setParticipantInfo] = useState(null);
    const [countdown, setCountdown] = useState("");
    const [status, setStatus] = useState("");

    const { id, creator, stake, startTime, dayDuration, numDays, finalized, participantsCount } = challenge;
    const pot = stake * participantsCount;

    const fetchParticipantInfo = async () => {
        if (contract && account) {
            const info = await contract.getParticipantInfo(id, account);
            setParticipantInfo({ joined: info[0], checkedCount: Number(info[1]) });
        }
    };

    useEffect(() => {
        fetchParticipantInfo();
        const interval = setInterval(() => {
            updateStatusAndTime();
        }, 1000);
        return () => clearInterval(interval);
    }, [contract, account, challenge]);

    const updateStatusAndTime = () => {
        const now = Math.floor(Date.now() / 1000);
        const sTime = Number(startTime);
        const dDuration = Number(dayDuration);
        const nDays = Number(numDays);
        const endTime = sTime + dDuration * nDays;

        if (finalized) {
            setStatus("Finalized");
            setCountdown("Challenge has ended.");
            return;
        }
        if (now < sTime) {
            setStatus("Not Started");
            setCountdown(`Starts in: ${formatDuration(sTime - now)}`);
        } else if (now >= endTime) {
            setStatus("Ended (Awaiting Finalization)");
            setCountdown("Challenge has concluded.");
        } else {
            const currentDay = Math.floor((now - sTime) / dDuration);
            const nextCheckInTime = sTime + (currentDay + 1) * dDuration;
            setStatus(`Active (Day ${currentDay + 1}/${nDays})`);
            setCountdown(`Next check-in closes in: ${formatDuration(nextCheckInTime - now)}`);
        }
    };
    
    const formatDuration = (totalSeconds) => {
        const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
        const s = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
        return `${h}:${m}:${s}`;
    }

    const handleAction = async (action) => {
        setLoading(true);
        try {
            let tx;
            switch(action) {
                case 'join':
                    tx = await contract.joinChallenge(id, { value: stake });
                    break;
                case 'checkIn':
                    tx = await contract.checkIn(id);
                    break;
                case 'finalize':
                    tx = await contract.finalizeChallenge(id);
                    break;
            }
            await tx.wait();
            alert(`Action '${action}' successful!`);
            fetchParticipantInfo(); // Refresh info
        } catch (err) {
            console.error(err);
            alert(`Error: ${err.data?.message || err.message}`);
        } finally {
            setLoading(false);
        }
    }
    
    const isJoinable = !finalized && Date.now()/1000 < Number(startTime) && !participantInfo?.joined;
    const isCheckinable = !finalized && Date.now()/1000 >= Number(startTime) && Date.now()/1000 < Number(startTime) + Number(dayDuration)*Number(numDays) && participantInfo?.joined;
    const isFinalizable = !finalized && Date.now()/1000 >= Number(startTime) + Number(dayDuration)*Number(numDays);

    return (
        <div className="bg-gray-800 p-4 rounded-lg border border-gray-700">
            <div className="flex justify-between items-start">
                <div>
                    <h3 className="font-bold text-lg">Challenge #{Number(id)}</h3>
                    <p className="text-xs text-gray-400 font-mono">Creator: {creator.slice(0,6)}...{creator.slice(-4)}</p>
                </div>
                <div className={`px-2 py-1 text-xs rounded font-semibold ${finalized ? 'bg-red-500/20 text-red-300' : 'bg-green-500/20 text-green-300'}`}>
                    {status}
                </div>
            </div>

            <div className="grid grid-cols-3 gap-4 my-4 text-center">
                <div>
                    <p className="text-gray-400 text-sm">Stake</p>
                    <p className="font-bold text-xl">{ethers.formatEther(stake)} ETH</p>
                </div>
                <div>
                    <p className="text-gray-400 text-sm">Total Pot</p>
                    <p className="font-bold text-xl text-indigo-400">{ethers.formatEther(pot)} ETH</p>
                </div>
                <div>
                    <p className="text-gray-400 text-sm">Participants</p>
                    <p className="font-bold text-xl">{Number(participantsCount)}</p>
                </div>
            </div>
            
            <div className="text-center bg-gray-900/50 p-2 rounded-lg mb-4">
                <p className="text-sm font-mono text-gray-300">{countdown}</p>
            </div>
            
            {participantInfo?.joined && (
                <div className="mb-4">
                    <p className="text-sm text-center mb-2">Your Progress: {participantInfo.checkedCount} / {Number(numDays)} days</p>
                    <div className="flex justify-center space-x-1">
                        {Array.from({ length: Number(numDays) }).map((_, i) => (
                            <div key={i} className={`w-6 h-6 rounded ${i < participantInfo.checkedCount ? 'bg-green-500' : 'bg-gray-600'}`}></div>
                        ))}
                    </div>
                </div>
            )}
            
            <div className="flex space-x-2">
                {isJoinable && <button onClick={() => handleAction('join')} className="flex-1 bg-blue-500 hover:bg-blue-600 p-2 rounded-lg font-semibold">Join</button>}
                {isCheckinable && <button onClick={() => handleAction('checkIn')} className="flex-1 bg-green-500 hover:bg-green-600 p-2 rounded-lg font-semibold">Check-In</button>}
                {isFinalizable && <button onClick={() => handleAction('finalize')} className="flex-1 bg-yellow-500 hover:bg-yellow-600 p-2 rounded-lg font-semibold">Finalize</button>}
            </div>
        </div>
    );
}