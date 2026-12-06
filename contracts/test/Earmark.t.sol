// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Earmark} from "../src/Earmark.sol";
import {IdentityRegistry} from "../src/erc8004/IdentityRegistry.sol";
import {ValidationRegistry} from "../src/erc8004/ValidationRegistry.sol";
import {ReputationRegistry} from "../src/erc8004/ReputationRegistry.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {Signing} from "./Signing.sol";

/// @dev Shared setup and signing helpers for the Earmark tests.
abstract contract EarmarkBase is Test {
    bytes32 constant SCHOOL = "SCHOOL";
    bytes32 constant HEALTH = "HEALTH";
    bytes32 constant CASH = "CASH";

    MockUSD8 token;
    IdentityRegistry identity;
    ValidationRegistry validation;
    ReputationRegistry reputation;
    Earmark earmark;

    address attestor = makeAddr("attestor");
    address relayer = makeAddr("relayer");
    address agent = makeAddr("agent");
    address stranger = makeAddr("stranger");
    address sender;
    uint256 senderKey;
    address biller;
    uint256 billerKey;
    uint256 billerAgentId;
    uint256 nonceCounter = 1000;

    function setUp() public virtual {
        token = new MockUSD8();
        identity = new IdentityRegistry();
        validation = new ValidationRegistry(identity);
        reputation = new ReputationRegistry(identity);
        earmark = new Earmark(IERC20(address(token)), identity, validation, attestor);
        (sender, senderKey) = makeAddrAndKey("sender");
        (biller, billerKey) = makeAddrAndKey("biller");
        billerAgentId = _registerAndValidate(biller, 100);
        token.mint(sender, 10e6);
        vm.warp(1_800_000_000);
    }

    // ---------------------------------------------------------------- biller registration

    function _registerAndValidate(address who, uint8 score) internal returns (uint256 id) {
        vm.prank(who);
        id = identity.register("ipfs://biller");
        bytes32 reqHash = keccak256(abi.encode("req", id));
        vm.prank(who);
        validation.validationRequest(attestor, id, "ipfs://req", reqHash);
        vm.prank(attestor);
        validation.validationResponse(reqHash, score, "", bytes32(0), "biller");
    }

    // ---------------------------------------------------------------- signing

    function _domain() internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("Earmark"),
                keccak256("1"),
                block.chainid,
                address(earmark)
            )
        );
    }

    function _sign(uint256 key, bytes32 structHash) internal view returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", _domain(), structHash)));
        return abi.encodePacked(r, s, v);
    }

    function _nonce() internal returns (uint256) {
        return ++nonceCounter;
    }

    function _bill(bytes32 id, bytes32 category, uint256 amount) internal view returns (Earmark.Bill memory) {
        return Earmark.Bill({
            billId: id,
            biller: biller,
            billerAgentId: billerAgentId,
            payer: sender,
            category: category,
            amount: amount,
            refHash: keccak256("SL-2291"),
            expiry: uint64(block.timestamp + 1 days)
        });
    }

    function _billStruct(Earmark.Bill memory b) internal view returns (bytes32) {
        return keccak256(
            abi.encode(earmark.BILL_TYPEHASH(), b.billId, b.biller, b.billerAgentId, b.payer, b.category, b.amount, b.refHash, b.expiry)
        );
    }

    function _signBill(Earmark.Bill memory b, uint256 key) internal view returns (bytes memory) {
        return _sign(key, _billStruct(b));
    }

    function _depositFor(address who, uint256 key, bytes32[] memory cats, uint256[] memory amts) internal {
        bytes32 salt = keccak256(abi.encode("salt", _nonce()));
        Earmark.Deposit memory d = Earmark.Deposit({
            from: who,
            categories: cats,
            amounts: amts,
            salt: salt,
            validAfter: 0,
            validBefore: block.timestamp + 1 hours
        });
        vm.prank(relayer);
        earmark.deposit(d, _signDeposit(d, key, address(earmark)));
    }

    function _signDeposit(Earmark.Deposit memory d, uint256 key, address to) internal view returns (bytes memory) {
        uint256 total;
        for (uint256 i = 0; i < d.amounts.length; i++) total += d.amounts[i];
        bytes32 nonce = keccak256(abi.encode(d.from, d.categories, d.amounts, d.salt));
        Signing.Auth memory a = Signing.Auth({from: d.from, to: to, value: total, validAfter: d.validAfter, validBefore: d.validBefore, nonce: nonce});
        (uint8 v, bytes32 r, bytes32 s) = Signing.signReceive(vm, key, token.DOMAIN_SEPARATOR(), a);
        return abi.encodePacked(r, s, v);
    }

    /// @dev 6 tUSD8 split School 3 / Health 2 / Cash 1, the demo funding.
    function _fundDemoPots() internal {
        bytes32[] memory cats = new bytes32[](3);
        uint256[] memory amts = new uint256[](3);
        cats[0] = SCHOOL; amts[0] = 3e6;
        cats[1] = HEALTH; amts[1] = 2e6;
        cats[2] = CASH; amts[2] = 1e6;
        _depositFor(sender, senderKey, cats, amts);
    }

    function _grant(address who, bytes32[] memory cats, uint256 cap, uint64 expiry) internal {
        uint256 n = _nonce();
        bytes32 h = keccak256(
            abi.encode(earmark.GRANT_TYPEHASH(), sender, who, keccak256(abi.encodePacked(cats)), cap, expiry, n)
        );
        vm.prank(relayer);
        earmark.grantMandate(sender, who, cats, cap, expiry, n, _sign(senderKey, h));
    }

    function _grantDemo() internal {
        bytes32[] memory cats = new bytes32[](2);
        cats[0] = HEALTH;
        cats[1] = SCHOOL;
        _grant(agent, cats, 1.5e6, uint64(block.timestamp + 30 days));
    }

    function _revokeGasless(address who) internal {
        uint256 n = _nonce();
        bytes32 h = keccak256(abi.encode(earmark.REVOKE_TYPEHASH(), sender, who, n));
        vm.prank(relayer);
        earmark.revokeMandate(sender, who, n, _sign(senderKey, h));
    }

    function _pay(Earmark.Bill memory b) internal {
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(agent);
        earmark.payBill(b, sig);
    }
}

