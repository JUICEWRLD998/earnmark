// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IdentityRegistry} from "./IdentityRegistry.sol";

/// @title ReputationRegistry
/// @notice Minimal ERC-8004 style reputation registry. A client gives signed-number feedback about an agent.
///         The agent's own owner cannot rate itself.
contract ReputationRegistry {
    IdentityRegistry public immutable identityRegistry;
    mapping(uint256 agentId => uint64) public feedbackCount;
    mapping(uint256 agentId => int256) public feedbackSum;

    event NewFeedback(uint256 indexed agentId, address indexed client, int128 value, uint8 valueDecimals, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash);

    error SelfFeedback();

    constructor(IdentityRegistry id) {
        identityRegistry = id;
    }

    function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string calldata tag1, string calldata tag2, string calldata endpoint, string calldata feedbackURI, bytes32 feedbackHash) external {
        if (identityRegistry.ownerOf(agentId) == msg.sender) revert SelfFeedback();
        feedbackCount[agentId] += 1;
        feedbackSum[agentId] += value;
        emit NewFeedback(agentId, msg.sender, value, valueDecimals, tag1, tag2, endpoint, feedbackURI, feedbackHash);
    }

    function getSummary(uint256 agentId) external view returns (uint64 count, int256 sum) {
        return (feedbackCount[agentId], feedbackSum[agentId]);
    }
}
