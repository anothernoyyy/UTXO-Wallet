// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract UTXOWallet {
    struct UTXO {
        uint128 amount;
        address owner;
        bool spent;
    }

    UTXO[] public utxos;
    
    event CoinReceived(address indexed user, uint128 amount);
    event CoinSent(address indexed from, address indexed to, uint128 amount);

    // Terima koin - pecah menjadi UTXO kecil
    function receiveCoin(uint128 amount) external {
        require(amount > 0, "Invalid");
        
        // Denominations dari terbesar ke terkecil
        uint128[7] memory denominations = [uint128(100000), uint128(50000), uint128(20000), uint128(10000), uint128(5000), uint128(2000), uint128(1000)];
        uint128 remaining = amount;
        
        // Pecah menjadi UTXO sesuai pecahan
        for (uint256 i = 0; i < denominations.length && remaining > 0; i++) {
            while (remaining >= denominations[i]) {
                utxos.push(UTXO(denominations[i], msg.sender, false));
                remaining -= denominations[i];
            }
        }
        
        // Jika ada sisa yang tidak bisa dipecah
        if (remaining > 0) {
            utxos.push(UTXO(remaining, msg.sender, false));
        }
        
        emit CoinReceived(msg.sender, amount);
    }

    // Kirim koin dengan UTXO
    function sendTransaction(address to, uint128 amount) external {
        require(to != address(0) && amount > 0, "Invalid");
        require(getBalance(msg.sender) >= amount, "Insufficient");

        uint128 used = 0;
        uint256 len = utxos.length;
        
        // Mark UTXOs as spent - loop hingga cukup atau habis
        for (uint256 i = 0; i < len; i++) {
            if (used >= amount) break; // Stop jika sudah cukup
            if (utxos[i].owner == msg.sender && !utxos[i].spent) {
                used += utxos[i].amount;
                utxos[i].spent = true;
            }
        }

        // Output for recipient
        utxos.push(UTXO(amount, to, false));

        // Change if any
        uint128 change = used - amount;
        if (change > 0) {
            utxos.push(UTXO(change, msg.sender, false));
        }

        emit CoinSent(msg.sender, to, amount);
    }

    // Get balance
    function getBalance(address user) public view returns (uint128) {
        uint128 balance;
        uint256 len = utxos.length;
        for (uint256 i = 0; i < len; i++) {
            if (utxos[i].owner == user && !utxos[i].spent) {
                balance += utxos[i].amount;
            }
        }
        return balance;
    }

    // Get unspent count
    function getUnspentCount(address user) external view returns (uint256) {
        uint256 count;
        for (uint256 i = 0; i < utxos.length; i++) {
            if (utxos[i].owner == user && !utxos[i].spent) count++;
        }
        return count;
    }

    // Get UTXO count
    function getUTXOCount() external view returns (uint256) {
        return utxos.length;
    }

    // Get UTXO by index
    function getUTXO(uint256 index) external view returns (UTXO memory) {
        return utxos[index];
    }
}
