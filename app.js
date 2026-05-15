const CONTRACT_ADDRESS = '0x7576F676E979D61432cF8dc0418d1866D35Ead0d';

const CONTRACT_ABI = [
    {
        "inputs": [{"internalType": "uint128", "name": "amount", "type": "uint128"}],
        "name": "receiveCoin",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "address", "name": "to", "type": "address"}, {"internalType": "uint128", "name": "amount", "type": "uint128"}],
        "name": "sendTransaction",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "address", "name": "user", "type": "address"}],
        "name": "getBalance",
        "outputs": [{"internalType": "uint128", "name": "", "type": "uint128"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "address", "name": "user", "type": "address"}],
        "name": "getUnspentCount",
        "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [],
        "name": "getUTXOCount",
        "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "inputs": [{"internalType": "uint256", "name": "index", "type": "uint256"}],
        "name": "getUTXO",
        "outputs": [
            {"internalType": "uint128", "name": "amount", "type": "uint128"},
            {"internalType": "address", "name": "owner", "type": "address"},
            {"internalType": "bool", "name": "spent", "type": "bool"}
        ],
        "stateMutability": "view",
        "type": "function"
    },
    {
        "anonymous": false,
        "inputs": [
            {"indexed": true, "internalType": "address", "name": "user", "type": "address"},
            {"indexed": false, "internalType": "uint128", "name": "amount", "type": "uint128"}
        ],
        "name": "CoinReceived",
        "type": "event"
    },
    {
        "anonymous": false,
        "inputs": [
            {"indexed": true, "internalType": "address", "name": "from", "type": "address"},
            {"indexed": true, "internalType": "address", "name": "to", "type": "address"},
            {"indexed": false, "internalType": "uint128", "name": "amount", "type": "uint128"}
        ],
        "name": "CoinSent",
        "type": "event"
    },
    {
        "inputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
        "name": "utxos",
        "outputs": [
            {"internalType": "uint128", "name": "amount", "type": "uint128"},
            {"internalType": "address", "name": "owner", "type": "address"},
            {"internalType": "bool", "name": "spent", "type": "bool"}
        ],
        "stateMutability": "view",
        "type": "function"
    }
];

class UTXOWallet {
    constructor() {
        this.userAddress = null;
        this.web3 = null;
        this.contract = null;
        this.connected = false;
        this.initialBalance = 500000; // Rp 500.000
        this.denominations = [100000, 50000, 20000, 10000, 5000, 2000, 1000];
        this.transactions = [];
        this.eventListeners = []; // Track event listeners untuk cleanup
    }

    async connectWallet() {
        try {
            if (typeof window.ethereum !== 'undefined') {
                const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
                this.userAddress = accounts[0];
                this.web3 = new Web3(window.ethereum);
                this.contract = new this.web3.eth.Contract(CONTRACT_ABI, CONTRACT_ADDRESS);
                this.connected = true;
                this.listenToEvents();
                return this.userAddress;
            } else {
                throw new Error('MetaMask tidak terinstal. Silakan install MetaMask extension');
            }
        } catch (error) {
            throw error;
        }
    }

    listenToEvents() {
        if (!this.contract) return;
        
        // Clear old listeners to prevent duplicates
        this.eventListeners.forEach(listener => {
            if (listener) listener.unsubscribe();
        });
        this.eventListeners = [];
        
        // Listen to CoinReceived events
        const receivedListener = this.contract.events.CoinReceived()
            .on('data', (event) => {
                // Check if transaction already exists to prevent duplicates
                const exists = this.transactions.some(tx => tx.txHash === event.transactionHash);
                if (exists) return;
                
                const tx = {
                    type: 'RECEIVE',
                    from: 'Network',
                    to: event.returnValues.user,
                    amount: parseInt(event.returnValues.amount),
                    timestamp: new Date().toLocaleString('id-ID'),
                    txHash: event.transactionHash
                };
                this.transactions.unshift(tx);
                updateUI();
            });
        this.eventListeners.push(receivedListener);

        // Listen to CoinSent events
        const sentListener = this.contract.events.CoinSent()
            .on('data', (event) => {
                // Check if transaction already exists to prevent duplicates
                const exists = this.transactions.some(tx => tx.txHash === event.transactionHash);
                if (exists) return;
                
                const tx = {
                    type: 'SEND',
                    from: event.returnValues.from,
                    to: event.returnValues.to,
                    amount: parseInt(event.returnValues.amount),
                    timestamp: new Date().toLocaleString('id-ID'),
                    txHash: event.transactionHash
                };
                this.transactions.unshift(tx);
                updateUI();
            });
        this.eventListeners.push(sentListener);
    }

