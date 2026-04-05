// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";

/// @title CarbonCreditNFT
/// @notice ERC-1155 contract for issuing and managing AI-verified carbon credits.
contract CarbonCreditNFT is ERC1155, AccessControl, ReentrancyGuard {
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant VERIFIER_ROLE = keccak256("VERIFIER_ROLE");

    /// @notice Supported activity types for a carbon credit issuance.
    enum ActivityType {
        TREE_PLANTING,
        SOLAR,
        WIND,
        REFORESTATION
    }

    /// @notice Stored metadata and verification state for each carbon credit token ID.
    struct CarbonCredit {
        ActivityType activityType;
        uint256 carbonTons;
        bytes32 verificationHash;
        uint256 issuedAt;
        address verifiedBy;
        bool isFraudFlagged;
    }

    uint256 private _nextTokenId;
    mapping(uint256 => CarbonCredit) private _credits;

    event CreditMinted(
        uint256 indexed tokenId,
        address indexed to,
        ActivityType activityType,
        uint256 carbonTons,
        bytes32 verificationHash,
        address verifiedBy
    );
    event CreditTraded(uint256 indexed tokenId, address indexed from, address indexed to, uint256 amount);
    event FraudFlagged(uint256 indexed tokenId, address indexed verifier);
    event CreditRetired(uint256 indexed tokenId, address indexed owner, uint256 amountBurned);

    /// @notice Creates the contract and assigns admin, minter, and verifier roles.
    /// @param baseUri Base metadata URI for ERC-1155 token metadata.
    /// @param admin Address that receives DEFAULT_ADMIN_ROLE.
    /// @param minter Address allowed to mint new credits.
    /// @param verifier Address allowed to flag credits as fraud.
    constructor(
        string memory baseUri,
        address admin,
        address minter,
        address verifier
    ) ERC1155(baseUri) {
        require(admin != address(0), "Admin cannot be zero address");
        require(minter != address(0), "Minter cannot be zero address");
        require(verifier != address(0), "Verifier cannot be zero address");

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(MINTER_ROLE, minter);
        _grantRole(VERIFIER_ROLE, verifier);

        _nextTokenId = 1;
    }

    /// @notice Mints a new carbon credit token with amount 1 and stores its verification metadata.
    /// @param to Recipient of the newly minted credit token.
    /// @param activityType_ Activity classification for the credit.
    /// @param carbonTons Amount of carbon represented by this credit.
    /// @param verificationHash IPFS/AI verification hash represented as bytes32.
    /// @return tokenId Newly assigned token ID.
    function mintCredit(
        address to,
        ActivityType activityType_,
        uint256 carbonTons,
        bytes32 verificationHash
    ) external onlyRole(MINTER_ROLE) nonReentrant returns (uint256 tokenId) {
        require(to != address(0), "Recipient cannot be zero address");
        require(carbonTons > 0, "Carbon tons must be greater than zero");
        require(verificationHash != bytes32(0), "Verification hash cannot be empty");

        tokenId = _nextTokenId;
        _nextTokenId += 1;

        _credits[tokenId] = CarbonCredit({
            activityType: activityType_,
            carbonTons: carbonTons,
            verificationHash: verificationHash,
            issuedAt: block.timestamp,
            verifiedBy: msg.sender,
            isFraudFlagged: false
        });

        _mint(to, tokenId, 1, "");

        emit CreditMinted(tokenId, to, activityType_, carbonTons, verificationHash, msg.sender);
    }

    /// @notice Transfers a carbon credit token amount from one account to another.
    /// @param from Address transferring the token.
    /// @param to Recipient address.
    /// @param tokenId Token ID to transfer.
    /// @param amount Amount to transfer.
    function transferCredit(address from, address to, uint256 tokenId, uint256 amount) external nonReentrant {
        require(_exists(tokenId), "Credit does not exist");
        require(!_credits[tokenId].isFraudFlagged, "Fraud-flagged credit is non-transferable");
        require(to != address(0), "Recipient cannot be zero address");
        require(amount > 0, "Amount must be greater than zero");

        safeTransferFrom(from, to, tokenId, amount, "");
        emit CreditTraded(tokenId, from, to, amount);
    }

    /// @notice Flags a credit as fraudulent.
    /// @dev Only accounts with VERIFIER_ROLE can call this function.
    /// @param tokenId Token ID to mark as fraud.
    function flagAsFraud(uint256 tokenId) external onlyRole(VERIFIER_ROLE) nonReentrant {
        require(_exists(tokenId), "Credit does not exist");
        require(!_credits[tokenId].isFraudFlagged, "Credit already flagged");

        _credits[tokenId].isFraudFlagged = true;
        emit FraudFlagged(tokenId, msg.sender);
    }

    /// @notice Retires a credit by burning the caller's entire balance for the token ID.
    /// @param tokenId Token ID to retire.
    function retireCredit(uint256 tokenId) external nonReentrant {
        require(_exists(tokenId), "Credit does not exist");

        uint256 holderBalance = balanceOf(msg.sender, tokenId);
        require(holderBalance > 0, "No balance available to retire");

        _burn(msg.sender, tokenId, holderBalance);
        emit CreditRetired(tokenId, msg.sender, holderBalance);
    }

    /// @notice Returns complete stored metadata for a carbon credit token ID.
    /// @param tokenId Token ID being queried.
    /// @return credit Full CarbonCredit struct.
    function getCredit(uint256 tokenId) external view returns (CarbonCredit memory credit) {
        require(_exists(tokenId), "Credit does not exist");
        credit = _credits[tokenId];
    }

    /// @notice Returns true if a token has been minted at least once.
    /// @param tokenId Token ID to check.
    /// @return isExisting True when metadata exists for the token ID.
    function exists(uint256 tokenId) external view returns (bool isExisting) {
        isExisting = _exists(tokenId);
    }

    /// @notice Indicates support for interfaces from ERC-1155 and AccessControl.
    /// @param interfaceId Interface identifier.
    /// @return True if supported.
    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC1155, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }

    /// @notice Internal check for whether a credit has been minted.
    /// @param tokenId Token ID to check.
    /// @return True if token metadata exists.
    function _exists(uint256 tokenId) internal view returns (bool) {
        return _credits[tokenId].issuedAt != 0;
    }
}
