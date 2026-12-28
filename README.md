# Crewstamp

[Live demo on Vercel](https://crewstamp-sable.vercel.app/) · [View a verified 250 XLM receipt](https://crewstamp-sable.vercel.app/#/receipts/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9)

**Pay up to 20 people in one Stellar Testnet transaction and share one receipt.**

This hackathon prototype uses test XLM, which has no cash value.

## What it does

Imagine a producer owes three freelancers 125, 80 and 45 XLM after a shoot.

Crewstamp lets the producer review all three payments together and send 250 XLM in one transaction. If any payment fails, none of the recipients get paid. A network fee may still apply.

Each freelancer can use the same transaction hash to check their address and amount on Stellar.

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

You don't need a `.env` file, API key, wallet extension, secret key or database.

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

## Try a payout

1. Open **New payout**. Keep the three sample recipients or choose **Import CSV** and use [sample.csv](https://github.com/Blessed-Femi/crewstamp/blob/main/public/sample.csv). The required columns are `name,address,amount`.
2. Set one amount to zero to see the validation check. Restore the original amount to continue.
3. Select **Review payout**, check the addresses and amounts, then select **Send 250.00 XLM** if you kept the sample values.
4. Wait for **Payout verified**. Copy the transaction hash and paste it into **Receipts** to look up the payment again.

If the request times out, check the hash before sending again to avoid paying twice.

## What works and what's unfinished

| Feature | Status |
|---|---|
| Batch XLM payments | Working on Stellar Testnet |
| CSV import | Working |
| Recipient validation | Working |
| Transaction receipts | Working |
| Payment verification | Working |
| Personal wallet connection | Not implemented |
| Mainnet payments | Not supported |
| Persistent payment history | Browser storage only |

### What's real and what's mocked

- **Live on Testnet.** The app checks recipient accounts, signs in the browser and submits native XLM payments. Receipts use Stellar Horizon data. There is no custom smart contract.
- **Sample data.** The names and amounts are examples. The addresses are actual Testnet accounts. The payments and receipts are real Testnet transactions.
- **Temporary wallet.** Stellar Friendbot funds the demo wallet. Refreshing the page discards its key.
- **Privacy and history.** Names stay in the editor. Addresses, amounts and memos are public. The browser stores the last 30 submission hashes locally. Testnet resets can erase accounts and receipts.
- **Open dependency issue.** During the clean installation, npm reported two high-severity findings. They remain unresolved.

## Verify the demo

These are successful transactions submitted to Stellar Testnet.

| Payout | Recipients | Total | Transaction hash |
| --- | ---: | ---: | --- |
| Design sprint | 3 | 250 XLM | [0ba49f37…7401ee9](https://horizon-testnet.stellar.org/transactions/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9) |
| Crew bonus | 2 | 25 XLM | [824d3a8c…bb39051](https://horizon-testnet.stellar.org/transactions/824d3a8c2788b1b85eedea7d0732f022df66eae017a5de702897022a8bb39051) |

Open either transaction on Stellar Horizon and check that `successful` is `true`.

You can check both payouts against the expected addresses, amounts and memos with this command.

```bash
npm run verify
```

Run the offline automated tests with this command.

```bash
npm test
```