contract EarmarkDepositTest is EarmarkBase {
    function test_deposit_creditsPotsWithoutSenderGas() public {
        assertEq(sender.balance, 0);
        _fundDemoPots();
        assertEq(earmark.pots(sender, SCHOOL), 3e6);
        assertEq(earmark.pots(sender, HEALTH), 2e6);
        assertEq(earmark.pots(sender, CASH), 1e6);
        assertEq(earmark.totalPotted(), 6e6);
        assertEq(token.balanceOf(address(earmark)), 6e6);
        assertEq(token.balanceOf(sender), 4e6);
        assertEq(sender.balance, 0);
    }

    function test_deposit_relayerCannotResplit() public {
        bytes32[] memory cats = new bytes32[](2);
        uint256[] memory amts = new uint256[](2);
        cats[0] = SCHOOL; amts[0] = 3e6;
        cats[1] = HEALTH; amts[1] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        bytes memory sig = _signDeposit(d, senderKey, address(earmark));
        // same total (4), different split: the nonce no longer matches the signature
        d.amounts[0] = 1e6;
        d.amounts[1] = 3e6;
        vm.prank(relayer);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        earmark.deposit(d, sig);
    }

    function test_deposit_relayerCannotChangeCategories() public {
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL; amts[0] = 2e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        bytes memory sig = _signDeposit(d, senderKey, address(earmark));
        d.categories[0] = CASH;
        vm.prank(relayer);
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        earmark.deposit(d, sig);
    }

    function test_deposit_expiredAuthorizationReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL; amts[0] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 10);
        bytes memory sig = _signDeposit(d, senderKey, address(earmark));
        vm.warp(block.timestamp + 11);
        vm.expectRevert(MockUSD8.AuthorizationExpired.selector);
        earmark.deposit(d, sig);
    }

    function test_deposit_replayedAuthorizationReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL; amts[0] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        bytes memory sig = _signDeposit(d, senderKey, address(earmark));
        earmark.deposit(d, sig);
        vm.expectRevert(MockUSD8.AuthorizationUsedAlready.selector);
        earmark.deposit(d, sig);
    }

    function test_deposit_lengthMismatchReverts() public {
        bytes32[] memory cats = new bytes32[](2);
        uint256[] memory amts = new uint256[](1);
        amts[0] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        vm.expectRevert(Earmark.LengthMismatch.selector);
        earmark.deposit(d, new bytes(65));
    }

    function test_deposit_emptyReverts() public {
        Earmark.Deposit memory d =
            Earmark.Deposit(sender, new bytes32[](0), new uint256[](0), bytes32("s"), 0, block.timestamp + 1 hours);
        vm.expectRevert(Earmark.LengthMismatch.selector);
        earmark.deposit(d, new bytes(65));
    }

    function test_deposit_zeroAmountReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        vm.expectRevert(Earmark.ZeroAmount.selector);
        earmark.deposit(d, new bytes(65));
    }

    function test_deposit_badSigLengthReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL; amts[0] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.deposit(d, new bytes(64));
    }

    function test_deposit_signedForOtherRecipientReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL; amts[0] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        bytes memory sig = _signDeposit(d, senderKey, stranger); // signed to a different `to`
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        earmark.deposit(d, sig);
    }

    function test_deposit_wrongSignerReverts() public {
        (, uint256 otherKey) = makeAddrAndKey("other");
        bytes32[] memory cats = new bytes32[](1);
        uint256[] memory amts = new uint256[](1);
        cats[0] = SCHOOL; amts[0] = 1e6;
        Earmark.Deposit memory d = Earmark.Deposit(sender, cats, amts, bytes32("s"), 0, block.timestamp + 1 hours);
        bytes memory sig = _signDeposit(d, otherKey, address(earmark));
        vm.expectRevert(MockUSD8.InvalidSignature.selector);
        earmark.deposit(d, sig);
    }
}

