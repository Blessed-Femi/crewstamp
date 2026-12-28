# Crewstamp

[Launch Crewstamp](https://blessed-femi.github.io/crewstamp/) · [Verify a sample payout](https://blessed-femi.github.io/crewstamp/#/receipts/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9)

**Pay a crew in one Stellar Testnet transaction. Share one receipt.**

A producer wraps a shoot and owes three freelancers 125, 80 and 45 XLM. Sending each payment separately makes it easy to skip someone, pay twice or lose track of the receipts. Crewstamp lets the producer review the whole list, pay everyone together and send a single transaction hash that each freelancer can check.

For small teams, event organisers and freelance coordinators. This hackathon prototype uses **Stellar Testnet only**. Test XLM has no cash value.

![Crewstamp payout editor with three sample recipients](docs/payout.png)

## Run locally

Use Node.js 22.12+ (tested with 24.1) and npm. You need internet access for Stellar Testnet. No extension, API key, database or wallet setup is required.

```sh
git clone https://github.com/Blessed-Femi/crewstamp.git
cd crewstamp
npm ci
npm run dev
```

Open the local URL printed by Vite, usually [localhost:5173](http://localhost:5173).

## Judge walkthrough

1. Open **Receipts → Design sprint** to inspect a confirmed example immediately.
2. Return to **New payout**. Try the sample team, click a name to edit it or import [sample.csv](public/sample.csv). The CSV header is `name,address,amount`. Use 1–20 distinct active Testnet G addresses.
3. Change an amount to zero to see validation block the batch. Restore it and optionally add a public memo of up to 28 UTF-8 bytes.
4. Click **Review payout**, compare the full addresses and amounts, then **Send**. The app checks recipient accounts, requests test funds from Friendbot for a temporary wallet, signs in the tab and submits one transaction.
5. On the [receipt screen](docs/receipt.png), copy the hash or open **View on Horizon**. The receipt link works in another browser that can reach the same app URL. For remote judges, share the hash or Horizon link instead of a localhost URL.

## Verify the Testnet payouts

These transactions were confirmed on 28 December 2026. The links open Stellar's Horizon API. Look for `successful: true` and check the payments under **Operations**.

| Payout | XLM sent | Ledger | Network fee (XLM) | Transaction hash | Operations |
| --- | ---: | ---: | ---: | --- | --- |
| Design sprint | 125 + 80 + 45 | 6493317 | 0.00003 | [`0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9`](https://horizon-testnet.stellar.org/transactions/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9) | [3 payments](https://horizon-testnet.stellar.org/transactions/0ba49f37861fb8a3edbedf4d4d00cf0a8016c23e538aa1e48cf45ea987401ee9/operations) |
| Crew bonus | 12.5 + 12.5 | 6493318 | 0.00002 | [`824d3a8c2788b1b85eedea7d0732f022df66eae017a5de702897022a8bb39051`](https://horizon-testnet.stellar.org/transactions/824d3a8c2788b1b85eedea7d0732f022df66eae017a5de702897022a8bb39051) | [2 payments](https://horizon-testnet.stellar.org/transactions/824d3a8c2788b1b85eedea7d0732f022df66eae017a5de702897022a8bb39051/operations) |
| Chrome demo | 125 + 80 + 45 | 6493407 | 0.00003 | [`a4275689bd07b969941613525c4651cf1cb4ce04e4a69bd7f82253e2f08261e4`](https://horizon-testnet.stellar.org/transactions/a4275689bd07b969941613525c4651cf1cb4ce04e4a69bd7f82253e2f08261e4) | [3 payments](https://horizon-testnet.stellar.org/transactions/a4275689bd07b969941613525c4651cf1cb4ce04e4a69bd7f82253e2f08261e4/operations) |

Run `npm run verify` to check the two bundled examples against the expected recipients, amounts and memos. To check the browser payout separately, use:

```sh
npm run verify -- a4275689bd07b969941613525c4651cf1cb4ce04e4a69bd7f82253e2f08261e4
```

## Why Stellar

Stellar supports [multiple payment operations in one atomic transaction](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions). If one operation fails, none of the payments take effect. A failed transaction included in a ledger can still incur a fee. Native XLM payments cover this use case directly, so there is no custom contract ID.

- **Editor** · React and TypeScript running in Vite. [Validation](src/payroll.ts) checks public key checksums, duplicate destinations and positive amounts. It sums integer stroops, with 10,000,000 stroops per XLM. The 20-person cap is a product choice.
- **Payment** · The [transaction builder](src/stellar.ts) uses the Stellar JavaScript SDK, a fixed Testnet passphrase, native XLM, the SDK base fee per operation and a 180-second timeout. Testnet congestion can delay or reject a base-fee transaction.
- **Proof** · The [verifier](src/receipt.ts) checks Horizon's success record, decodes its transaction envelope, recomputes the Testnet hash and reads each payment from the envelope. It accepts standard single-source XLM payouts with a text memo or no memo. It relies on Horizon for ledger inclusion and outcome.
- **Privacy** · Names stay in the editor. Addresses, amounts and the optional memo are public to everyone. Only the latest 30 submission hashes are saved in local storage. Do not include sensitive data. The demo payer key lives in memory and disappears on refresh. Sample destination keys are discarded.

## Testing and recovery

| Command | Purpose |
| --- | --- |
| `npm test` | Offline tests for CSV, amount arithmetic, validation, transaction signing and receipt verification |
| `npm run build` | Type-check and build the static app into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run browser` | Check the production build in installed Google Chrome, including a live receipt lookup. Build first |
| `npm run browser -- --send` | Also send a Testnet payout and verify it in a fresh Chrome context |
| `npm run demo` | Create temporary Testnet accounts and submit two new payouts from the CLI |
| `npm run demo -- --seed` | Regenerate the bundled example hashes, recipient addresses and sample CSV after a Testnet reset |

If a submission times out, check its hash in **Receipts** before retrying. A missing record immediately after submission can mean Horizon is still catching up. The app blocks a second send in that tab when the outcome is unknown.

Testnet resets can remove accounts and history. After reseeding, run `npm run verify`, rebuild the app and refresh any published links. The table above records the original demo. Friendbot availability and rate limits may affect new payouts.

Built by [Blessed-Femi](https://github.com/Blessed-Femi) for Stellar Testnet.
