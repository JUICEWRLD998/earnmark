// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IdentityRegistry
/// @notice Minimal ERC-8004 style identity registry: an agent (here, a biller) registers a URI and gets an id.
///         The agent wallet defaults to the registrant and can be changed by the owner.
///         Written for Earnmark because no canonical registry is deployed on Aevum.
contract IdentityRegistry {
    uint256 public nextAgentId = 1;
    mapping(uint256 => address) private _owner;
    mapping(uint256 => address) private _wallet;
    mapping(uint256 => string) private _uri;

    event Registered(uint256 indexed agentId, string agentURI, address indexed owner);
    event AgentWalletSet(uint256 indexed agentId, address indexed wallet);

    error NotOwner();
    error UnknownAgent();

    function register(string calldata agentURI) external returns (uint256 agentId) {
        agentId = nextAgentId++;
        _owner[agentId] = msg.sender;
        _wallet[agentId] = msg.sender;
        _uri[agentId] = agentURI;
        emit Registered(agentId, agentURI, msg.sender);
    }

    function setAgentWallet(uint256 agentId, address wallet) external {
        if (_owner[agentId] != msg.sender) revert NotOwner();
        _wallet[agentId] = wallet;
        emit AgentWalletSet(agentId, wallet);
    }

    function ownerOf(uint256 agentId) external view returns (address o) {
        o = _owner[agentId];
        if (o == address(0)) revert UnknownAgent();
    }

    function getAgentWallet(uint256 agentId) external view returns (address) {
        return _wallet[agentId];
    }

    function tokenURI(uint256 agentId) external view returns (string memory) {
        return _uri[agentId];
    }
}