contract EarmarkMandateTest is EarmarkBase {
    function test_grant_storesMandate() public {
        _grantDemo();
        (uint128 cap, uint64 expiry, bool exists, bool revoked, uint32 version) = earmark.mandates(sender, agent);
        assertEq(cap, 1.5e6);
        assertEq(expiry, block.timestamp + 30 days);
        assertTrue(exists);
        assertFalse(revoked);
        assertEq(version, 1);
        assertTrue(earmark.categoryAllowed(sender, agent, HEALTH));
        assertTrue(earmark.categoryAllowed(sender, agent, SCHOOL));
        assertFalse(earmark.categoryAllowed(sender, agent, CASH));
    }

    function test_grant_badSignatureReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        cats[0] = HEALTH;
        uint256 n = _nonce();
        bytes32 h = keccak256(
            abi.encode(earmark.GRANT_TYPEHASH(), sender, agent, keccak256(abi.encodePacked(cats)), uint256(1e6), uint64(block.timestamp + 1 days), n)
        );
        (, uint256 otherKey) = makeAddrAndKey("other");
        bytes memory sig = _sign(otherKey, h);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.grantMandate(sender, agent, cats, 1e6, uint64(block.timestamp + 1 days), n, sig);
    }

    function test_grant_relayerCannotEditTerms() public {
        bytes32[] memory cats = new bytes32[](1);
        cats[0] = HEALTH;
        uint256 n = _nonce();
        uint64 exp = uint64(block.timestamp + 1 days);
        bytes32 h = keccak256(abi.encode(earmark.GRANT_TYPEHASH(), sender, agent, keccak256(abi.encodePacked(cats)), uint256(1e6), exp, n));
        bytes memory sig = _sign(senderKey, h);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.grantMandate(sender, agent, cats, 9e6, exp, n, sig); // cap raised
    }

    function test_grant_replayedNonceReverts() public {
        bytes32[] memory cats = new bytes32[](1);
        cats[0] = HEALTH;
        uint256 n = _nonce();
        uint64 exp = uint64(block.timestamp + 1 days);
        bytes32 h = keccak256(abi.encode(earmark.GRANT_TYPEHASH(), sender, agent, keccak256(abi.encodePacked(cats)), uint256(1e6), exp, n));
        bytes memory sig = _sign(senderKey, h);
        earmark.grantMandate(sender, agent, cats, 1e6, exp, n, sig);
        vm.expectRevert(Earmark.NonceUsed.selector);
        earmark.grantMandate(sender, agent, cats, 1e6, exp, n, sig);
    }

    function test_grant_overwriteResetsCategories() public {
        _grantDemo();
        bytes32[] memory cats = new bytes32[](1);
        cats[0] = CASH;
        _grant(agent, cats, 1e6, uint64(block.timestamp + 1 days));
        assertTrue(earmark.categoryAllowed(sender, agent, CASH));
        assertFalse(earmark.categoryAllowed(sender, agent, HEALTH));
        (, , , , uint32 version) = earmark.mandates(sender, agent);
        assertEq(version, 2);
    }

    function test_grant_afterRevokeReactivates() public {
        _grantDemo();
        _revokeGasless(agent);
        _grantDemo();
        (, , , bool revoked, ) = earmark.mandates(sender, agent);
        assertFalse(revoked);
    }

    function test_revoke_gaslessSetsRevoked() public {
        _grantDemo();
        _revokeGasless(agent);
        (, , , bool revoked, ) = earmark.mandates(sender, agent);
        assertTrue(revoked);
    }

    function test_revoke_badSigReverts() public {
        _grantDemo();
        uint256 n = _nonce();
        (, uint256 otherKey) = makeAddrAndKey("other");
        bytes32 h = keccak256(abi.encode(earmark.REVOKE_TYPEHASH(), sender, agent, n));
        bytes memory sig = _sign(otherKey, h);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.revokeMandate(sender, agent, n, sig);
    }

    function test_revoke_replayReverts() public {
        _grantDemo();
        uint256 n = _nonce();
        bytes32 h = keccak256(abi.encode(earmark.REVOKE_TYPEHASH(), sender, agent, n));
        bytes memory sig = _sign(senderKey, h);
        earmark.revokeMandate(sender, agent, n, sig);
        vm.expectRevert(Earmark.NonceUsed.selector);
        earmark.revokeMandate(sender, agent, n, sig);
    }

    function test_revoke_directBySender() public {
        _grantDemo();
        vm.prank(sender);
        earmark.revokeMandateDirect(agent);
        (, , , bool revoked, ) = earmark.mandates(sender, agent);
        assertTrue(revoked);
    }

    function test_revoke_directCannotTouchOthersMandate() public {
        _grantDemo();
        vm.prank(stranger);
        earmark.revokeMandateDirect(agent); // only touches stranger's own (nonexistent) mandate
        (, , , bool revoked, ) = earmark.mandates(sender, agent);
        assertFalse(revoked);
    }
}