    breakDownAmount(amount) {
        const breakdown = [];
        let remaining = amount;
        for (let denom of this.denominations) {
            while (remaining >= denom) {
                breakdown.push(denom);
                remaining -= denom;
            }
        }
        if (remaining > 0) breakdown.push(remaining);
        return breakdown;
    }

    async receiveCoin(amount) {
        if (!this.contract) throw new Error('Contract not initialized');
        try {
            const tx = await this.contract.methods.receiveCoin(amount).send({
                from: this.userAddress
            });
            return tx;
        } catch (error) {
            throw new Error('Failed to receive coin: ' + error.message);
        }
    }

    async sendTransaction(toAddress, amount) {
        if (!this.contract) throw new Error('Contract not initialized');
        try {
            const tx = await this.contract.methods.sendTransaction(toAddress, amount).send({
                from: this.userAddress
            });
            return tx;
        } catch (error) {
            throw new Error('Failed to send: ' + error.message);
        }
    }

    async getBalance(address) {
        if (!this.contract) return 0;
        try {
            const balance = await this.contract.methods.getBalance(address).call();
            return parseInt(balance);
        } catch (error) {
            console.error('Error getting balance:', error);
            return 0;
        }
    }

    async getUnspentCount(address) {
        if (!this.contract) return 0;
        try {
            const count = await this.contract.methods.getUnspentCount(address).call();
            return parseInt(count);
        } catch (error) {
            console.error('Error getting unspent count:', error);
            return 0;
        }
    }

    async getUTXOCount() {
        if (!this.contract) return 0;
        try {
            const count = await this.contract.methods.getUTXOCount().call();
            return parseInt(count);
        } catch (error) {
            console.error('Error getting UTXO count:', error);
            return 0;
        }
    }

    async getUTXOs() {
        if (!this.contract) return [];
        try {
            const count = await this.getUTXOCount();
            const utxos = [];
            for (let i = 0; i < count; i++) {
                const utxo = await this.contract.methods.getUTXO(i).call();
                if (utxo.owner.toLowerCase() === this.userAddress.toLowerCase() && !utxo.spent) {
                    utxos.push({
                        index: i,
                        amount: parseInt(utxo.amount),
                        owner: utxo.owner,
                        spent: utxo.spent
                    });
                }
            }
            return utxos;
        } catch (error) {
            console.error('Error getting UTXOs:', error);
            return [];
        }
    }
}

// Format rupiah
function formatRupiah(num) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(num);
}

// Connect MetaMask
async function connectWallet() {
    try {
        // Ensure wallet is initialized
        if (!wallet) {
            if (typeof Web3 !== 'undefined') {
                wallet = new UTXOWallet();
            } else {
                throw new Error('Web3 tidak tersedia. Silakan refresh halaman.');
            }
        }

        const btn = document.getElementById('walletBtn');
        btn.disabled = true;
        btn.textContent = 'Menghubungkan...';

        const address = await wallet.connectWallet();
        
        // Auto-give 500k Rp if balance is 0 (first time)
        const balance = await wallet.getBalance(address);
        if (balance === 0) {
            try {
                btn.textContent = 'Memberikan Saldo Awal...';
                await wallet.receiveCoin(500000);
                showMessage('✓ Saldo awal 500k Rp diterima!', 'success');
            } catch (error) {
                console.error('Error receiving initial coin:', error);
            }
        }
        
        btn.classList.add('connected');
        btn.textContent = '✓ Connected';
        document.getElementById('walletAddressDisplay').textContent = `${address}`;
        document.getElementById('walletAddressDisplay').style.display = 'block';
        document.getElementById('statusText').textContent = 'Status: Connected';
        document.getElementById('statusText').classList.remove('disconnected');
        document.getElementById('statusText').classList.add('connected');
        document.getElementById('sendBtn').disabled = false;

        showMessage(`✓ Connected to ${address.slice(0, 10)}...`, 'success');
        
        // Update UI dengan delay untuk memastikan blockchain sudah update
        setTimeout(() => {
            updateUI();
        }, 1500);
        
        // Update lagi setelah beberapa detik
        setTimeout(() => {
            updateUI();
        }, 4000);
    } catch (error) {
        document.getElementById('walletBtn').disabled = false;
        document.getElementById('walletBtn').textContent = 'Connect Wallet';
        showMessage(error.message, 'error');
    }
}

