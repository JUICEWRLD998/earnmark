// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IdentityRegistry} from "./IdentityRegistry.sol";

/// @title ValidationRegistry
/// @notice Minimal ERC-8004 style validation registry. The agent owner asks a validator to check something;
///         the validator answers with a 0-100 response. Earnmark's attestor validates billers.
contract ValidationRegistry {
    struct Status {
        address validator;
        uint256 agentId;
        uint8 response;
        bytes32 responseHash;
        string tag;
        uint256 lastUpdate;
    }

    IdentityRegistry public immutable identityRegistry;
    mapping(bytes32 requestHash => Status) private _status;
    mapping(uint256 agentId => bytes32[]) private _requests;

    event ValidationRequest(address indexed validator, uint256 indexed agentId, string requestURI, bytes32 indexed requestHash);
    event ValidationResponse(address indexed validator, uint256 indexed agentId, bytes32 indexed requestHash, uint8 response, string responseURI, bytes32 responseHash, string tag);

    error NotAgentOwner();
    error UnknownRequest();
    error NotValidator();
    error BadResponse();
    error RequestExists();

    constructor(IdentityRegistry id) {
        identityRegistry = id;
    }

    function validationRequest(address validator, uint256 agentId, string calldata requestURI, bytes32 requestHash) external {
        if (identityRegistry.ownerOf(agentId) != msg.sender) revert NotAgentOwner();
        if (_status[requestHash].validator != address(0)) revert RequestExists();
        _status[requestHash] = Status(validator, agentId, 0, bytes32(0), "", 0);
        _requests[agentId].push(requestHash);
        emit ValidationRequest(validator, agentId, requestURI, requestHash);
    }

    function validationResponse(bytes32 requestHash, uint8 response, string calldata responseURI, bytes32 responseHash, string calldata tag) external {
        Status storage s = _status[requestHash];
        if (s.validator == address(0)) revert UnknownRequest();
        if (s.validator != msg.sender) revert NotValidator();
        if (response > 100) revert BadResponse();
        s.response = response;
        s.responseHash = responseHash;
        s.tag = tag;
        s.lastUpdate = block.timestamp;
        emit ValidationResponse(msg.sender, s.agentId, requestHash, response, responseURI, responseHash, tag);
    }

    function getValidationStatus(bytes32 requestHash) external view returns (address validator, uint256 agentId, uint8 response, bytes32 responseHash, string memory tag, uint256 lastUpdate) {
        Status storage s = _status[requestHash];
        if (s.validator == address(0)) revert UnknownRequest();
        return (s.validator, s.agentId, s.response, s.responseHash, s.tag, s.lastUpdate);
    }

    /// @notice Count and average response of answered requests for `agentId` from the listed validators.
    ///         An empty `tag` matches any tag.
    function getSummary(uint256 agentId, address[] calldata validators, string calldata tag) external view returns (uint64 count, uint8 avgResponse) {
        bytes32[] storage reqs = _requests[agentId];
        bytes32 tagHash = keccak256(bytes(tag));
        uint256 total;
        for (uint256 i = 0; i < reqs.length; i++) {
            Status storage s = _status[reqs[i]];
            if (s.lastUpdate == 0) continue;
            if (bytes(tag).length != 0 && keccak256(bytes(s.tag)) != tagHash) continue;
            bool ok = validators.length == 0;
            for (uint256 j = 0; j < validators.length && !ok; j++) ok = validators[j] == s.validator;
            if (!ok) continue;
            count++;
            total += s.response;
        }
        if (count > 0) avgResponse = uint8(total / count);
    }
}