contract EarmarkPayTest is EarmarkBase {
    function setUp() public override {
        super.setUp();
        _fundDemoPots();
        _grantDemo();
    }

    function _payWith(Earmark.Bill memory b, uint256 key) internal {
        bytes memory sig = _signBill(b, key);
        vm.prank(agent);
        earmark.payBill(b, sig);
    }

    function _expectPayRevert(Earmark.Bill memory b, bytes memory sig, bytes4 err) internal {
        vm.prank(agent);
        vm.expectRevert(err);
        earmark.payBill(b, sig);
    }

    function test_pay_health_movesMoneyToBiller() public {
        _pay(_bill("SL-2291", HEALTH, 0.53125e6));
        assertEq(token.balanceOf(biller), 0.53125e6);
        assertEq(earmark.pots(sender, HEALTH), 2e6 - 0.53125e6);
        assertEq(earmark.totalPotted(), 6e6 - 0.53125e6);
        assertEq(uint8(earmark.billStatus("SL-2291")), uint8(Earmark.Status.Paid));
    }

    function test_pay_school() public {
        _pay(_bill("HC-0007", SCHOOL, 1.5e6));
        assertEq(token.balanceOf(biller), 1.5e6);
        assertEq(earmark.pots(sender, SCHOOL), 1.5e6);
    }

    function test_pay_storesReceipt() public {
        _pay(_bill("SL-2291", HEALTH, 0.5e6));
        (address payer, address to, address by, bytes32 cat, uint256 amt, uint64 at) = earmark.receipts("SL-2291");
        assertEq(payer, sender);
        assertEq(to, biller);
        assertEq(by, agent);
        assertEq(cat, HEALTH);
        assertEq(amt, 0.5e6);
        assertEq(at, block.timestamp);
    }

    function test_pay_emitsReceiptWithBillerSignature() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.expectEmit(true, true, true, true);
        emit Earmark.BillPaid("SL-2291", sender, biller, agent, HEALTH, 0.5e6, sig);
        vm.prank(agent);
        earmark.payBill(b, sig);
    }

    function test_pay_unregisteredBillerIdReverts() public {
        // the demo attack: a bill naming a biller id that was never registered
        Earmark.Bill memory b = _bill("EVIL-1", SCHOOL, 1e6);
        b.biller = address(0x8F3a000000000000000000000000000000000001);
        b.billerAgentId = 12345;
        _expectPayRevert(b, new bytes(65), Earmark.NotAVerifiedBiller.selector);
    }

    function test_pay_registeredButNotValidatedReverts() public {
        (address evil, uint256 evilKey) = makeAddrAndKey("evil");
        vm.prank(evil);
        uint256 id = identity.register("ipfs://evil");
        Earmark.Bill memory b = _bill("X-1", SCHOOL, 1e6);
        b.biller = evil;
        b.billerAgentId = id;
        _expectPayRevert(b, _signBill(b, evilKey), Earmark.NotAVerifiedBiller.selector);
    }

    function test_pay_validatedByWrongAttestorReverts() public {
        (address evil, uint256 evilKey) = makeAddrAndKey("evil");
        address fakeAttestor = makeAddr("fakeAttestor");
        vm.prank(evil);
        uint256 id = identity.register("ipfs://evil");
        bytes32 reqHash = keccak256("evil-req");
        vm.prank(evil);
        validation.validationRequest(fakeAttestor, id, "", reqHash);
        vm.prank(fakeAttestor);
        validation.validationResponse(reqHash, 100, "", bytes32(0), "biller");
        Earmark.Bill memory b = _bill("X-1", SCHOOL, 1e6);
        b.biller = evil;
        b.billerAgentId = id;
        _expectPayRevert(b, _signBill(b, evilKey), Earmark.NotAVerifiedBiller.selector);
    }

    function test_pay_lowValidationScoreReverts() public {
        (address meh, uint256 mehKey) = makeAddrAndKey("meh");
        uint256 id = _registerAndValidate(meh, 50);
        Earmark.Bill memory b = _bill("X-1", SCHOOL, 1e6);
        b.biller = meh;
        b.billerAgentId = id;
        _expectPayRevert(b, _signBill(b, mehKey), Earmark.NotAVerifiedBiller.selector);
    }

    function test_pay_agentWalletMismatchReverts() public {
        // verified agent id, but the bill names a different biller address
        (address other, uint256 otherKey) = makeAddrAndKey("other");
        Earmark.Bill memory b = _bill("X-1", SCHOOL, 1e6);
        b.biller = other;
        _expectPayRevert(b, _signBill(b, otherKey), Earmark.NotAVerifiedBiller.selector);
    }

    function test_pay_walletChangedByOwnerFollowsRegistry() public {
        (address newWallet, uint256 newKey) = makeAddrAndKey("newWallet");
        vm.prank(biller);
        identity.setAgentWallet(billerAgentId, newWallet);
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        b.biller = newWallet;
        _payWith(b, newKey);
        assertEq(token.balanceOf(newWallet), 0.5e6);
    }

    function test_pay_unverifiedBillerFailsBeforeMandateChecks() public {
        _revokeGasless(agent);
        (address evil, uint256 evilKey) = makeAddrAndKey("evil");
        vm.prank(evil);
        uint256 id = identity.register("x");
        Earmark.Bill memory b = _bill("X-1", CASH, 99e6); // wrong category, over cap, over pot, revoked mandate
        b.biller = evil;
        b.billerAgentId = id;
        _expectPayRevert(b, _signBill(b, evilKey), Earmark.NotAVerifiedBiller.selector);
    }

    function test_pay_editedAmountReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        b.amount = 1.4e6;
        _expectPayRevert(b, sig, Earmark.BadBillerSignature.selector);
    }

    function test_pay_editedPayerReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        b.payer = stranger;
        _expectPayRevert(b, sig, Earmark.BadBillerSignature.selector);
    }

    function test_pay_editedCategoryReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        b.category = SCHOOL;
        _expectPayRevert(b, sig, Earmark.BadBillerSignature.selector);
    }

    function test_pay_signedBySomeoneElseReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        (, uint256 otherKey) = makeAddrAndKey("other");
        _expectPayRevert(b, _signBill(b, otherKey), Earmark.BadBillerSignature.selector);
    }

    function test_pay_wrongSignatureLengthReverts() public {
        _expectPayRevert(_bill("SL-2291", HEALTH, 0.5e6), new bytes(64), Earmark.BadBillerSignature.selector);
    }

    function test_pay_replayReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        _pay(b);
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.BillAlreadyPaid.selector);
        assertEq(token.balanceOf(biller), 0.5e6);
    }

    function test_pay_expiredBillReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.warp(b.expiry + 1);
        _expectPayRevert(b, sig, Earmark.BillExpired.selector);
    }

    function test_pay_nonAgentReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(stranger);
        vm.expectRevert(Earmark.NoMandate.selector);
        earmark.payBill(b, sig);
    }

    function test_pay_senderCannotUseAgentPathWithoutMandate() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(sender);
        vm.expectRevert(Earmark.NoMandate.selector);
        earmark.payBill(b, sig);
    }

    function test_pay_revokedMandateReverts() public {
        _revokeGasless(agent);
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.MandateRevokedError.selector);
    }

    function test_pay_revokeTakesEffectSameBlock() public {
        _pay(_bill("A", HEALTH, 0.1e6));
        _revokeGasless(agent);
        Earmark.Bill memory b = _bill("B", HEALTH, 0.1e6);
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.MandateRevokedError.selector);
    }

    function test_pay_expiredMandateReverts() public {
        Earmark.Bill memory b = _bill("SL-2291", HEALTH, 0.5e6);
        b.expiry = uint64(block.timestamp + 90 days);
        bytes memory sig = _signBill(b, billerKey);
        vm.warp(block.timestamp + 31 days);
        _expectPayRevert(b, sig, Earmark.MandateExpired.selector);
    }

    function test_pay_categoryNotInMandateReverts() public {
        Earmark.Bill memory b = _bill("X-1", CASH, 0.5e6);
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.CategoryNotInMandate.selector);
    }

    function test_pay_overPerBillCapReverts() public {
        Earmark.Bill memory b = _bill("X-1", SCHOOL, 1.5e6 + 1);
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.OverPerBillCap.selector);
    }

    function test_pay_exactlyAtCapPasses() public {
        _pay(_bill("X-1", SCHOOL, 1.5e6));
        assertEq(token.balanceOf(biller), 1.5e6);
    }

    function test_pay_insufficientPotReverts() public {
        _pay(_bill("A", HEALTH, 1.5e6));
        Earmark.Bill memory b = _bill("B", HEALTH, 1e6); // 0.5 left
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.InsufficientPot.selector);
    }

    function test_pay_cannotDrainAnotherSendersPot() public {
        // another sender never deposited or granted: a bill naming them as payer has no mandate for this agent
        Earmark.Bill memory b = _bill("X-1", HEALTH, 0.5e6);
        b.payer = stranger;
        _expectPayRevert(b, _signBill(b, billerKey), Earmark.NoMandate.selector);
    }
}