async function updateUI() {
    if (!wallet.connected) {
        document.getElementById('balance').textContent = 'Rp 0';
        document.getElementById('availableBalance').textContent = 'Rp 0';
        document.getElementById('unspentCount').textContent = '0';
        document.getElementById('spentCount').textContent = '0';
        document.getElementById('totalUtxos').textContent = '0';
        document.getElementById('transactionCount').textContent = '0';
        return;
    }

    try {
        // Fetch data dari contract
        const balance = await wallet.getBalance(wallet.userAddress);
        const unspentCount = await wallet.getUnspentCount(wallet.userAddress);
        const totalCount = await wallet.getUTXOCount();
        const utxos = await wallet.getUTXOs();

        // Calculate spent count - optimized untuk menghindari race condition
        let spentCount = 0;
        let myUtxoCount = 0;
        
        // Loop through all UTXOs
        for (let i = 0; i < totalCount; i++) {
            try {
                const utxo = await wallet.contract.methods.getUTXO(i).call();
                // Check if UTXO belongs to current user
                if (utxo.owner.toLowerCase() === wallet.userAddress.toLowerCase()) {
                    myUtxoCount++;
                    if (utxo.spent) {
                        spentCount++;
                    }
                }
            } catch (error) {
                console.warn(`Error reading UTXO ${i}:`, error);
                continue;
            }
        }

        // Update UI
        document.getElementById('balance').textContent = formatRupiah(balance);
        document.getElementById('availableBalance').textContent = formatRupiah(balance);
        document.getElementById('unspentCount').textContent = unspentCount;
        document.getElementById('spentCount').textContent = spentCount;
        document.getElementById('totalUtxos').textContent = totalCount;
        document.getElementById('transactionCount').textContent = wallet.transactions.length;

        // Update breakdown preview when amount input changes
        const amountInput = document.getElementById('amount');
        if (amountInput.value) {
            const amount = parseInt(amountInput.value);
            const breakdown = wallet.breakDownAmount(amount);
            
            // Update denomination breakdown display
            const breakdownHtml = `
                <strong>Pecahan otomatis:</strong><br>
                ${breakdown.map(d => `<div class="denomination-item">${formatRupiah(d)}</div>`).join('')}
            `;
            document.getElementById('denominationBreakdown').innerHTML = breakdownHtml;
            document.getElementById('denominationBreakdown').style.display = 'block';

            // Update transaction details textarea
            const detailsText = `Rincian Transaksi:
Jumlah: ${formatRupiah(amount)}

Pecahan Rupiah:
${breakdown.map((d, idx) => `${idx + 1}. ${formatRupiah(d)}`).join('\n')}

Total Pecahan: ${breakdown.length} item(s)`;
            document.getElementById('transactionDetails').value = detailsText;
        } else {
            document.getElementById('denominationBreakdown').style.display = 'none';
            document.getElementById('transactionDetails').value = '';
        }

        // Update UTXO List
        await updateUTXOList();

        // Update Transaction History
        updateTransactionHistory();

    } catch (error) {
        console.error('Error updating UI:', error);
    }
}

// Function to update UTXO List
async function updateUTXOList() {
    try {
        if (!wallet.connected) {
            document.getElementById('utxoListBody').innerHTML = '<div class="empty-state">Hubungkan wallet untuk melihat UTXO</div>';
            return;
        }

        const utxos = await wallet.getUTXOs();
        const utxoListBody = document.getElementById('utxoListBody');

        if (utxos.length === 0) {
            utxoListBody.innerHTML = '<div class="empty-state">Tidak ada UTXO aktif</div>';
            return;
        }

        const utxoHtml = utxos.map((utxo, idx) => `
            <div class="data-list-item active">
                <div>UTXO_${utxo.index}</div>
                <div class="tx-address">${utxo.owner.slice(0, 10)}...</div>
                <div>${formatRupiah(utxo.amount)}</div>
                <div><span class="status-badge active">Active</span></div>
            </div>
        `).join('');

        utxoListBody.innerHTML = utxoHtml;
    } catch (error) {
        console.error('Error updating UTXO list:', error);
        document.getElementById('utxoListBody').innerHTML = '<div class="empty-state">Error loading UTXO list</div>';
    }
}

