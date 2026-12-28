# Crewstamp

[Live demo on Vercel](https://crewstamp-sable.vercel.app/) · [View a verified 250 XLM receipt](https://crewstamp-sable.vercel.app/#/receipts/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9)

**Pay up to 20 people in one Stellar Testnet transaction, check who has already been paid and send only the outstanding balance.**

This hackathon prototype uses test XLM, which has no cash value.

## What it does

Imagine a producer owes three freelancers 125, 80 and 45 XLM after a shoot.

Crewstamp lets the producer review all three payments together and send 250 XLM in one transaction. If any payment fails, none of the recipients get paid. A network fee may still apply.

Each freelancer can use the same transaction hash to check their address and amount on Stellar. If a worker’s agreed total changes from 80 to 85 XLM, the producer can reuse the job reference and pay just the extra 5 XLM.

## Who it is for

Small business owners, event organisers and team leads who pay several people at once and need a way to show who was paid.

## How to run

[Open Crewstamp on Vercel](https://crewstamp-sable.vercel.app/) to try the demo without installing anything. To run it locally, follow the steps below.

### Requirements

- Git
- Node.js 22.12 or later
- npm
- Internet connection

Tested with Node.js 24.1.0.

### Environment variables

None required.

The demo runs without a `.env` file, API key, wallet extension, secret key or database. Enable local storage so Crewstamp can keep track of submissions.

### One-time setup

```bash
git clone https://github.com/Blessed-Femi/crewstamp.git
cd crewstamp
npm ci
```

### Start the browser demo

```bash
npm run dev
```

Open the URL printed in your terminal, usually [http://localhost:5173](http://localhost:5173).

Keep the terminal open while using the app.

## Try a payout and check for duplicates

1. On **New payout**, use the sample team or import [sample.csv](public/sample.csv). The columns are `name,address,amount`. Each amount is the **target total** for that person on this job.
2. Choose a public **Payout reference**. Use the exact same reference for every update to a job. **New reference** generates a fresh one for a different job. The initial suggestion uses today’s UTC date.
3. Click **Review payout**, check the addresses and send 250 Testnet XLM with the sample values. Wait for **Payout verified**.
4. Return to **New payout**, click **Load example** and keep the same reference. Review should show everyone is already paid and offer no send button.
5. Change Tunde’s target from 80 to 85 XLM. Review should now offer **Pay outstanding 5.00 XLM**. Only Tunde receives another payment.
6. Open **History**. Filter by reference, address, hash or status. **Export CSV** downloads the matching batches, with one row per payment and the network fee counted once per batch.

[See the original 250 XLM payment](https://crewstamp-sable.vercel.app/#/receipts/dfda9ae2b613a278d3915528e9a878c83938ef162a4d0def439e78cdc5f63dbc) · [See the 5 XLM adjustment](https://crewstamp-sable.vercel.app/#/receipts/0d81fa8df3b3a4bdaa34706b717042f1fbd2e892184707a5f9ebd3e49d72d64b)

Screenshots · [Payout editor](docs/payout.png) · [Review](docs/review.png) · [Receipt](docs/receipt.png) · [History](docs/history.png)

## Two ways to pay

- **Demo wallet.** Friendbot funds a temporary Testnet account. Refreshing discards the key. History and duplicate checks use up to 30 recent demo submissions saved in this browser on this site, including earlier demo sessions.
- **Varial wallet (formerly Freighter).** Set the extension to Stellar Testnet and use a funded, single-signature G account. Click **Connect wallet**, approve access and review the balance. Approve each transaction in Varial. Click your address to refresh or disconnect. Reconnect after a reload.

## What works and what’s unfinished

- **Real Testnet payments.** The sample names and amounts are examples. The addresses, payments and Horizon receipts are real Testnet data. The app uses native XLM payments. No custom contract or Mainnet transfers.
- **Matching rules.** Crewstamp compares the exact public reference and recipient address. It subtracts confirmed payments, flags missing addresses and blocks overpayments. It can’t identify a person whose address changed. Check address changes manually.
- **History limits.** Connected wallet history checks the most recent 100 account transactions. Review checks up to 500, plus saved submissions. Both support direct XLM payment batches from one sender with a text memo or no memo. Older payments, cleared storage, changed references, unsupported transactions and Testnet resets can leave gaps. If a submission times out, verify its hash in **Receipts** before retrying.
- **Privacy.** Names stay in the editor. Addresses, amounts and references are public. Keep private information out of the reference. The app saves up to 30 hashes and references per wallet in browser storage.
- **Testing limits.** Automated wallet tests simulate the extension. A manual approval with the installed Varial extension still needs verification.

## Verify the demo

These are successful transactions submitted to Stellar Testnet.

| Payout | Recipients | Total | Transaction hash |
| --- | ---: | ---: | --- |
| Design sprint | 3 | 250 XLM | [0ba49f37…7401ee9](https://horizon-testnet.stellar.org/transactions/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9) |
| Crew bonus | 2 | 25 XLM | [824d3a8c…bb39051](https://horizon-testnet.stellar.org/transactions/824d3a8c2788b1b85eedea7d0732f022df66eae017a5de702897022a8bb39051) |

Open either transaction on Stellar Horizon and check that `successful` is `true`.

Check the two examples in the table against their expected addresses, amounts and memos.

```bash
npm run verify
```

Run the offline tests.

```bash
npm test
```

For browser checks, build with `npm run build` first. Run `npm run browser` with Google Chrome installed. Add `-- --send` to submit both Testnet payments in the walkthrough. `npm run browser:wallet -- --send` uses a simulated extension and a disposable Testnet signer.

After a Testnet reset, `npm run demo -- --seed` creates new sample accounts and replaces the bundled examples and CSV. Update any published links separately.

## License

[MIT](LICENSE)
