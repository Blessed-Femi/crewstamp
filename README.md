# Crewstamp

[Live demo](https://crewstamp-sable.vercel.app/) · [Original payout](https://crewstamp-sable.vercel.app/#/receipts/dfda9ae2b613a278d3915528e9a878c83938ef162a4d0def439e78cdc5f63dbc) · [5 XLM adjustment](https://crewstamp-sable.vercel.app/#/receipts/0d81fa8df3b3a4bdaa34706b717042f1fbd2e892184707a5f9ebd3e49d72d64b)

**Pay a team in one Stellar transaction. If the job total changes, send only what’s still owed.**

Crewstamp is a hackathon prototype for **Stellar Testnet only**. Test XLM has no cash value.

## What it does

A producer pays three freelancers 125, 80 and 45 XLM after a shoot. Later, the second freelancer’s agreed total rises to 85 XLM. The producer reopens the list, keeps the same job reference and changes 80 to 85. Crewstamp checks confirmed payments and prepares **one payment of 5 XLM**. The other two freelancers receive nothing extra.

Each batch uses native XLM payment operations in one transaction. If any payment fails, none of the payments in that batch take effect. A network fee may still apply. Anyone with the transaction hash can check the receipt. No custom smart contract is required.

## Who it is for

Event organisers, small businesses and team leads who pay up to 20 people at once, revise amounts after a job and need a record of each payment.

## How to run

[Open the hosted demo](https://crewstamp-sable.vercel.app/) or follow these steps locally.

**Requirements** — Git, Node.js 22.12 or later, npm, internet access and a browser with local storage enabled. Tested with Node.js 24.1.0.

**Environment variables** — None. The demo needs no `.env` file, API key, database, secret key or wallet extension.

### One-time setup

```bash
git clone https://github.com/Blessed-Femi/crewstamp.git
cd crewstamp
npm ci
```

### Start the demo

```bash
npm run dev
```

Open the URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Keep the terminal open.

## Try the duplicate check

1. Open **New payout** and keep the three sample recipients. Alternatively, import [sample.csv](public/sample.csv) with the columns `name,address,amount`. Each amount is the person’s **target total for the job**.
2. Click **New reference** once. Keep that exact reference for the rest of the walkthrough. It appears publicly as the Stellar memo.
3. Select **Review payout**, check the addresses and click **Send 250.00 XLM**. Wait for **Payout verified**.
4. Return to **New payout**, click **Load example** and review again. You should see **Everyone is already paid** with no option to send another payment.
5. Select **Back to editor**. Change Tunde’s amount from 80 to 85, review and choose **Pay outstanding 5.00 XLM**.
6. Open [History](https://crewstamp-sable.vercel.app/#/history) on the hosted demo, or use the **History** tab if running locally. Search for your reference. Expect **255 XLM sent, three unique recipients and two confirmed batches**. Export the filtered CSV to see four payment rows, with each batch fee counted once.

[Editor screenshot](docs/payout.png) · [Review](docs/review.png) · [Receipt](docs/receipt.png) · [History](docs/history.png)

## Verify the Testnet transactions

Both transactions below used the reference `Crew-2026-12-28`. Open the Horizon links and compare the second recipient of the first batch with the only recipient of the adjustment. The destination ends in `7LDHGA`.

| Transaction | Payments | Fee | Stellar Horizon |
| --- | --- | --- | --- |
| [Original receipt](https://crewstamp-sable.vercel.app/#/receipts/dfda9ae2b613a278d3915528e9a878c83938ef162a4d0def439e78cdc5f63dbc) | 125 + 80 + 45 XLM | 0.00003 XLM | [3 operations](https://horizon-testnet.stellar.org/transactions/dfda9ae2b613a278d3915528e9a878c83938ef162a4d0def439e78cdc5f63dbc/operations) |
| [Adjustment receipt](https://crewstamp-sable.vercel.app/#/receipts/0d81fa8df3b3a4bdaa34706b717042f1fbd2e892184707a5f9ebd3e49d72d64b) | 5 XLM | 0.00001 XLM | [1 operation](https://horizon-testnet.stellar.org/transactions/0d81fa8df3b3a4bdaa34706b717042f1fbd2e892184707a5f9ebd3e49d72d64b/operations) |

The sender changed because the browser test reloaded the page between payments. The demo created a fresh temporary wallet and kept the earlier submission hash in browser storage.

Run this read-only check to verify both transaction hashes against Stellar Testnet and print the decoded payments.

```bash
npm run verify -- dfda9ae2b613a278d3915528e9a878c83938ef162a4d0def439e78cdc5f63dbc 0d81fa8df3b3a4bdaa34706b717042f1fbd2e892184707a5f9ebd3e49d72d64b
```

## Wallets and limits

- **Demo wallet.** Friendbot funds a temporary account. Reloading discards its key. Duplicate checks use up to 30 recent demo submissions in this browser on this site. Localhost and Vercel have separate histories.
- **Varial wallet (formerly Freighter).** Select Testnet in the extension, use a funded single-signature G account and click **Connect wallet**. Approve each payout in Varial. Click your address to refresh the balance or disconnect. Reconnect after a reload.
- **Matching.** Reuse the exact reference and recipient address for corrections. Choose a new reference for a different job. Connected wallet history checks the last 100 account transactions. Review checks up to 500. Both also check saved submissions. Only supported outgoing XLM batches from that wallet count. Check address changes manually.
- **Missing or uncertain payments.** Older transactions, cleared browser storage and Testnet resets can leave gaps. If a submission times out, look up its hash in **Receipts** before retrying.
- **Privacy.** Names stay in the editor. Addresses, amounts and references are public. Keep personal information out of references.
- **What’s simulated.** Sample names are fictional. Payments and receipts use the live Testnet. The automated Varial test simulates the extension and uses a disposable signer. Manual approval with an installed extension remains unverified.

## Tests and recovery

| Command | What it checks |
| --- | --- |
| `npm test` | Offline validation, signing, reconciliation, receipt, history and CSV tests |
| `npm run verify` | Checks the separate bundled **Design sprint** and **Crew bonus** examples against expected recipients, amounts and memos |
| `npm run build` | Type-checks the project and builds the site in `dist/` |
| `npm run browser` | Opens the built site in Google Chrome and verifies a live receipt |
| `npm run browser -- --send` | Sends the original payout and adjustment on Testnet and checks the CSV |
| `npm run browser:wallet -- --send` | Sends a Testnet payout through the simulated Varial connection and checks wallet history |

Build first for browser tests and have Google Chrome installed. After a Testnet reset, `npm run demo -- --seed` creates fresh accounts, submits two payouts and replaces the bundled examples and sample CSV. Published receipt links must be updated separately.

## License

[MIT](LICENSE)
