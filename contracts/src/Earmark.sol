// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IdentityRegistry} from "./erc8004/IdentityRegistry.sol";
import {ValidationRegistry} from "./erc8004/ValidationRegistry.sol";

/// @notice EIP-3009 (USDC-style) signed receive. tUSD8 on Aevum implements this.
interface IERC3009 {
    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;
}

/// @title Earmark
/// @notice Money in a sender's pots can only reach a verified biller, against a bill that biller signed.
///         A family agent may pay under a sender-signed mandate (categories, per-bill cap, expiry, revoke).
///         Anything outside the mandate becomes an approval request the sender signs or rejects.
///         Sender actions are EIP-712 signed so a relayer can submit them: the sender needs no gas token.
/// @dev Shanghai-safe. The check order in `payBill` is fixed on purpose: an unverified biller always fails
///      with `NotAVerifiedBiller`, before anything else is looked at.
contract Earmark is EIP712 {
    using SafeERC20 for IERC20;

    // -------------------------------------------------------------------------------- types

    enum Status {
        None,
        Pending,
        Paid,
        Rejected
    }

    /// @dev Signed by the biller wallet. `payer` binds the bill to one sender's pots.
    struct Bill {
        bytes32 billId;
        address biller;
        uint256 billerAgentId;
        address payer;
        bytes32 category;
        uint256 amount;
        bytes32 refHash;
        uint64 expiry;
    }

    struct Deposit {
        address from;
        bytes32[] categories;
        uint256[] amounts;
        bytes32 salt;
        uint256 validAfter;
        uint256 validBefore;
    }

    struct Mandate {
        uint128 perBillCap;
        uint64 expiry;
        bool exists;
        bool revoked;
        uint32 version;
    }

    struct Receipt {
        address payer;
        address biller;
        address agent; // zero when the sender approved the bill
        bytes32 category;
        uint256 amount;
        uint64 paidAt;
    }

    // -------------------------------------------------------------------------------- constants

    bytes32 public constant BILL_TYPEHASH = keccak256(
        "Bill(bytes32 billId,address biller,uint256 billerAgentId,address payer,bytes32 category,uint256 amount,bytes32 refHash,uint64 expiry)"
    );
    bytes32 public constant GRANT_TYPEHASH = keccak256(
        "GrantMandate(address sender,address agent,bytes32 categoriesHash,uint256 perBillCap,uint64 expiry,uint256 nonce)"
    );
    bytes32 public constant REVOKE_TYPEHASH = keccak256("RevokeMandate(address sender,address agent,uint256 nonce)");
    bytes32 public constant APPROVE_TYPEHASH = keccak256("ApproveBill(address sender,bytes32 billId,uint256 nonce)");
    bytes32 public constant REJECT_TYPEHASH = keccak256("RejectBill(address sender,bytes32 billId,uint256 nonce)");
    bytes32 public constant WITHDRAW_TYPEHASH =
        keccak256("Withdraw(address sender,bytes32 category,uint256 amount,uint256 nonce)");

    /// @dev Validation response (0-100) an attestor must give for a biller to count as verified.
    uint8 public constant MIN_VALIDATION = 80;

    // -------------------------------------------------------------------------------- storage

    IERC20 public immutable token;
    IdentityRegistry public immutable identity;
    ValidationRegistry public immutable validation;
    /// @notice The only validator whose answer makes a biller "verified". Set once at deploy. Disclosed in KNOWN_LIMITS.
    address public immutable attestor;

    mapping(address sender => mapping(bytes32 category => uint256)) public pots;
    /// @notice Sum of all pots. Always equal to the tokens this contract owes to senders.
    uint256 public totalPotted;

    mapping(address sender => mapping(address agent => Mandate)) public mandates;
    mapping(address sender => mapping(address agent => mapping(uint32 version => mapping(bytes32 category => bool))))
        private _allowed;

    mapping(bytes32 billId => Status) public billStatus;
    mapping(bytes32 billId => Bill) private _pendingBill;
    mapping(bytes32 billId => bytes) private _pendingSig;
    mapping(bytes32 billId => Receipt) public receipts;

    mapping(address sender => mapping(uint256 nonce => bool)) public nonceUsed;

    // -------------------------------------------------------------------------------- events / errors

    event Deposited(address indexed sender, bytes32[] categories, uint256[] amounts);
    event MandateGranted(address indexed sender, address indexed agent, bytes32[] categories, uint256 perBillCap, uint64 expiry);
    event MandateRevoked(address indexed sender, address indexed agent);
    event BillPaid(
        bytes32 indexed billId,
        address indexed payer,
        address indexed biller,
        address agent,
        bytes32 category,
        uint256 amount,
        bytes billerSignature
    );
    event ApprovalRequested(bytes32 indexed billId, address indexed payer, address indexed biller, address agent, bytes32 category, uint256 amount);
    event BillRejected(bytes32 indexed billId, address indexed payer);
    event Withdrawn(address indexed sender, bytes32 indexed category, uint256 amount);

    error LengthMismatch();
    error ZeroAmount();
    error BadSignature();
    error NonceUsed();
    error NotAVerifiedBiller();
    error BadBillerSignature();
    error BillAlreadyPaid();
    error BillNotNew();
    error BillNotPending();
    error BillExpired();
    error NoMandate();
    error MandateRevokedError();
    error MandateExpired();
    error CategoryNotInMandate();
    error OverPerBillCap();
    error InsufficientPot();

    // -------------------------------------------------------------------------------- setup

    constructor(IERC20 token_, IdentityRegistry identity_, ValidationRegistry validation_, address attestor_)
        EIP712("Earmark", "1")
    {
        token = token_;
        identity = identity_;
        validation = validation_;
        attestor = attestor_;
    }

    // -------------------------------------------------------------------------------- deposit

    /// @notice Move sum(amounts) from d.from into pots with one EIP-3009 signature (65 bytes: r, s, v).
    /// @dev The signed 3009 nonce must equal depositNonce(d), so a relayer cannot re-split the money
    ///      the sender meant for other pots.
    function deposit(Deposit calldata d, bytes calldata sig) external {
        if (d.categories.length == 0 || d.categories.length != d.amounts.length) revert LengthMismatch();
        if (sig.length != 65) revert BadSignature();
        uint256 total;
        for (uint256 i = 0; i < d.amounts.length; i++) {
            if (d.amounts[i] == 0) revert ZeroAmount();
            total += d.amounts[i];
            pots[d.from][d.categories[i]] += d.amounts[i];
        }
        totalPotted += total;
        _pull(d.from, total, depositNonce(d), d.validAfter, d.validBefore, sig);
        emit Deposited(d.from, d.categories, d.amounts);
    }

    function _pull(address from, uint256 total, bytes32 nonce, uint256 validAfter, uint256 validBefore, bytes calldata sig)
        private
    {
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        uint8 v = uint8(sig[64]);
        IERC3009(address(token)).receiveWithAuthorization(from, address(this), total, validAfter, validBefore, nonce, v, r, s);
    }

    function depositNonce(Deposit calldata d) public pure returns (bytes32) {
        return keccak256(abi.encode(d.from, d.categories, d.amounts, d.salt));
    }

    // -------------------------------------------------------------------------------- mandates

    function grantMandate(
        address sender,
        address agent,
        bytes32[] calldata categories,
        uint256 perBillCap,
        uint64 expiry,
        uint256 nonce,
        bytes calldata sig
    ) external {
        bytes32 digest = _hashTypedDataV4(
            keccak256(
                abi.encode(GRANT_TYPEHASH, sender, agent, keccak256(abi.encodePacked(categories)), perBillCap, expiry, nonce)
            )
        );
        _useSenderSig(sender, nonce, digest, sig);
        Mandate storage m = mandates[sender][agent];
        uint32 version = m.exists ? m.version + 1 : 1;
        mandates[sender][agent] =
            Mandate({perBillCap: uint128(perBillCap), expiry: expiry, exists: true, revoked: false, version: version});
        for (uint256 i = 0; i < categories.length; i++) {
            _allowed[sender][agent][version][categories[i]] = true;
        }
        emit MandateGranted(sender, agent, categories, perBillCap, expiry);
    }

    /// @notice Gasless revoke: the sender signs, a relayer submits. Effective in the block it is mined.
    function revokeMandate(address sender, address agent, uint256 nonce, bytes calldata sig) external {
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(REVOKE_TYPEHASH, sender, agent, nonce)));
        _useSenderSig(sender, nonce, digest, sig);
        _revoke(sender, agent);
    }

    /// @notice Revoke directly (the sender pays gas).
    function revokeMandateDirect(address agent) external {
        _revoke(msg.sender, agent);
    }

    function _revoke(address sender, address agent) internal {
        mandates[sender][agent].revoked = true;
        emit MandateRevoked(sender, agent);
    }

    function categoryAllowed(address sender, address agent, bytes32 category) public view returns (bool) {
        Mandate storage m = mandates[sender][agent];
        return m.exists && _allowed[sender][agent][m.version][category];
    }

    // -------------------------------------------------------------------------------- pay

    /// @notice The agent pays a biller-signed bill from the payer's pot, inside the agent's mandate.
    function payBill(Bill calldata b, bytes calldata billerSig) external {
        _checkNew(b.billId);
        _checkBill(b, billerSig);
        Mandate storage m = _activeMandate(b.payer, msg.sender);
        if (!_allowed[b.payer][msg.sender][m.version][b.category]) revert CategoryNotInMandate();
        if (b.amount > m.perBillCap) revert OverPerBillCap();
        _pay(b, msg.sender, billerSig);
    }

    /// @notice The agent asks the sender to approve a bill that is valid but outside its mandate
    ///         (over the cap, other category, or the pot is short). Same biller checks as `payBill`.
    function requestApproval(Bill calldata b, bytes calldata billerSig) external {
        _checkNew(b.billId);
        _checkBill(b, billerSig);
        _activeMandate(b.payer, msg.sender);
        billStatus[b.billId] = Status.Pending;
        _pendingBill[b.billId] = b;
        _pendingSig[b.billId] = billerSig;
        emit ApprovalRequested(b.billId, b.payer, b.biller, msg.sender, b.category, b.amount);
    }

    function approveBill(address sender, bytes32 billId, uint256 nonce, bytes calldata sig) external {
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(APPROVE_TYPEHASH, sender, billId, nonce)));
        _useSenderSig(sender, nonce, digest, sig);
        if (billStatus[billId] != Status.Pending) revert BillNotPending();
        Bill memory b = _pendingBill[billId];
        if (b.payer != sender) revert BadSignature();
        if (block.timestamp > b.expiry) revert BillExpired();
        _pay(b, address(0), _pendingSig[billId]);
    }

    function rejectBill(address sender, bytes32 billId, uint256 nonce, bytes calldata sig) external {
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(REJECT_TYPEHASH, sender, billId, nonce)));
        _useSenderSig(sender, nonce, digest, sig);
        if (billStatus[billId] != Status.Pending) revert BillNotPending();
        if (_pendingBill[billId].payer != sender) revert BadSignature();
        billStatus[billId] = Status.Rejected;
        emit BillRejected(billId, sender);
    }

    // -------------------------------------------------------------------------------- withdraw

    /// @notice The sender takes money back out of their own pot. Always available.
    function withdraw(address sender, bytes32 category, uint256 amount, uint256 nonce, bytes calldata sig) external {
        bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(WITHDRAW_TYPEHASH, sender, category, amount, nonce)));
        _useSenderSig(sender, nonce, digest, sig);
        if (amount == 0) revert ZeroAmount();
        if (pots[sender][category] < amount) revert InsufficientPot();
        pots[sender][category] -= amount;
        totalPotted -= amount;
        token.safeTransfer(sender, amount);
        emit Withdrawn(sender, category, amount);
    }

    // -------------------------------------------------------------------------------- views

    function isVerifiedBiller(address biller, uint256 agentId) public view returns (bool) {
        address wallet = identity.getAgentWallet(agentId);
        if (wallet == address(0) || wallet != biller) return false;
        address[] memory v = new address[](1);
        v[0] = attestor;
        (uint64 count, uint8 avg) = validation.getSummary(agentId, v, "");
        return count > 0 && avg >= MIN_VALIDATION;
    }

    function billDigest(Bill calldata b) external view returns (bytes32) {
        return _billDigest(b);
    }

    function pendingBill(bytes32 billId) external view returns (Bill memory) {
        return _pendingBill[billId];
    }

    // -------------------------------------------------------------------------------- internals

    function _checkNew(bytes32 billId) internal view {
        Status st = billStatus[billId];
        if (st == Status.Paid) revert BillAlreadyPaid();
        if (st != Status.None) revert BillNotNew();
    }

    /// @dev Order matters: verified biller first, so an unverified biller never reaches anything else.
    function _checkBill(Bill calldata b, bytes calldata billerSig) internal view {
        if (!isVerifiedBiller(b.biller, b.billerAgentId)) revert NotAVerifiedBiller();
        if (billerSig.length != 65 || ECDSA.recover(_billDigest(b), billerSig) != b.biller) revert BadBillerSignature();
        if (block.timestamp > b.expiry) revert BillExpired();
    }

    function _billDigest(Bill calldata b) internal view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    BILL_TYPEHASH, b.billId, b.biller, b.billerAgentId, b.payer, b.category, b.amount, b.refHash, b.expiry
                )
            )
        );
    }

    function _activeMandate(address sender, address agent) internal view returns (Mandate storage m) {
        m = mandates[sender][agent];
        if (!m.exists) revert NoMandate();
        if (m.revoked) revert MandateRevokedError();
        if (block.timestamp > m.expiry) revert MandateExpired();
    }

    function _pay(Bill memory b, address agent, bytes memory sig) internal {
        if (pots[b.payer][b.category] < b.amount) revert InsufficientPot();
        pots[b.payer][b.category] -= b.amount;
        totalPotted -= b.amount;
        billStatus[b.billId] = Status.Paid;
        receipts[b.billId] = Receipt(b.payer, b.biller, agent, b.category, b.amount, uint64(block.timestamp));
        delete _pendingBill[b.billId];
        delete _pendingSig[b.billId];
        token.safeTransfer(b.biller, b.amount);
        emit BillPaid(b.billId, b.payer, b.biller, agent, b.category, b.amount, sig);
    }

    function _useSenderSig(address sender, uint256 nonce, bytes32 digest, bytes calldata sig) internal {
        if (nonceUsed[sender][nonce]) revert NonceUsed();
        if (sig.length != 65 || ECDSA.recover(digest, sig) != sender) revert BadSignature();
        nonceUsed[sender][nonce] = true;
    }
}
