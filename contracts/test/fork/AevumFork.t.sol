// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Earmark} from "../../src/Earmark.sol";
import {IdentityRegistry} from "../../src/erc8004/IdentityRegistry.sol";
import {ValidationRegistry} from "../../src/erc8004/ValidationRegistry.sol";
import {Signing} from "../Signing.sol";

interface ITUSD8 is IERC20 {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}

/// @notice The whole Earmark journey against the REAL tUSD8 on a local fork of Aevum testnet.
///         Run: make test-fork   (forge test --match-path 'test/fork/*' --fork-url aevum)
contract AevumForkTest is Test {
    ITUSD8 constant TUSD8 = ITUSD8(0x456569838f1d43009A91ebA4263147Afd7233483);
    bytes32 constant HEALTH = "HEALTH";
    bytes32 constant SCHOOL = "SCHOOL";

    address attestor; address relayer; address agent; address sender; uint256 senderKey; address biller; uint256 billerKey;
    IdentityRegistry identity; ValidationRegistry validation; Earmark earmark; uint256 id;

    function _sign(address em, uint256 key, bytes32 structHash) internal view returns (bytes memory) {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("Earmark"), keccak256("1"), block.chainid, em
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, structHash)));
        return abi.encodePacked(r, s, v);
    }

    function test_realTusd8_domain() public view {
        assertEq(block.chainid, 44005, "run with --fork-url aevum");
        bytes32 expected = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("tUSD8"), keccak256("2"), uint256(44005), address(TUSD8)
            )
        );
        assertEq(TUSD8.DOMAIN_SEPARATOR(), expected);
    }

    function test_realTusd8_fullJourney() public {
        attestor = makeAddr("attestor");
        relayer = makeAddr("relayer");
        agent = makeAddr("agent");
        (sender, senderKey) = makeAddrAndKey("sender");
        (biller, billerKey) = makeAddrAndKey("biller");

        identity = new IdentityRegistry();
        validation = new ValidationRegistry(identity);
        earmark = new Earmark(TUSD8, identity, validation, attestor);

        vm.prank(biller);
        id = identity.register("ipfs://st-lukes");
        vm.prank(biller);
        validation.validationRequest(attestor, id, "", keccak256("req"));
        vm.prank(attestor);
        validation.validationResponse(keccak256("req"), 100, "", bytes32(0), "biller");

        deal(address(TUSD8), sender, 6e6);

        // 1. deposit 6 tUSD8 into three pots with one EIP-3009 signature, relayed (sender has 0 gas token)
        bytes32[] memory cats = new bytes32[](3);
        uint256[] memory amts = new uint256[](3);
        cats[0] = SCHOOL; amts[0] = 3e6;
        cats[1] = HEALTH; amts[1] = 2e6;
        cats[2] = "CASH"; amts[2] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, keccak256("salt"), 0, block.timestamp + 1 hours);
        Signing.Auth memory a = Signing.Auth(sender, address(earmark), 6e6, 0, d.validBefore, keccak256(abi.encode(sender, cats, amts, d.salt)));
        (uint8 v, bytes32 r, bytes32 s) = Signing.signReceive(vm, senderKey, TUSD8.DOMAIN_SEPARATOR(), a);
        vm.prank(relayer);
        earmark.deposit(d, abi.encodePacked(r, s, v));
        assertEq(TUSD8.balanceOf(address(earmark)), 6e6);

        // 2. grant the agent: Health + School, max 1.5 per bill, 30 days
        bytes32[] memory mc = new bytes32[](2);
        mc[0] = HEALTH; mc[1] = SCHOOL;
        uint64 exp = uint64(block.timestamp + 30 days);
        bytes32 gh = keccak256(abi.encode(earmark.GRANT_TYPEHASH(), sender, agent, keccak256(abi.encodePacked(mc)), uint256(1.5e6), exp, uint256(1)));
        vm.prank(relayer);
        earmark.grantMandate(sender, agent, mc, 1.5e6, exp, 1, _sign(address(earmark), senderKey, gh));

        // 3. attack: a bill for an unregistered biller reverts NotAVerifiedBiller
        Earmark.Bill memory evil = Earmark.Bill("EVIL", address(0x8F3a000000000000000000000000000000000001), 777, sender, SCHOOL, 1e6, bytes32(0), uint64(block.timestamp + 1 days));
        vm.prank(agent);
        vm.expectRevert(Earmark.NotAVerifiedBiller.selector);
        earmark.payBill(evil, new bytes(65));

        // 4. the real bill, signed by St. Luke's, is paid
        Earmark.Bill memory b = Earmark.Bill("SL-2291", biller, id, sender, HEALTH, 0.53125e6, keccak256("SL-2291"), uint64(block.timestamp + 1 days));
        bytes32 bh = keccak256(abi.encode(earmark.BILL_TYPEHASH(), b.billId, b.biller, b.billerAgentId, b.payer, b.category, b.amount, b.refHash, b.expiry));
        vm.prank(agent);
        earmark.payBill(b, _sign(address(earmark), billerKey, bh));
        assertEq(TUSD8.balanceOf(biller), 0.53125e6);
        assertEq(earmark.pots(sender, HEALTH), 2e6 - 0.53125e6);

        // 5. revoke: the next request is refused
        bytes32 rh = keccak256(abi.encode(earmark.REVOKE_TYPEHASH(), sender, agent, uint256(2)));
        vm.prank(relayer);
        earmark.revokeMandate(sender, agent, 2, _sign(address(earmark), senderKey, rh));
        Earmark.Bill memory b2 = Earmark.Bill("SL-2292", biller, id, sender, HEALTH, 0.1e6, bytes32(0), uint64(block.timestamp + 1 days));
        bytes32 b2h = keccak256(abi.encode(earmark.BILL_TYPEHASH(), b2.billId, b2.biller, b2.billerAgentId, b2.payer, b2.category, b2.amount, b2.refHash, b2.expiry));
        bytes memory sig2 = _sign(address(earmark), billerKey, b2h);
        vm.prank(agent);
        vm.expectRevert(Earmark.MandateRevokedError.selector);
        earmark.payBill(b2, sig2);
    }
}