contract EarmarkApprovalTest is EarmarkBase {
    function setUp() public override {
        super.setUp();
        _fundDemoPots();
        _grantDemo();
    }

    function _approveSig(bytes32 id, uint256 key, uint256 n) internal view returns (bytes memory) {
        return _sign(key, keccak256(abi.encode(earmark.APPROVE_TYPEHASH(), sender, id, n)));
    }

    function _rejectSig(bytes32 id, uint256 key, uint256 n) internal view returns (bytes memory) {
        return _sign(key, keccak256(abi.encode(earmark.REJECT_TYPEHASH(), sender, id, n)));
    }

    function _approve(bytes32 id) internal {
        uint256 n = _nonce();
        vm.prank(relayer);
        earmark.approveBill(sender, id, n, _approveSig(id, senderKey, n));
    }

    function _request(Earmark.Bill memory b) internal {
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(agent);
        earmark.requestApproval(b, sig);
    }

    function test_request_overCapBecomesPending() public {
        _request(_bill("BIG-1", SCHOOL, 2.5e6));
        assertEq(uint8(earmark.billStatus("BIG-1")), uint8(Earmark.Status.Pending));
        assertEq(token.balanceOf(biller), 0);
    }

    function test_request_emitsEvent() public {
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.expectEmit(true, true, true, true);
        emit Earmark.ApprovalRequested("BIG-1", sender, biller, agent, SCHOOL, 2.5e6);
        vm.prank(agent);
        earmark.requestApproval(b, sig);
    }

    function test_approve_paysBillerAndRecordsSenderApproval() public {
        _request(_bill("BIG-1", SCHOOL, 2.5e6));
        _approve("BIG-1");
        assertEq(token.balanceOf(biller), 2.5e6);
        assertEq(earmark.pots(sender, SCHOOL), 0.5e6);
        (, , address by, , , ) = earmark.receipts("BIG-1");
        assertEq(by, address(0));
        assertEq(uint8(earmark.billStatus("BIG-1")), uint8(Earmark.Status.Paid));
    }

    function test_approve_outsideMandateCategory() public {
        _request(_bill("CASH-1", CASH, 0.8e6));
        _approve("CASH-1");
        assertEq(token.balanceOf(biller), 0.8e6);
    }

    function test_approve_notPendingReverts() public {
        uint256 n = _nonce();
        bytes memory sig = _approveSig("nope", senderKey, n);
        vm.expectRevert(Earmark.BillNotPending.selector);
        earmark.approveBill(sender, "nope", n, sig);
    }

    function test_approve_badSigReverts() public {
        _request(_bill("BIG-1", SCHOOL, 2.5e6));
        uint256 n = _nonce();
        (, uint256 otherKey) = makeAddrAndKey("other");
        bytes memory sig = _approveSig("BIG-1", otherKey, n);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.approveBill(sender, "BIG-1", n, sig);
    }

    function test_approve_replayNonceReverts() public {
        _request(_bill("BIG-1", SCHOOL, 2.5e6));
        uint256 n = _nonce();
        bytes memory sig = _approveSig("BIG-1", senderKey, n);
        earmark.approveBill(sender, "BIG-1", n, sig);
        vm.expectRevert(Earmark.NonceUsed.selector);
        earmark.approveBill(sender, "BIG-1", n, sig);
    }

    function test_approve_expiredBillReverts() public {
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        _request(b);
        vm.warp(b.expiry + 1);
        uint256 n = _nonce();
        bytes memory sig = _approveSig("BIG-1", senderKey, n);
        vm.expectRevert(Earmark.BillExpired.selector);
        earmark.approveBill(sender, "BIG-1", n, sig);
    }

    function test_approve_insufficientPotReverts() public {
        _request(_bill("BIG-1", SCHOOL, 3.5e6)); // pot has 3
        uint256 n = _nonce();
        bytes memory sig = _approveSig("BIG-1", senderKey, n);
        vm.expectRevert(Earmark.InsufficientPot.selector);
        earmark.approveBill(sender, "BIG-1", n, sig);
    }

    function test_reject_blocksBill() public {
        _request(_bill("BIG-1", SCHOOL, 2.5e6));
        uint256 n = _nonce();
        vm.prank(relayer);
        earmark.rejectBill(sender, "BIG-1", n, _rejectSig("BIG-1", senderKey, n));
        assertEq(uint8(earmark.billStatus("BIG-1")), uint8(Earmark.Status.Rejected));
        assertEq(token.balanceOf(biller), 0);
    }

    function test_reject_thenRequestAgainReverts() public {
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        _request(b);
        uint256 n = _nonce();
        earmark.rejectBill(sender, "BIG-1", n, _rejectSig("BIG-1", senderKey, n));
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(agent);
        vm.expectRevert(Earmark.BillNotNew.selector);
        earmark.requestApproval(b, sig);
    }

    function test_reject_thenPayReverts() public {
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 1e6);
        _request(b);
        uint256 n = _nonce();
        earmark.rejectBill(sender, "BIG-1", n, _rejectSig("BIG-1", senderKey, n));
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(agent);
        vm.expectRevert(Earmark.BillNotNew.selector);
        earmark.payBill(b, sig);
    }

    function test_reject_notPendingReverts() public {
        uint256 n = _nonce();
        bytes memory sig = _rejectSig("nope", senderKey, n);
        vm.expectRevert(Earmark.BillNotPending.selector);
        earmark.rejectBill(sender, "nope", n, sig);
    }

    function test_request_withoutMandateReverts() public {
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(stranger);
        vm.expectRevert(Earmark.NoMandate.selector);
        earmark.requestApproval(b, sig);
    }

    function test_request_revokedAgentCannotRequest() public {
        _revokeGasless(agent);
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(agent);
        vm.expectRevert(Earmark.MandateRevokedError.selector);
        earmark.requestApproval(b, sig);
    }

    function test_request_unverifiedBillerReverts() public {
        (address evil, uint256 evilKey) = makeAddrAndKey("evil");
        vm.prank(evil);
        uint256 id = identity.register("x");
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        b.biller = evil;
        b.billerAgentId = id;
        bytes memory sig = _signBill(b, evilKey);
        vm.prank(agent);
        vm.expectRevert(Earmark.NotAVerifiedBiller.selector);
        earmark.requestApproval(b, sig);
    }

    function test_request_replayReverts() public {
        Earmark.Bill memory b = _bill("BIG-1", SCHOOL, 2.5e6);
        _request(b);
        bytes memory sig = _signBill(b, billerKey);
        vm.prank(agent);
        vm.expectRevert(Earmark.BillNotNew.selector);
        earmark.requestApproval(b, sig);
    }
}