// Function to update Transaction History
function updateTransactionHistory() {
    try {
        const transactionListBody = document.getElementById('transactionListBody');
        
        if (!wallet.transactions || wallet.transactions.length === 0) {
            transactionListBody.innerHTML = '<div class="empty-state">Belum ada transaksi</div>';
            return;
        }

        const txHtml = wallet.transactions.map((tx, idx) => {
            const isReceive = tx.type === 'RECEIVE';
            const fromAddr = isReceive ? 'Network' : tx.from;
            const toAddr = isReceive ? tx.to : tx.to;
            
            return `
                <div class="data-list-item">
                    <div class="tx-address">${fromAddr.slice(0, 10)}${typeof fromAddr !== 'string' || fromAddr === 'Network' ? '' : '...'}</div>
                    <div class="tx-address">${toAddr.slice(0, 10)}...</div>
                    <div>${formatRupiah(tx.amount)}</div>
                    <div style="font-size: 10px; opacity: 0.7;">${tx.timestamp}</div>
                </div>
            `;
        }).join('');

        transactionListBody.innerHTML = txHtml;
    } catch (error) {
        console.error('Error updating transaction history:', error);
        document.getElementById('transactionListBody').innerHTML = '<div class="empty-state">Error loading history</div>';
    }
}

function showMessage(message, type = 'success') {
    const container = document.getElementById('message');
    container.innerHTML = `<div class="message ${type}">${message}</div>`;
    setTimeout(() => {
        container.innerHTML = '';
    }, 4000);
}

async function sendTransaction() {
    try {
        if (!wallet.connected) {
            throw new Error('Silakan connect wallet terlebih dahulu');
        }

        const toAddress = document.getElementById('toAddress').value.trim();
        const amount = parseInt(document.getElementById('amount').value);

        if (!toAddress) throw new Error('Masukkan address tujuan');
        if (!amount || amount <= 0) throw new Error('Masukkan jumlah yang valid');
        if (!wallet.web3.utils.isAddress(toAddress)) throw new Error('Address tidak valid');

        const currentBalance = await wallet.getBalance(wallet.userAddress);
        if (currentBalance < amount) {
            throw new Error(`Saldo tidak cukup. Saldo anda: ${formatRupiah(currentBalance)}`);
        }

        const btn = document.getElementById('sendBtn');
        btn.disabled = true;
        btn.textContent = 'Sedang mengirim...';

        await wallet.sendTransaction(toAddress, amount);

        document.getElementById('toAddress').value = '';
        document.getElementById('amount').value = '';
        document.getElementById('denominationBreakdown').style.display = 'none';

        btn.disabled = false;
        btn.textContent = 'Send Transaction';

        showMessage(`✓ Transfer ${formatRupiah(amount)} to ${toAddress.slice(0, 10)}... Berhasil!`, 'success');
        
        // Update UI dengan delay untuk memastikan blockchain sudah update
        setTimeout(() => {
            updateUI();
        }, 1500);
        
        // Update lagi setelah beberapa detik untuk memastikan
        setTimeout(() => {
            updateUI();
        }, 4000);
    } catch (error) {
        const btn = document.getElementById('sendBtn');
        btn.disabled = false;
        btn.textContent = 'Send Transaction';
        showMessage(error.message, 'error');
    }
}

// Ensure Web3 is loaded before using wallet
let wallet;
document.addEventListener('DOMContentLoaded', function() {
    if (typeof Web3 !== 'undefined') {
        wallet = new UTXOWallet();
    }
    
    // Real-time denomination preview when amount changes
    const amountInput = document.getElementById('amount');
    amountInput.addEventListener('input', function() {
        if (wallet && wallet.connected) {
            const amount = parseInt(this.value) || 0;
            if (amount > 0) {
                const breakdown = wallet.breakDownAmount(amount);
                const breakdownHtml = `
                    <strong>Pecahan otomatis:</strong><br>
                    ${breakdown.map(d => `<div class="denomination-item">${formatRupiah(d)}</div>`).join('')}
                `;
                document.getElementById('denominationBreakdown').innerHTML = breakdownHtml;
                document.getElementById('denominationBreakdown').style.display = 'block';

                const detailsText = `Rincian Transaksi:
Jumlah: ${formatRupiah(amount)}

Pecahan Rupiah:
${breakdown.map((d, idx) => `${idx + 1}. ${formatRupiah(d)}`).join('\n')}

Total Pecahan: ${breakdown.length} item(s)`;
                document.getElementById('transactionDetails').value = detailsText;
            } else {
                document.getElementById('denominationBreakdown').style.display = 'none';
                document.getElementById('transactionDetails').value = '';
            }
        }
    });
});
