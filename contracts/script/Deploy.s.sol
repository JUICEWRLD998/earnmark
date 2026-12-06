// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Earmark} from "../src/Earmark.sol";
import {IdentityRegistry} from "../src/erc8004/IdentityRegistry.sol";
import {ValidationRegistry} from "../src/erc8004/ValidationRegistry.sol";
import {ReputationRegistry} from "../src/erc8004/ReputationRegistry.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";

/// @notice Deploys the ERC-8004 registries and Earmark.
///   - Aevum testnet and `make fork`: uses the real tUSD8.
///   - `make anvil` (chain 31337) only: deploys MockUSD8 first.
///   ATTESTOR (env, required on Aevum): the key whose validation makes a biller "verified".
///
///   make deploy-aevum ACCOUNT=deployer ATTESTOR=0x...
contract Deploy is Script {
    address constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    uint256 constant ANVIL_CHAIN = 31337;

    function run() external returns (Earmark earmark, IdentityRegistry identity, ValidationRegistry validation, ReputationRegistry reputation, address token) {
        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        address attestor = vm.envOr("ATTESTOR", deployer);

        if (AEVUM_TUSD8.code.length > 0) {
            token = AEVUM_TUSD8;
        } else {
            require(block.chainid == ANVIL_CHAIN, "tUSD8 not found on this chain. Check the RPC (Aevum testnet is 44005).");
            token = address(new MockUSD8());
        }
        identity = new IdentityRegistry();
        validation = new ValidationRegistry(identity);
        reputation = new ReputationRegistry(identity);
        earmark = new Earmark(IERC20(token), identity, validation, attestor);
        vm.stopBroadcast();

        console.log("chainId   ", block.chainid);
        console.log("token     ", token);
        console.log("attestor  ", attestor);
        console.log("Identity  ", address(identity));
        console.log("Validation", address(validation));
        console.log("Reputation", address(reputation));
        console.log("Earmark   ", address(earmark));
    }
}