contract EarmarkWithdrawTest is EarmarkBase {
    function setUp() public override {
        super.setUp();
        _fundDemoPots();
    }

    function _withdrawSig(bytes32 cat, uint256 amt, uint256 key, uint256 n) internal view returns (bytes memory) {
        return _sign(key, keccak256(abi.encode(earmark.WITHDRAW_TYPEHASH(), sender, cat, amt, n)));
    }

    function test_withdraw_returnsMoneyToSender() public {
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(SCHOOL, 2e6, senderKey, n);
        uint256 before = token.balanceOf(sender);
        vm.prank(relayer);
        earmark.withdraw(sender, SCHOOL, 2e6, n, sig);
        assertEq(token.balanceOf(sender), before + 2e6);
        assertEq(earmark.pots(sender, SCHOOL), 1e6);
        assertEq(earmark.totalPotted(), 4e6);
    }

    function test_withdraw_worksEvenAfterMandateRevoked() public {
        _grantDemo();
        _revokeGasless(agent);
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(HEALTH, 2e6, senderKey, n);
        earmark.withdraw(sender, HEALTH, 2e6, n, sig);
        assertEq(earmark.pots(sender, HEALTH), 0);
    }

    function test_withdraw_badSignerReverts() public {
        (, uint256 otherKey) = makeAddrAndKey("other");
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(SCHOOL, 1e6, otherKey, n);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.withdraw(sender, SCHOOL, 1e6, n, sig);
    }

    function test_withdraw_relayerCannotRaiseAmount() public {
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(SCHOOL, 1e6, senderKey, n);
        vm.expectRevert(Earmark.BadSignature.selector);
        earmark.withdraw(sender, SCHOOL, 3e6, n, sig);
    }

    function test_withdraw_insufficientReverts() public {
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(SCHOOL, 4e6, senderKey, n);
        vm.expectRevert(Earmark.InsufficientPot.selector);
        earmark.withdraw(sender, SCHOOL, 4e6, n, sig);
    }

    function test_withdraw_zeroReverts() public {
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(SCHOOL, 0, senderKey, n);
        vm.expectRevert(Earmark.ZeroAmount.selector);
        earmark.withdraw(sender, SCHOOL, 0, n, sig);
    }

    function test_withdraw_replayReverts() public {
        uint256 n = _nonce();
        bytes memory sig = _withdrawSig(SCHOOL, 1e6, senderKey, n);
        earmark.withdraw(sender, SCHOOL, 1e6, n, sig);
        vm.expectRevert(Earmark.NonceUsed.selector);
        earmark.withdraw(sender, SCHOOL, 1e6, n, sig);
    }
}

