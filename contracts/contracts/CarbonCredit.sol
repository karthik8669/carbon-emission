// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract CarbonCredit {
    struct Credit {
        uint256 id;
        string projectId;
        uint256 amountTonnes;
        address owner;
        bool retired;
    }

    uint256 private _creditCounter;
    mapping(uint256 => Credit) public credits;

    event CreditMinted(uint256 indexed id, string projectId, uint256 amountTonnes, address indexed owner);
    event CreditTransferred(uint256 indexed id, address indexed from, address indexed to);
    event CreditRetired(uint256 indexed id, address indexed owner);

    function mintCredit(string memory projectId, uint256 amountTonnes) external returns (uint256) {
        require(amountTonnes > 0, "Amount must be greater than zero");

        _creditCounter += 1;
        uint256 newId = _creditCounter;

        credits[newId] = Credit({
            id: newId,
            projectId: projectId,
            amountTonnes: amountTonnes,
            owner: msg.sender,
            retired: false
        });

        emit CreditMinted(newId, projectId, amountTonnes, msg.sender);
        return newId;
    }

    function transferCredit(uint256 creditId, address to) external {
        Credit storage credit = credits[creditId];
        require(credit.id != 0, "Credit does not exist");
        require(!credit.retired, "Credit already retired");
        require(credit.owner == msg.sender, "Only owner can transfer");
        require(to != address(0), "Invalid recipient");

        address previousOwner = credit.owner;
        credit.owner = to;

        emit CreditTransferred(creditId, previousOwner, to);
    }

    function retireCredit(uint256 creditId) external {
        Credit storage credit = credits[creditId];
        require(credit.id != 0, "Credit does not exist");
        require(credit.owner == msg.sender, "Only owner can retire");
        require(!credit.retired, "Already retired");

        credit.retired = true;
        emit CreditRetired(creditId, msg.sender);
    }
}
