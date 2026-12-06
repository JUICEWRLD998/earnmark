// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Earmark} from "../src/Earmark.sol";
import {IdentityRegistry} from "../src/erc8004/IdentityRegistry.sol";
import {ValidationRegistry} from "../src/erc8004/ValidationRegistry.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {Signing} from "./Signing.sol";

/// @dev Random sequences of deposit / pay / revoke / withdraw. The invariants below must hold after every one.
contract EarmarkHandler is Test {
    Earmark public earmark;
    MockUSD8 public token;
    address public agent;
    address public biller;
    uint256 public billerKey;
    uint256 public billerAgentId;
    address public sender;
    uint256 public senderKey;
    bytes32 constant HEALTH = "HEALTH";

    uint256 public totalDeposited;
    uint256 public totalWithdrawn;
    uint256 public totalPaidToBiller;
    uint256 public paidAfterRevoke;
    mapping(bytes32 => uint256) public timesPaid;
    bytes32[] public billIds;
    uint256 public n;
    bool public revoked;

    constructor(Earmark e, MockUSD8 t, address agent_, address biller_, uint256 billerKey_, uint256 agentId_, address sender_, uint256 senderKey_) {
        earmark = e; token = t; agent = agent_; biller = biller_; billerKey = billerKey_; billerAgentId = agentId_; sender = sender_; senderKey = senderKey_;
    }

    function _sign(uint256 key, bytes32 structHash) internal view returns (bytes memory) {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("Earmark"), keccak256("1"), block.chainid, address(earmark)
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, structHash)));
        return abi.encodePacked(r, s, v);
    }

    function deposit(uint256 amt) external {
        amt = bound(amt, 1, 5e6);
        token.mint(sender, amt);
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = HEALTH; amts[0] = amt;
        bytes32 salt = keccak256(abi.encode(++n));
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, salt, 0, block.timestamp + 1 hours);
        Signing.Auth memory a = Signing.Auth(sender, address(earmark), amt, 0, d.validBefore, keccak256(abi.encode(sender, cats, amts, salt)));
        (uint8 v, bytes32 r, bytes32 s) = Signing.signReceive(vm, senderKey, token.DOMAIN_SEPARATOR(), a);
        earmark.deposit(d, abi.encodePacked(r, s, v));
        totalDeposited += amt;
    }

    function payBill(uint256 amt, uint256 idSeed) external {
        amt = bound(amt, 1, 2e6);
        // reuse ids half the time so replays are tried
        bytes32 id = billIds.length > 0 && idSeed % 2 == 0 ? billIds[idSeed % billIds.length] : keccak256(abi.encode("bill", ++n));
        Earmark.Bill memory b = Earmark.Bill(id, biller, billerAgentId, sender, HEALTH, amt, bytes32(0), uint64(block.timestamp + 1 days));
        bytes32 h = keccak256(abi.encode(earmark.BILL_TYPEHASH(), b.billId, b.biller, b.billerAgentId, b.payer, b.category, b.amount, b.refHash, b.expiry));
        bytes memory sig = _sign(billerKey, h);
        uint256 before = token.balanceOf(biller);
        vm.prank(agent);
        try earmark.payBill(b, sig) {
            timesPaid[id] += 1;
            totalPaidToBiller += amt;
            if (revoked) paidAfterRevoke += 1;
            billIds.push(id);
            assertEq(token.balanceOf(biller), before + amt);
        } catch {}
    }

    function revokeAgent() external {
        bytes32 h = keccak256(abi.encode(earmark.REVOKE_TYPEHASH(), sender, agent, ++n));
        earmark.revokeMandate(sender, agent, n, _sign(senderKey, h));
        revoked = true;
    }

    function withdraw(uint256 amt) external {
        uint256 pot = earmark.pots(sender, HEALTH);
        if (pot == 0) return;
        amt = bound(amt, 1, pot);
        bytes32 h = keccak256(abi.encode(earmark.WITHDRAW_TYPEHASH(), sender, HEALTH, amt, ++n));
        earmark.withdraw(sender, HEALTH, amt, n, _sign(senderKey, h));
        totalWithdrawn += amt;
    }

    function idsLength() external view returns (uint256) { return billIds.length; }
}

contract EarmarkInvariantTest is Test {
    MockUSD8 token;
    Earmark earmark;
    EarmarkHandler handler;
    address sender;
    address biller;

    function setUp() public {
        token = new MockUSD8();
        IdentityRegistry identity = new IdentityRegistry();
        ValidationRegistry validation = new ValidationRegistry(identity);
        address attestor = makeAddr("attestor");
        earmark = new Earmark(IERC20(address(token)), identity, validation, attestor);
        uint256 senderKey; uint256 billerKey;
        (sender, senderKey) = makeAddrAndKey("sender");
        (biller, billerKey) = makeAddrAndKey("biller");
        address agent = makeAddr("agent");
        vm.prank(biller);
        uint256 id = identity.register("x");
        vm.prank(biller);
        validation.validationRequest(attestor, id, "", keccak256("r"));
        vm.prank(attestor);
        validation.validationResponse(keccak256("r"), 100, "", bytes32(0), "");
        vm.warp(1_800_000_000);
        handler = new EarmarkHandler(earmark, token, agent, biller, billerKey, id, sender, senderKey);

        // sender grants the agent a mandate directly (signed, relayed by this test)
        bytes32[] memory cats = new bytes32[](1);
        cats[0] = "HEALTH";
        bytes32 h = keccak256(abi.encode(earmark.GRANT_TYPEHASH(), sender, agent, keccak256(abi.encodePacked(cats)), uint256(2e6), uint64(block.timestamp + 365 days), uint256(1)));
        bytes32 domain = keccak256(abi.encode(keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"), keccak256("Earmark"), keccak256("1"), block.chainid, address(earmark)));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(senderKey, keccak256(abi.encodePacked("\x19\x01", domain, h)));
        earmark.grantMandate(sender, agent, cats, 2e6, uint64(block.timestamp + 365 days), 1, abi.encodePacked(r, s, v));

        targetContract(address(handler));
    }

    /// I1: the contract holds exactly what it owes to senders.
    function invariant_balanceEqualsPots() public view {
        assertEq(token.balanceOf(address(earmark)), earmark.totalPotted());
        assertEq(earmark.totalPotted(), earmark.pots(sender, "HEALTH"));
    }

    /// I1b: money in = money out + money still in pots.
    function invariant_conservation() public view {
        assertEq(handler.totalDeposited(), handler.totalWithdrawn() + handler.totalPaidToBiller() + earmark.totalPotted());
    }

    /// I2: a bill id pays at most once.
    function invariant_billPaysOnce() public view {
        uint256 len = handler.idsLength();
        for (uint256 i = 0; i < len; i++) {
            assertLe(handler.timesPaid(handler.billIds(i)), 1);
        }
    }

    /// I3: the only address that ever receives paid-out funds is the verified biller.
    function invariant_onlyBillerGetsPaid() public view {
        assertEq(token.balanceOf(biller), handler.totalPaidToBiller());
    }

    /// I4: after a revoke, the agent never gets another payment through.
    function invariant_noPaymentAfterRevoke() public view {
        assertEq(handler.paidAfterRevoke(), 0);
    }
}
