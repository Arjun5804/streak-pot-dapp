// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

/// @title StreakPot - multi-challenge streak pot with pull-payments
/// @notice Create streak challenges; participants deposit stake; must check in each "day"; winners withdraw their share after finalize.
contract StreakPot {
    struct Participant {
        bool joined;
        uint256 checkedCount; // how many sequential days this participant checked-in
    }

    struct Challenge {
        uint256 id;
        address creator;
        uint256 stake;       // stake per-participant (in wei)
        uint256 startTime;   // unix timestamp when challenge starts
        uint256 dayDuration; // length of one "day" in seconds (for demo, small number)
        uint256 numDays;     // number of days required to win
        bool finalized;
        address[] participantsList;
        mapping(address => Participant) participants;
    }

    mapping(uint256 => Challenge) private challenges;
    uint256 public nextChallengeId;

    // payouts stored here (withdraw pattern)
    mapping(address => uint256) public pendingWithdrawals;

    event ChallengeCreated(
        uint256 indexed id,
        address indexed creator,
        uint256 stake,
        uint256 startTime,
        uint256 dayDuration,
        uint256 numDays
    );

    event Joined(uint256 indexed id, address indexed who);
    event CheckedIn(uint256 indexed id, address indexed who, uint256 dayIndex);
    event Finalized(uint256 indexed id, uint256 winners, uint256 pot);
    event Withdrawn(address indexed who, uint256 amount);

    /// @notice create a new challenge
    /// @param _startTime unix timestamp when the challenge begins
    /// @param _dayDuration seconds per "day" (use small number for demo)
    /// @param _numDays required consecutive days to win
    /// @param _stake stake amount per participant in wei
    function createChallenge(
        uint256 _startTime,
        uint256 _dayDuration,
        uint256 _numDays,
        uint256 _stake
    ) external returns (uint256) {
        require(_numDays > 0, "numDays>0");
        require(_dayDuration > 0, "dayDuration>0");
        require(_stake > 0, "stake>0");
        require(_startTime > block.timestamp, "start in future");

        uint256 id = nextChallengeId++;
        Challenge storage ch = challenges[id];
        ch.id = id;
        ch.creator = msg.sender;
        ch.stake = _stake;
        ch.startTime = _startTime;
        ch.dayDuration = _dayDuration;
        ch.numDays = _numDays;
        ch.finalized = false;

        emit ChallengeCreated(id, msg.sender, _stake, _startTime, _dayDuration, _numDays);
        return id;
    }

    /// @notice join a created challenge by sending exactly stake wei
    function joinChallenge(uint256 id) external payable {
        Challenge storage ch = challenges[id];
        require(ch.stake > 0, "no such challenge");
        require(block.timestamp < ch.startTime, "already started");
        require(msg.value == ch.stake, "wrong stake value");

        Participant storage p = ch.participants[msg.sender];
        require(!p.joined, "already joined");

        p.joined = true;
        p.checkedCount = 0;
        ch.participantsList.push(msg.sender);

        emit Joined(id, msg.sender);
    }

    /// @notice called by participant to check in for the current day window
    function checkIn(uint256 id) external {
        Challenge storage ch = challenges[id];
        require(ch.stake > 0, "no such challenge");
        require(block.timestamp >= ch.startTime, "not started");
        require(block.timestamp < ch.startTime + ch.dayDuration * ch.numDays, "ended");

        Participant storage p = ch.participants[msg.sender];
        require(p.joined, "not joined");

        uint256 currentDay = (block.timestamp - ch.startTime) / ch.dayDuration;
        require(currentDay < ch.numDays, "no active day");
        // To enforce consecutive check-ins, participant's checkedCount must equal currentDay
        // i.e., they must check day 0, then day 1, etc. They cannot "catch up".
        require(p.checkedCount == currentDay, "missed or already checked");

        p.checkedCount += 1;

        emit CheckedIn(id, msg.sender, currentDay);
    }

    /// @notice finalize challenge after end; compute winners and populate pendingWithdrawals
    function finalizeChallenge(uint256 id) external {
        Challenge storage ch = challenges[id];
        require(ch.stake > 0, "no such challenge");
        require(!ch.finalized, "already finalized");
        require(block.timestamp >= ch.startTime + ch.dayDuration * ch.numDays, "not ended");

        uint256 totalParticipants = ch.participantsList.length;
        uint256 winners = 0;

        for (uint256 i = 0; i < totalParticipants; i++) {
            address addr = ch.participantsList[i];
            if (ch.participants[addr].checkedCount == ch.numDays) {
                winners++;
            }
        }

        uint256 pot = ch.stake * totalParticipants;

        if (winners == 0) {
            // no winners -> return pot to creator (as pending withdraw to avoid direct transfer)
            pendingWithdrawals[ch.creator] += pot;
        } else {
            uint256 share = pot / winners;
            for (uint256 i = 0; i < totalParticipants; i++) {
                address addr = ch.participantsList[i];
                if (ch.participants[addr].checkedCount == ch.numDays) {
                    pendingWithdrawals[addr] += share;
                }
            }
            // handle remainder (if any) due to integer division: give to creator
            uint256 distributed = share * winners;
            if (pot > distributed) {
                pendingWithdrawals[ch.creator] += (pot - distributed);
            }
        }

        ch.finalized = true;
        emit Finalized(id, winners, pot);
    }

    /// @notice withdraw your available balance
    function withdraw() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "no funds");
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    // ----- Views / helpers for frontend -----

    /// @notice basic immutable info (not including participant mapping)
    function getChallengeBasic(uint256 id)
        external
        view
        returns (
            address creator,
            uint256 stake,
            uint256 startTime,
            uint256 dayDuration,
            uint256 numDays,
            bool finalized,
            uint256 participantsCount
        )
    {
        Challenge storage ch = challenges[id];
        return (ch.creator, ch.stake, ch.startTime, ch.dayDuration, ch.numDays, ch.finalized, ch.participantsList.length);
    }

    /// @notice return participant info for a given user in challenge
    function getParticipantInfo(uint256 id, address who) external view returns (bool joined, uint256 checkedCount) {
        Challenge storage ch = challenges[id];
        Participant storage p = ch.participants[who];
        return (p.joined, p.checkedCount);
    }

    /// @notice read-only list of participants (addresses)
    function getParticipants(uint256 id) external view returns (address[] memory) {
        return challenges[id].participantsList;
    }

    // Allow contract to receive ETH (in case of mistakes)
    receive() external payable {}
}