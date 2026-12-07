# ReMarket — Second-Hand Marketplace with Escrow

- **Course** · Blockchain, Duy Tan University
- **Project type** · Ethereum smart contract prototype, tested locally on Ganache
- **Repository** · [Secondhand-Market](https://github.com/TNT87-zd/Secondhand-Market)

## Project team

| Member | Student ID | Share of project work |
| --- | --- | ---: |
| Nhat Truong | 29211164915 | 60% |
| Nguyen Van Nhan | Pending confirmation | 40% |

Both members contributed to the system. The percentages describe each member’s share of the overall project. The team’s work covered the smart contracts, the web interface, automated tests, documentation, and the live demo.

## 1. Project overview

In second-hand sales, buyers risk paying for goods that never arrive, and sellers need evidence that funds are available before shipping. ReMarket records listings and orders on a local Ethereum network. When a buyer pays the listed price, a separate Escrow contract holds the ETH. The seller receives it when the buyer confirms delivery or the arbiter rules in the seller’s favor. The buyer can cancel before shipment or receive a refund through dispute resolution.

The prototype uses test ETH. The contracts enforce payment and order rules, while the parties handle physical delivery outside the blockchain.

## 2. Architecture and tools

| Technology | Purpose |
| --- | --- |
| Solidity | The contracts declare `^0.8.20`. Hardhat compiles them with Solidity 0.8.24. |
| Hardhat, Chai, and ethers | Compile, deploy, test, and report gas usage. |
| Ganache | Local Ethereum RPC at `http://127.0.0.1:7545` with chain ID `1337`. |
| MetaMask | Connects local test wallets and signs transactions. |
| HTML, CSS, JavaScript, and ethers.js v6 | The main ReMarket frontend reads contracts and submits transactions. |
| Truffle | An alternative local network configuration is included. The documented workflow uses Hardhat. |

```mermaid
flowchart LR
    U[Seller / Buyer / Arbiter] --> UI[ReMarket frontend]
    UI --> MM[ethers.js and MetaMask]
    MM --> RPC[Ganache RPC]
    RPC --> M[Marketplace.sol]
    M --> E[Escrow.sol]
    E --> S[Seller payout]
    E --> B[Buyer refund]
```

[Marketplace.sol](contracts/Marketplace.sol) stores listings, orders, roles, and order states. Its constructor deploys [Escrow.sol](contracts/Escrow.sol), which holds ETH by order ID. Marketplace is the only contract authorized to call Escrow’s `deposit` and `release` methods.

| Path | Contents |
| --- | --- |
| `contracts/` | Marketplace rules and Escrow custody |
| `scripts/deploy.js` | Hardhat deployment and frontend configuration export |
| `test/Marketplace.test.js` | Automated contract tests |
| `frontend/index.html` | Main marketplace interface |
| `frontend/index-premium.html` and `frontend/index-premium-preview.html` | Alternate frontend views |
| `frontend/contract.js` | Marketplace address and ABI generated at deployment |
| `hardhat.config.js` and `truffle-config.js` | Compiler and local network configuration |
| `docs/images/` | Original screenshots from the local demo and test run |

The main interface provides Marketplace, My Orders, Disputes, Activity, and How It Works views. Listings can be searched and sorted. The Disputes tab is shown to the arbiter. For write actions, the interface shows a confirmation dialog and uses ethers.js `staticCall` before asking MetaMask to sign. After mining, the receipt supplies the actual gas used. The Marketplace Activity view shows up to 40 recent Marketplace events.

## 3. Roles and order states

The recorded Ganache demo uses account 0 for both Owner and Arbiter, account 1 for Seller, and account 2 for Buyer. Seller and Buyer permissions depend on the specific listing or order.

| Function | Authorized caller | Condition and result |
| --- | --- | --- |
| `listItem(name, price)` | Any account | A nonempty name and positive price create an active listing. Emits `ItemListed`. |
| `delistItem(itemId)` | Listing seller | Deactivates an active listing. Emits `ItemDelisted`. |
| `buyItem(itemId)` | Buyer other than the seller | Requires an active listing and the exact ETH price. Deactivates the listing, deposits ETH, and creates a `Paid` order. |
| `markShipped(orderId)` | Order seller | Moves a `Paid` order to `Shipped`. |
| `cancelOrder(orderId)` | Order buyer | Moves a `Paid` order to `Refunded` and returns the deposit. |
| `confirmDelivery(orderId)` | Order buyer | Moves a `Shipped` order to `Completed` and pays the seller. |
| `raiseDispute(orderId)` | Order buyer or seller | Moves a `Shipped` order to `Disputed`. |
| `resolveDispute(orderId, payoutToSeller)` | Arbiter who is neither party | Resolves a `Disputed` order. `true` pays the seller and completes the order. `false` refunds the buyer. |
| `setArbiter(newArbiter)` | Owner | Updates the arbiter to a nonzero address. Emits `ArbiterChanged`. |

```mermaid
stateDiagram-v2
    [*] --> Paid: buyItem
    Paid --> Shipped: markShipped
    Paid --> Refunded: cancelOrder
    Shipped --> Completed: confirmDelivery
    Shipped --> Disputed: raiseDispute
    Disputed --> Completed: resolveDispute(true)
    Disputed --> Refunded: resolveDispute(false)
```

`Completed` and `Refunded` are terminal states. The `Order` struct stores `buyer`, `state`, `createdAt`, `seller`, `itemId`, and `amount`.

## 4. Local setup and deployment

Install Node.js, Ganache, MetaMask, and Python 3 for the local web server. From the repository root, install dependencies and run the test suite:

```bash
npm ci
npm test
```

In Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution blocks the PowerShell shims. `npm test` compiles the contracts as needed and runs the tests on Hardhat Network.

For the browser demo, open the saved Ganache workspace `SECONDHAND MARKET` if it is available. Configure MetaMask with RPC URL `http://127.0.0.1:7545` and chain ID `1337`, then select the funded local test wallets. Ganache may display network ID `5777`. MetaMask expects the chain ID `1337` from the Hardhat configuration.

Deploy when setting up a fresh workspace or when there is no Marketplace bytecode at the address in `frontend/contract.js`:

```bash
npx hardhat run scripts/deploy.js --network ganache
```

The script uses the first configured signer as both deployer and initial arbiter. It writes the new Marketplace address and ABI to `frontend/contract.js`. A new deployment starts with empty listings and orders. Reuse the previous contract when you want to show existing demo orders.

Start the web server from the repository root:

```bash
python -m http.server 3000 --bind 127.0.0.1 --directory frontend
```

Open `http://127.0.0.1:3000` and connect MetaMask. Check the wallet and network after switching accounts. The frontend targets the saved Ganache workspace through MetaMask. It loads ethers.js from a CDN.

![Figure 01 — Local web server running](docs/images/01_chay_web_server.png)

*Figure 01. The frontend is served on port 3000.*

![Figure 02 — Ganache workspace and accounts](docs/images/02_ganache_workspace_accounts.png)

*Figure 02. Local Ganache workspace with funded test accounts.*

## 5. Recorded demo

The following screenshots come from the original local demo. Their filenames and on-screen labels reflect the original captures. Listing names are user-supplied and stay as recorded on-chain.

| Order | Item shown | Price | Scenario |
| --- | --- | ---: | --- |
| #1 | iPhone 18 Pro | 0.2 ETH | Buyer confirms delivery |
| #2 | LapTop Dell | 0.3 ETH | Buyer cancels before shipment |
| #3 | Samsung Galaxy | 0.5 ETH | Arbiter pays the seller |
| #4 | Sony headphones | 0.4 ETH | Arbiter refunds the buyer |

### 5.1. Purchase and delivery

1. The seller lists an item with `listItem`. The listing appears after the transaction is mined.
2. The buyer confirms the purchase in MetaMask. `buyItem` checks the exact price, deposits the ETH in Escrow, and creates a `Paid` order.
3. The seller uses `markShipped` to move the order to `Shipped`.
4. The buyer uses `confirmDelivery` to move the order to `Completed` and release ETH to the seller.

![Figure 03 — Seller listing](docs/images/03_seller_dang_ban_san_pham.png)

*Figure 03. The seller’s listing is visible in the Marketplace.*

![Figure 04 — MetaMask purchase confirmation](docs/images/04_buyer_xac_nhan_mua_metamask.png)

*Figure 04. MetaMask asks the buyer to confirm the purchase transaction.*

![Figure 05 — Purchase completed and ETH deposited](docs/images/05_buyer_thanh_toan_escrow.png)

*Figure 05. ReMarket reports that the purchase succeeded and Escrow is holding the ETH.*

![Figure 06 — Seller marks the order as shipped](docs/images/06_seller_da_gui_hang.png)

*Figure 06. The seller marks order #1 as shipped.*

![Figure 07 — Buyer completes delivery confirmation](docs/images/07_buyer_xac_nhan_hoan_tat.png)

*Figure 07. ReMarket shows order #1 as completed and reports the seller payout.*

![Figure 08 — Ganache transaction history](docs/images/08_ganache_lich_su_giao_dich.png)

*Figure 08. Ganache lists the local contract transactions with their block and gas details.*

The buyer pays the listed ETH amount plus gas. The seller pays gas on transactions they sign, such as listing an item or marking it shipped. Comparing wallet balances before and after the demo requires accounting for those fees.

### 5.2. Buyer cancellation

The buyer cancels order #2 while it is `Paid`. `cancelOrder` moves it to `Refunded` and releases the deposit back to the buyer.

![Figure 09 — Buyer cancels and receives a refund](docs/images/09_buyer_huy_don_hoan_tien.png)

*Figure 09. ReMarket reports that the buyer was refunded.*

### 5.3. Dispute resolved in favor of the seller

The buyer raises a dispute on order #3 after the seller has marked it shipped. The arbiter selects the seller with `resolveDispute(orderId, true)`. The order becomes `Completed` and Escrow pays the seller.

![Figure 10 — Disputed order](docs/images/10_don_hang_dang_tranh_chap.png)

*Figure 10. The disputed order is waiting for the arbiter.*

![Figure 11 — Arbiter chooses who receives the deposit](docs/images/11_arbiter_chon_phuong_an_phan_xu.png)

*Figure 11. The arbiter can choose a seller payout or buyer refund.*

![Figure 12 — Arbiter awards the deposit to the seller](docs/images/12_arbiter_xu_cho_seller.png)

*Figure 12. The order is complete after the seller payout.*

### 5.4. Dispute resolved in favor of the buyer

For order #4, the arbiter chooses the buyer with `resolveDispute(orderId, false)`. The order becomes `Refunded` and Escrow returns the deposit.

![Figure 13 — Arbiter refunds the buyer](docs/images/13_arbiter_hoan_tien_buyer.png)

*Figure 13. ReMarket shows the refunded order and reports a successful transaction.*

## 6. Testing and security

The Hardhat suite passed **18 of 18 tests**. Six tests cover listing, purchase, delivery confirmation, pre-shipment cancellation, and both dispute outcomes. The other twelve tests each check at least one revert. The seller-delisting test also verifies a successful delist, and the delivery-state test checks both early and repeated confirmation.

Revert coverage includes the wrong payment amount, self-purchase, an already purchased item, an unauthorized caller, canceling after shipment, an arbiter who is a party to the order, a direct Escrow release call, and a second payout after a dispute was resolved.

```bash
npm test
npx hardhat test --grep WrongPayment
```

The single-test command is useful for showing the wrong-payment revert during the demo. The tests run against contracts on Hardhat Network. The screenshots in Section 5 capture a separate browser demo on Ganache.

![Figure 14 — Hardhat test scenarios](docs/images/14_ket_qua_hardhat_test.png)

*Figure 14. Original terminal capture of the three test groups. The latest test run prints the scenario names in English.*

### Security controls

- Marketplace checks the caller, payment amount, and current order state. Custom errors include `WrongPayment`, `NotBuyer`, `NotSeller`, `NotArbiter`, and `WrongState`.
- Escrow stores the Marketplace address as `immutable` and enforces it with `onlyMarketplace` on deposits and releases.
- Marketplace updates the order state before calling Escrow to release ETH. Escrow follows Checks-Effects-Interactions by clearing the order’s deposit before making the external ETH transfer.
- The arbiter can only resolve a `Disputed` order and is blocked from ruling on any order in which they are the buyer or seller.
- The main frontend escapes listing names before inserting them into HTML to reduce the risk of cross-site scripting.

- **Marketplace events** · `ItemListed`, `ItemDelisted`, `OrderCreated`, `OrderShipped`, `OrderCompleted`, `OrderRefunded`, `DisputeRaised`, `DisputeResolved`, and `ArbiterChanged`.
- **Escrow events** · `Deposited` and `Released`.

## 7. Gas measurements

The values below are the averages from the current Hardhat test run using Solidity 0.8.24, the optimizer enabled with 200 runs, and the Paris EVM target. Run `npm test` to reproduce the report.

| Marketplace method | Average gas |
| --- | ---: |
| `listItem` | 114,517 |
| `delistItem` | 27,972 |
| `buyItem` | 176,330 |
| `markShipped` | 30,042 |
| `confirmDelivery` | 45,049 |
| `cancelOrder` | 40,394 |
| `raiseDispute` | 28,421 |
| `resolveDispute` | 47,966 |
| `setArbiter` | 30,116 |

The `Order` struct packs `buyer` (20 bytes), `state` (1 byte), and `createdAt` (`uint40`, 5 bytes) together in one 32-byte storage slot. The contracts use custom errors to avoid revert strings, `calldata` to avoid copying the listing name into memory, and `immutable` for the fixed links between the contracts.

The pre-packing baseline is **unmeasured**. A gas report screenshot is not included in `docs/images/`. The table uses the terminal output from the current test run.

## 8. Limitations and future work

- ReMarket has been exercised locally. Public testnet cost and reliability have yet to be evaluated.
- The project relies on a single arbiter and offers no automatic timeout for stalled orders or disputes.
- The app does not verify real-world shipment, delivery, or identity.
- Listings use illustrative icons and have no photo upload, IPFS metadata, or seller ratings.

Future work could add timeout-based refunds, delivery evidence, photo uploads through IPFS, seller reputation, and dispute resolution by multiple arbiters or a vote.

## 9. Conclusion

ReMarket demonstrates how contracts can hold payment, enforce order transitions, and record who received the funds. The local demo covers delivery confirmation, cancellation, and both dispute outcomes. The Hardhat suite verifies the payment, state, and access rules behind those workflows.