contract Erc8004Test is EarmarkBase {
    function test_identity_registerAndWallet() public {
        vm.prank(stranger);
        uint256 id = identity.register("ipfs://x");
        assertEq(identity.ownerOf(id), stranger);
        assertEq(identity.getAgentWallet(id), stranger);
        assertEq(identity.tokenURI(id), "ipfs://x");
    }

    function test_identity_onlyOwnerSetsWallet() public {
        vm.prank(stranger);
        vm.expectRevert(IdentityRegistry.NotOwner.selector);
        identity.setAgentWallet(billerAgentId, stranger);
    }

    function test_validation_onlyOwnerRequests() public {
        vm.prank(stranger);
        vm.expectRevert(ValidationRegistry.NotAgentOwner.selector);
        validation.validationRequest(attestor, billerAgentId, "", keccak256("x"));
    }

    function test_validation_onlyValidatorResponds() public {
        vm.prank(biller);
        validation.validationRequest(attestor, billerAgentId, "", keccak256("y"));
        vm.prank(stranger);
        vm.expectRevert(ValidationRegistry.NotValidator.selector);
        validation.validationResponse(keccak256("y"), 100, "", bytes32(0), "");
    }

    function test_validation_summaryFiltersValidator() public view {
        address[] memory v = new address[](1);
        v[0] = attestor;
        (uint64 count, uint8 avg) = validation.getSummary(billerAgentId, v, "");
        assertEq(count, 1);
        assertEq(avg, 100);
        v[0] = stranger;
        (count, avg) = validation.getSummary(billerAgentId, v, "");
        assertEq(count, 0);
        assertEq(avg, 0);
    }

    function test_reputation_feedbackAccumulates() public {
        vm.prank(sender);
        reputation.giveFeedback(billerAgentId, 100, 0, "bill-paid", "", "", "", bytes32(0));
        vm.prank(agent);
        reputation.giveFeedback(billerAgentId, 80, 0, "bill-paid", "", "", "", bytes32(0));
        (uint64 count, int256 sum) = reputation.getSummary(billerAgentId);
        assertEq(count, 2);
        assertEq(sum, 180);
    }

    function test_reputation_ownerCannotRateSelf() public {
        vm.prank(biller);
        vm.expectRevert(ReputationRegistry.SelfFeedback.selector);
        reputation.giveFeedback(billerAgentId, 100, 0, "", "", "", "", bytes32(0));
    }

    function test_isVerifiedBiller_view() public view {
        assertTrue(earmark.isVerifiedBiller(biller, billerAgentId));
        assertFalse(earmark.isVerifiedBiller(stranger, billerAgentId));
    }
}
